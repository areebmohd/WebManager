import { contactFingerprints } from "../src/lib/deletedContacts.js";
import test from "node:test";
import assert from "node:assert/strict";
import { receive } from "../src/lib/enquiries.js";
import { notification } from "../src/lib/notifyOwner.js";
import { validate } from "../src/lib/work.js";
const token = crypto.randomUUID();
const entry = {
  id: crypto.randomUUID(),
  service: "Websites",
  name: "Visitor",
  project: "Build a shop",
  email: "customer@example.org",
  phone: "919876543210",
};
function workspace() {
  const doc = {
    _id: "owner",
    revision: 5,
    submissions: [],
    data: {
      version: 2,
      leads: [],
      clients: [],
      projects: [],
      payments: [],
      tasks: [],
    },
  };
  const mail = [];
  const backups = {
    findOne: async () => structuredClone(doc),
    updateOne: async (filter, changes) => {
      if (filter.revision !== doc.revision) return { matchedCount: 0 };
      doc.revision = changes.$set.revision;
      doc.data.leads = changes.$set["data.leads"];
      doc.submissions.push(...changes.$push.submissions.$each);
      return { matchedCount: 1 };
    },
  };
  const settings = {
    token,
    getBackups: async () => backups,
    notify: async (e) => mail.push(notification(e)),
  };
  const submit = (data, auth = token) =>
    receive(
      new Request("https://example.org/api/enquiries", {
        method: "POST",
        headers: {
          authorization: "Bearer " + auth,
          "content-type": "application/json",
        },
        body: JSON.stringify(data),
      }),
      settings,
    );
  return { doc, submit, mail, settings };
}
test("Private ingress rejects invalid callers and records", async () => {
  const { submit, doc } = workspace();
  assert.equal((await submit(entry, "wrong")).status, 401);
  assert.equal((await submit({ ...entry, phone: "abc" })).status, 422);
  assert.equal((await submit({ ...entry, email: "bad" })).status, 422);
  assert.equal(doc.revision, 5);
});
test("Valid enquiry creates a convertible contact and one owner alert, even on parallel retry", async () => {
  const { submit, doc, mail } = workspace();
  const responses = await Promise.all([
    submit(entry),
    submit({ ...entry, id: crypto.randomUUID() }),
  ]);
  assert.ok(responses.every((r) => r.status === 201));
  const [lead] = validate(doc.data).leads;
  assert.equal(doc.revision, 6);
  assert.equal(lead.outcome, "New");
  assert.equal(lead.source, "Stark Solutions");
  assert.equal(lead.phone, entry.phone);
  assert.match(lead.notes, /Build a shop/);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, "hellostarksolutions@gmail.com");
  assert.equal(mail[0].replyTo, entry.email);
});
test("New messages preserve earlier notes, details and status", async () => {
  const { submit, doc } = workspace();
  await submit(entry);
  const lead = doc.data.leads[0];
  lead.outcome = "Interested";
  await submit({
    ...entry,
    id: crypto.randomUUID(),
    project: "Second request",
    name: "New visitor",
  });
  assert.equal(doc.data.leads.length, 1);
  const updated = doc.data.leads[0];
  assert.equal(updated.outcome, "Interested");
  assert.equal(updated.name, entry.name);
  assert.match(updated.notes, /Second request[\s\S]*Build a shop/);
});
test("Email-only contact persists even if email provider fails", async () => {
  const { submit, doc, settings } = workspace();
  settings.notify = async () => {
    throw Error();
  };
  assert.equal((await submit({ ...entry, phone: "" })).status, 201);
  assert.equal(doc.data.leads[0].email, entry.email);
});
test("Storage failures are not acknowledged", async () => {
  const { submit, settings, mail } = workspace();
  settings.getBackups = async () => {
    throw Error();
  };
  assert.equal((await submit(entry)).status, 503);
  assert.equal(mail.length, 0);
});

test("Deleted contacts can enquire by email without reappearing as leads", async () => {
  const { doc, submit, mail, settings } = workspace();
  doc.deletedContactKeys = contactFingerprints(entry);
  assert.equal((await submit(entry)).status, 201);
  assert.equal(doc.data.leads.length, 0);
  assert.match(mail[0].text, /email only/);
  settings.notify = async () => {
    throw Error("offline");
  };
  assert.equal((await submit(entry)).status, 503);
});
