import { mapsQuery, contactsFromCards } from "../src/lib/googleMaps.js";
import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../src/lib/extract.js";
import { draftLink, uniqueContacts, phoneNumber } from "../src/lib/leads.js";
import { validate, now, outreachStatus } from "../src/lib/work.js";
import { clientChat, emailLink, outcomes } from "../src/lib/leads.js";
test("CSV, vCard and HTML extraction normalise and deduplicate phone numbers", () => {
  const csv = extract(
    'Name,Phone\n"School, East",9876543210\nDuplicate,+91 98765 43210',
    "test.csv",
  );
  assert.equal(csv.length, 1);
  assert.equal(csv[0].name, "School, East");
  assert.equal(csv[0].phone, "919876543210");
  const vcf = extract(
    "BEGIN:VCARD\r\nFN:Test school\r\nTEL;TYPE=cell:tel:+919876543210\r\nEND:VCARD",
    "test.vcf",
  );
  assert.equal(vcf[0].name, "Test school");
  assert.equal(uniqueContacts(vcf, csv).length, 0);
  const html = extract(
    '<h2>Test &amp; Co</h2><a href="tel:+91-9876543210">Call</a><script>9876543211</script>',
    "a.html",
  );
  assert.equal(html.length, 1);
  assert.equal(html[0].name, "Test & Co");
  assert.equal(phoneNumber("abc123"), "");
  assert.equal(phoneNumber("+44 207 123 4567"), "442071234567");
});
test("draft links open a chat or prefilled message for eligible contacts", () => {
  const l = { phone: "9876543210", outcome: "New" };
  assert.equal(draftLink(l, " "), "https://wa.me/919876543210");
  assert.equal(draftLink({ ...l, phone: "bad" }, "Hello"), "");
  assert.equal(
    draftLink({ ...l, consent: false }, "Hello"),
    "https://wa.me/919876543210?text=Hello",
  );
  assert.equal(
    draftLink(l, "A & B"),
    "https://wa.me/919876543210?text=A%20%26%20B",
  );
  assert.equal(draftLink({ ...l, outcome: "Do not contact" }, "Hello"), "");
  assert.equal(draftLink({ ...l, outcome: "Not interested" }, "Hello"), "");
});
test("old backups open without leads and duplicate lead numbers are rejected", () => {
  const db = validate({
    version: 2,
    clients: [],
    projects: [],
    payments: [],
    tasks: [],
  });
  assert.deepEqual(db.leads, []);
  const lead = { id: "lead", name: "Name", phone: "9876543210" };
  const saved = validate({ ...db, leads: [lead], template: "Hi {name}" });
  assert.equal(saved.leads[0].outcome, "New");
  assert.equal("template" in saved, false);
  assert.equal(
    "templates" in validate({ ...saved, templates: [{ name: "old" }] }),
    false,
  );
  assert.throws(() =>
    validate({
      ...db,
      leads: [lead, { ...lead, id: "other", phone: "+91 9876543210" }],
    }),
  );
});
test("client links open an empty WhatsApp chat for a valid number", () => {
  assert.equal(clientChat("98765 43210"), "https://wa.me/919876543210");
  assert.equal(clientChat("+44 207 123 4567"), "https://wa.me/442071234567");
  for (const n of ["", undefined, "no number", "123"])
    assert.equal(clientChat(n), "");
});

test("Maps scans stay on the fixed search URL and reject invalid depths", () => {
  const args = { city: "Dehradun", category: "Coaching centres", depth: "5" };
  const q = mapsQuery(args);
  assert.equal(new URL(q.url).hostname, "www.google.com");
  assert.equal(q.depth, 5);
  assert.equal(q.website, "all");
  assert.throws(() => mapsQuery({ ...args, website: "invalid" }));
  assert.throws(() => mapsQuery({ ...args, depth: "500" }));
  assert.throws(() => mapsQuery({ ...args, city: "https://example.org" }));
});
test("Maps filters website links, landlines and duplicates", () => {
  const rows = [
    { name: "One", phone: "098765 43210", website: false },
    { name: "Two", phone: "+91 98765 43210", website: false },
    { name: "Three", phone: "9876543211", website: true },
    { name: "Four", phone: "011 12345678", website: false },
  ];
  assert.equal(contactsFromCards(rows, "test", "missing").length, 1);
  assert.equal(contactsFromCards(rows, "test").length, 2);
  assert.deepEqual(
    contactsFromCards(rows, "test", "listed").map((c) => c.name),
    ["Three"],
  );
});

test("sender and editor date only manual changes to Sent", () => {
  const old = { phone: "9876543210", outcome: "Sent", sent: "2025-01-01" };
  assert.equal(outreachStatus({}, "Sent", old.phone).sent, now());
  assert.equal(outreachStatus(old, "Sent").sent, old.sent);
  assert.equal(outreachStatus(old, "Replied").sent, old.sent);
  assert.equal(outreachStatus({ ...old, outcome: "New" }, "Sent").sent, now());
  assert.deepEqual(outreachStatus(old, "Interested", "9876543211"), {
    outcome: "Interested",
    sent: "",
  });
});

