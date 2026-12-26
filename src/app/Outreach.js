import { useState, useRef, useEffect } from "react";
import {
  ContactRound,
  FilePenLine,
  MapPin,
  FileUp,
  MessageCircle,
  Search,
  UserPlus,
} from "lucide-react";
import { request } from "./Cloud";
import { draftLink, uniqueContacts, outcomes, phoneNumber } from "../lib/leads";
import { newId, now } from "../lib/work";

const defaultDraft =
  "Hi {name}, thanks for your interest in Academic Website. Would you like a short walkthrough of the coaching portal? I can show how attendance, fees and timetables work.";
export default function Outreach({
  id,
  pick,
  tab,
  guest,
  signIn,
  db,
  save,
  edit,
  term,
  go,
}) {
  const [source, setSource] = useState("google");
  const [scanning, setScanning] = useState(false);
  const scan = useRef(null);
  useEffect(() => () => scan.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState("");
  const [preview, review] = useState([]);
  const [selected, select] = useState([]);

  const [filter, filterBy] = useState("");

  const [templateId, setTemplateId] = useState(db.templates[0]?.id || "");
  const [title, setTitle] = useState(db.templates[0]?.name || "");
  const [draft, setDraft] = useState(db.templates[0]?.body || defaultDraft);
  const [origin, setOrigin] = useState("");
  function chooseTemplate(value) {
    const t = db.templates.find((x) => x.id === value);
    setTemplateId(value);
    setDraft(t?.body || "");
    setTitle(t?.name || "");
    tell("");
  }
  function saveTemplate(e) {
    e.preventDefault();
    run(async () => {
      const entry = {
        id: templateId || newId(),
        name: title.trim(),
        body: draft.trim(),
      };
      if (!entry.name || !entry.body)
        throw Error("Enter a template name and message.");
      if (
        db.templates.some(
          (t) =>
            t.id !== entry.id &&
            t.name.toLowerCase() === entry.name.toLowerCase(),
        )
      )
        throw Error("Choose a different template name.");
      const templates = [
        entry,
        ...db.templates.filter((t) => t.id !== entry.id),
      ];
      await save({ ...db, templates, template: entry.body });
      setTemplateId(entry.id);
      tell("Template saved.");
    });
  }
  function removeTemplate() {
    run(async () => {
      if (!confirm("Delete this template?")) return;
      const templates = db.templates.filter((t) => t.id !== templateId);
      await save({ ...db, templates, template: templates[0]?.body || "" });
      chooseTemplate(templates[0]?.id || "");
      tell("Template deleted.");
    });
  }
  function sourceType(l) {
    return /^(Google Maps|OpenStreetMap)/.test(l.source)
      ? "Scraped"
      : l.source === "Manual"
        ? "Manual"
        : "Imported";
  }

  const [limit, show] = useState(30);
  const scrape = tab === "leads";
  const matches = db.leads.filter(
    (l) =>
      (!filter || l.outcome === filter) &&
      (!origin || origin === sourceType(l)) &&
      [l.name, l.phone, l.source, l.notes]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const lead = matches.find((l) => l.id === id);
  const message = draft.replaceAll(
    "{name}",
    () => lead?.name || "your contact",
  );
  const link = lead && draftLink(lead, message);
  async function run(job) {
    if (guest) return signIn();
    if (busy) return;
    setBusy(true);
    tell("");
    try {
      await job();
    } catch (e) {
      tell(
        e.name === "AbortError"
          ? "Scan stopped."
          : e.name === "TimeoutError"
            ? "Scan timed out. Try a smaller depth."
            : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  function inspect(rows) {
    const fresh = uniqueContacts(rows, [...db.clients, ...db.leads]);
    review(fresh.slice(0, 200));
    select([]);
    tell(
      !rows.length
        ? "No phone numbers found. Try another category or file."
        : !fresh.length
          ? "No new numbers. Matches were duplicates or invalid."
          : fresh.length +
            " new numbers found. " +
            (fresh.length > 200
              ? "Review the first 200 and import again for the rest."
              : "Choose which contacts to save."),
    );
  }
  function lookup(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    run(async () => {
      review([]);

      const controller = new AbortController();
      scan.current = controller;
      setScanning(true);
      try {
        const result = await request(
          "directory",
          Object.fromEntries(fields),
          AbortSignal.any([controller.signal, AbortSignal.timeout(82000)]),
        );
        inspect(result.contacts);
        if (result.checked)
          tell(
            (current) =>
              "Checked " + result.checked + " Google Maps listings. " + current,
          );
      } finally {
        setScanning(false);
        scan.current = null;
      }
    });
  }
  function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run(async () => {
      review([]);
      if (file.size > 2000000) throw Error("Choose a file under 2 MB.");
      const { extract } = await import("../lib/extract");
      inspect(extract(await file.text(), file.name));
    });
  }
  function add() {
    run(async () => {
      const leads = uniqueContacts(
        preview.filter((l) => selected.includes(l.phone)),
        [...db.clients, ...db.leads],
      ).map((l) => ({ ...l, id: newId() }));
      if (!leads.length) throw Error("Select at least one new contact.");
      await save({ ...db, leads: [...leads, ...db.leads] });
      review(preview.filter((l) => !selected.includes(l.phone)));
      select([]);
      tell(leads.length + " saved. Confirm permission before messaging.");
    });
  }
  function update(changes) {
    run(async () => {
      await save({
        ...db,
        leads: db.leads.map((l) =>
          l.id === lead.id ? { ...l, ...changes } : l,
        ),
      });
      tell("Contact updated.");
    });
  }
  function convert(lead) {
    run(async () => {
      if (db.clients.some((c) => phoneNumber(c.phone) === lead.phone))
        throw Error("This phone is already linked to a client.");
      if (!confirm("Move " + lead.name + " to active clients?")) return;
      await save({
        ...db,
        clients: [
          {
            id: newId(),
            name: lead.name,
            phone: "+" + lead.phone,
            status: "Active",
            notes: [lead.notes, lead.source, lead.outcome]
              .filter(Boolean)
              .join("\n"),
          },
          ...db.clients,
        ],
        leads: db.leads.filter((l) => l.id !== lead.id),
      });
      tell("Moved to Clients.");
    });
  }
  return (
    <div className="sales">
      {scrape && (
        <div className="sales-grid tools-grid">
          <section>
            <h2>
              <MapPin />
              Contact scraper
            </h2>
            <form onSubmit={lookup}>
              <label>
                Source
                <select
                  disabled={busy}
                  name="source"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    review([]);
                    tell("");
                  }}
                >
                  <option value="google">Google Maps</option>
                  <option value="osm">OpenStreetMap</option>
                </select>
              </label>
              <label>
                City or locality in India
                <input
                  disabled={busy}
                  name="city"
                  placeholder="Dehradun"
                  required={!guest}
                  maxLength={60}
                />
              </label>
              <label>
                Business category
                <input
                  name="category"
                  type="text"
                  autoComplete="off"
                  placeholder="e.g. Coaching centres"
                  disabled={busy}
                  required={!guest}
                  maxLength={80}
                />
              </label>
              <div className="scan-fields">
                <label>
                  Website listing
                  <select name="website" defaultValue="all" disabled={busy}>
                    <option value="all">All businesses</option>
                    <option value="listed">Website listed</option>
                    <option value="missing">No website listed</option>
                  </select>
                </label>
                {source === "google" && (
                  <label>
                    Scan depth
                    <select disabled={busy} name="depth" defaultValue="5">
                      <option value="2">Quick (2)</option>
                      <option value="5">Standard (5)</option>
                      <option value="10">Deep (10)</option>
                    </select>
                  </label>
                )}
              </div>
              {scanning ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => scan.current?.abort()}
                >
                  Stop scan
                </button>
              ) : (
                <button disabled={busy} className="primary">
                  <Search />
                  {source === "google" ? "Scan Google Maps" : "Search listings"}
                </button>
              )}
            </form>
            {source === "google" ? (
              <p>
                Checks public listing cards for Indian mobile numbers. Review
                each match before saving.
              </p>
            ) : (
              <p>
                Up to 500 nearby listings checked per search. Only published
                numbers appear. Coverage varies by city.
              </p>
            )}
            {source === "osm" && (
              <small>
                Map listings ©{" "}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap contributors
                </a>{" "}
                · ODbL
              </small>
            )}
          </section>
          <section>
            <h2>
              <FileUp />
              Import contacts
            </h2>
            <p>
              Choose a CSV, a phone contacts file (.vcf) or a saved HTML page.
              Files are processed on this device.
            </p>
            {guest ? (
              <button className="secondary" onClick={signIn}>
                Sign in to import
              </button>
            ) : (
              <input
                type="file"
                aria-label="Import contacts"
                disabled={busy}
                accept=".vcf,.csv,.htm,.html"
                onChange={upload}
              />
            )}
            <p>
              Use Name and Phone columns for CSV. Indian numbers default to +91.
              Include + and the country code for other numbers.
            </p>
            <button
              className="link"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  review([]);
                  inspect(
                    (await request("contacts")).contacts.map((c) => ({
                      ...c,
                      source: "Previous CRM",
                    })),
                  );
                })
              }
            >
              Review previous CRM contacts
            </button>
          </section>
        </div>
      )}
      {(busy || notice) && (
        <p className="banner" role="status">
          {scanning
            ? "Searching " +
              (source === "google" ? "Google Maps" : "OpenStreetMap") +
              "..."
            : busy
              ? "Working…"
              : notice}
        </p>
      )}
      {scrape ? (
        <section className="contacts">
          <header>
            <h2>
              <ContactRound />
              Contacts ({matches.length})
            </h2>
            <div className="contact-filters">
              <select
                aria-label="Contact source"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              >
                <option value="">All sources</option>
                {["Scraped", "Imported", "Manual"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <select
                aria-label="Contact status"
                value={filter}
                onChange={(e) => filterBy(e.target.value)}
              >
                <option value="">All statuses</option>
                {outcomes.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
          </header>
          {!!preview.length && (
            <div className="review-contacts">
              <header>
                <h2>Review contacts</h2>
                <button className="link" onClick={() => review([])}>
                  Dismiss
                </button>
              </header>
              <label className="lead-check">
                <input
                  type="checkbox"
                  checked={preview.length === selected.length}
                  onChange={(e) =>
                    select(e.target.checked ? preview.map((l) => l.phone) : [])
                  }
                />
                Select all ({preview.length})
              </label>
              <div className="lead-list">
                {preview.map((l) => (
                  <label className="lead-check" key={l.phone}>
                    <input
                      type="checkbox"
                      checked={selected.includes(l.phone)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, l.phone]
                            : selected.filter((p) => p !== l.phone),
                        )
                      }
                    />
                    {l.name} · +{l.phone} <small>{l.source}</small>
                  </label>
                ))}
              </div>
              <button
                className="primary"
                disabled={busy || !selected.length}
                onClick={add}
              >
                Save selected ({selected.length})
              </button>
            </div>
          )}

          {!matches.length && (
            <p>
              {guest
                ? "Sign in to view your contacts."
                : db.leads.length
                  ? "No matching contacts."
                  : "Saved contacts from scans and imports will appear here."}
            </p>
          )}
          {matches.slice(0, limit).map((l) => (
            <article className="contact-row" key={l.id}>
              <div>
                <b>{l.name}</b>
                <p>+{l.phone}</p>
                {l.notes && <p>{l.notes}</p>}
              </div>
              <div>
                <small>{sourceType(l)}</small>
                <p>{l.source}</p>
              </div>
              <div>
                <b>{l.outcome}</b>
                <p>
                  {l.consent ? "WhatsApp allowed" : "No WhatsApp permission"}
                </p>
                {l.sent && <p>Last sent {l.sent}</p>}
              </div>
              <div className="contact-actions">
                <button className="link" onClick={() => edit("leads", l)}>
                  Edit
                </button>
                <button
                  className="link"
                  onClick={() => {
                    pick(l.id);
                    go("outreach");
                  }}
                >
                  WhatsApp
                </button>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => convert(l)}
                >
                  <UserPlus />
                  Convert to client
                </button>
              </div>
            </article>
          ))}
          {matches.length > limit && (
            <button className="secondary" onClick={() => show(limit + 30)}>
              Show more
            </button>
          )}
        </section>
      ) : (
        <div className="sales-grid">
          <section>
            <header>
              <h2>
                <FilePenLine />
                Message templates
              </h2>
              <button
                className="link"
                disabled={busy}
                onClick={() => chooseTemplate("")}
              >
                New template
              </button>
            </header>
            {!!db.templates.length && (
              <label>
                Saved templates
                <select
                  disabled={busy}
                  value={templateId}
                  onChange={(e) => chooseTemplate(e.target.value)}
                >
                  <option value="">New template</option>
                  {db.templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <form onSubmit={saveTemplate}>
              <label>
                Template name
                <input
                  required={!guest}
                  maxLength={80}
                  placeholder="Portal introduction"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                Message
                <textarea
                  required={!guest}
                  rows={7}
                  maxLength={1500}
                  placeholder="Hi {name}, ..."
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
              </label>
              <p>Use {"{name}"} to personalise the message for each contact.</p>
              <div className="template-actions">
                {templateId && (
                  <button
                    type="button"
                    className="delete"
                    disabled={busy}
                    onClick={removeTemplate}
                  >
                    Delete
                  </button>
                )}
                <button className="primary" disabled={busy}>
                  Save template
                </button>
              </div>
            </form>
          </section>
          <section>
            <h2>
              <MessageCircle />
              WhatsApp sender
            </h2>
            {guest ? (
              <button className="secondary" onClick={signIn}>
                Sign in to select a contact
              </button>
            ) : (
              <>
                <label>
                  Recipient
                  <select
                    value={lead?.id || ""}
                    disabled={busy}
                    onChange={(e) => {
                      pick(e.target.value);
                      tell("");
                    }}
                  >
                    <option value="">Choose a contact</option>
                    {matches.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} (+{l.phone})
                      </option>
                    ))}
                  </select>
                </label>
                {!matches.length && (
                  <p>
                    {term
                      ? "No contacts match the search."
                      : "Save a contact on the scraper page to get started."}
                  </p>
                )}
                {lead && (
                  <>
                    <label>
                      Outreach status
                      <select
                        disabled={busy}
                        value={lead.outcome}
                        onChange={(e) =>
                          update({
                            outcome: e.target.value,
                            ...(e.target.value === "Sent"
                              ? { sent: now() }
                              : {}),
                            ...(["Do not contact", "Not interested"].includes(
                              e.target.value,
                            )
                              ? { consent: false }
                              : {}),
                          })
                        }
                      >
                        {outcomes.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                    {!["Do not contact", "Not interested"].includes(
                      lead.outcome,
                    ) && (
                      <label className="lead-check">
                        <input
                          type="checkbox"
                          checked={lead.consent}
                          disabled={busy}
                          onChange={(e) =>
                            update({ consent: e.target.checked })
                          }
                        />
                        Agreed to receive WhatsApp messages
                      </label>
                    )}
                  </>
                )}
              </>
            )}
            <div className="message-preview">
              {message || "Write a message or choose a saved template."}
            </div>
            {link && !busy ? (
              <>
                <a
                  className="primary whatsapp"
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle />
                  Open WhatsApp
                </a>
                <p>Send in WhatsApp, then mark the message as sent.</p>
                <button
                  className="secondary"
                  onClick={() => update({ outcome: "Sent", sent: now() })}
                >
                  Mark sent
                </button>
              </>
            ) : (
              <p>
                {lead
                  ? "Check the message, permission and contact status before sending."
                  : "Select a recipient to preview a personalised message."}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