test("Gmail drafts encode a single eligible recipient, subject and message", () => {
  const l = { email: "office+test@example.org", outcome: "New" };
  const url = new URL(
    emailLink(l, "Q & A", "Hello!\nhttps://example.com/?a=1&b=2"),
  );
  assert.equal(url.origin, "https://mail.google.com");
  assert.equal(url.searchParams.get("to"), l.email);
  assert.equal(url.searchParams.get("su"), "Q & A");
  assert.equal(
    url.searchParams.get("body"),
    "Hello!\nhttps://example.com/?a=1&b=2",
  );
  for (const outcome of ["Not interested", "Do not contact"])
    assert.equal(emailLink({ ...l, outcome }, "Hi", "Demo"), "");
  for (const email of [
    "",
    "bad",
    "a@b.co,c@d.org",
    "a@b.co\nBcc: x@example.org",
  ])
    assert.equal(emailLink({ email }, "Hi", "Demo"), "");
});
test("email-only contacts import, validate and survive backup round trips", () => {
  const rows = extract(
    "Name,Email\nSchool,office@example.org\nGroup,team@example.org",
    "list.csv",
  );
  assert.equal(rows.length, 2);
  assert.equal(
    uniqueContacts(rows, [{ email: "OFFICE@example.org" }]).length,
    1,
  );
  const db = {
    version: 2,
    clients: [],
    projects: [],
    payments: [],
    tasks: [],
    leads: rows.map((l, i) => ({ ...l, id: String(i) })),
  };
  assert.equal(validate(validate(db)).leads[1].email, "team@example.org");
  assert.throws(() => validate({ ...db, leads: [{ id: "x", name: "Empty" }] }));
  assert.throws(() =>
    validate({ ...db, leads: [{ id: "x", name: "Invalid", email: "broken" }] }),
  );
  const v = extract(
    "BEGIN:VCARD\r\nFN:School\r\nEMAIL;TYPE=WORK:office@example.org\r\nEND:VCARD",
    "one.vcf",
  );
  assert.equal(v[0].email, "office@example.org");
  const csv = extract(
    "Name,Phone,Email\nSchool,9876543210,office@example.org",
    "two.csv",
  );
  assert.equal(csv[0].email, "office@example.org");
  assert.equal(csv[0].phone, "919876543210");
});

test("Not on WhatsApp blocks only the WhatsApp link and survives sync", () => {
  const contact = {
    id: "1",
    name: "Centre",
    phone: "9876543210",
    email: "office@example.org",
    outcome: "Not on WhatsApp",
  };
  const db = validate({
    version: 2,
    clients: [],
    tasks: [],
    payments: [],
    projects: [],
    leads: [contact],
  });
  assert.equal(draftLink(db.leads[0], "Hello"), "");
  assert.ok(emailLink(db.leads[0], "Demo", "Hello"));
});
test("Maps and file imports retain phone and email when available", () => {
  const rows = contactsFromCards(
    [
      { name: "Centre", phone: "9876543210", text: "Email office@example.org" },
      { name: "Second", email: "other@example.org" },
    ],
    "test",
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].email, "office@example.org");
  assert.equal(rows[1].phone, "");
  for (const [file, content] of [
    [
      "a.html",
      '<h2>Centre</h2><a href="tel:9876543210">Call</a><a href="mailto:office@example.org">Email</a>',
    ],
    ["b.csv", "Name,Phone,Mobile,Email\nCentre,,9876543210,office@example.org"],
    ["c.csv", "Centre,9876543210,office@example.org"],
  ]) {
    const contacts = extract(content, file);
    assert.equal(contacts.length, 1);
    assert.equal(contacts[0].email, "office@example.org");
    assert.equal(contacts[0].phone, "919876543210");
  }
});

test("retired contact statuses load safely from previous backups", () => {
  assert.deepEqual(outcomes, [
    "New",
    "Sent",
    "Interested",
    "Not interested",
    "Not on WhatsApp",
  ]);
  const db = validate({
    version: 2,
    clients: [],
    tasks: [],
    projects: [],
    payments: [],
    leads: ["Replied", "Do not contact"].map((outcome, i) => ({
      id: String(i),
      name: "Contact",
      phone: "987654321" + i,
      email: "team@example.org",
      outcome,
      sent: "2026-12-22",
    })),
  });
  assert.equal(db.leads[0].outcome, "Sent");
  assert.equal(db.leads[0].sent, "2026-12-22");
  assert.equal(db.leads[1].outcome, "Not interested");
  assert.equal(draftLink(db.leads[1], "Hello"), "");
  assert.equal(emailLink(db.leads[1], "Demo", "Hello"), "");
  assert.deepEqual(validate(db), db);
});
