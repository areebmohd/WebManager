import { useState, useRef, useEffect } from "react";
import {
  ContactRound,
  Mail,
  MapPin,
  FileUp,
  MessageCircle,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { request } from "./Cloud";
import {
  contactKey,
  emailLink,
  canContact,
  draftLink,
  uniqueContacts,
  outcomes,
  phoneNumber,
} from "../lib/leads";
import { newId, outreachStatus } from "../lib/work";

function ContactNotes({ contact, dismiss }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="contact-notes-title"
      className="contact-notes"
      onKeyDown={(e) => e.stopPropagation()}
      onClose={dismiss}
    >
      <header>
        <h2 id="contact-notes-title">Contact notes</h2>
        <button
          type="button"
          aria-label="Close notes"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
      </header>
      <div>
        <b>{contact.name}</b>
        <p>{contact.notes}</p>
      </div>
    </dialog>
  );
}

export default function Outreach({
  draft: whatsapp,
  setDraft: setWhatsapp,
  flush: flushWhatsapp,
  draftStatus: whatsappStatus,
  email,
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
  const mailing = tab === "email";
  const channel = mailing ? "Gmail" : "WhatsApp";
  const Icon = mailing ? Mail : MessageCircle;
  const draft = mailing ? email.draft.text : whatsapp;
  const setDraft = mailing
    ? (text) => email.setDraft({ ...email.draft, text })
    : setWhatsapp;
  const flush = mailing ? email.flush : flushWhatsapp;
  const draftStatus = mailing ? email.draftStatus : whatsappStatus;
  const [notesId, setNotesId] = useState(null);
  const notesContact = notesId && db.leads.find((l) => l.id === notesId);
  const [scanning, setScanning] = useState(false);
  const scan = useRef(null);
  useEffect(() => () => scan.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [notices, setNotices] = useState({});
  const notice = notices[tab];
  function tell(message) {
    setNotices((previous) => ({
      ...previous,
      [tab]:
        typeof message === "function" ? message(previous[tab] || "") : message,
    }));
  }
  const [preview, review] = useState([]);
  const [selected, select] = useState([]);

  const [filter, filterBy] = useState("");

  const [senderStatus, setSenderStatus] = useState("");
  const [origin, setOrigin] = useState("");
  function sourceType(l) {
    return /^(Google Maps|OpenStreetMap)/.test(l.source)
      ? "Scraped"
      : l.source === "Manual"
        ? "Manual"
        : "Imported";
  }

  const [limit, show] = useState(30);
  const scrape = tab === "scraper";
  const activeStatus = tab === "leads" ? filter : senderStatus;
  const matches = db.leads.filter(
    (l) =>
      (!activeStatus || l.outcome === activeStatus) &&
      (tab !== "leads" || !origin || origin === sourceType(l)) &&
      [l.name, l.phone, l.email, l.source, l.notes]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const lead = matches.find((l) => l.id === id);
  const message = draft.replaceAll(
    "{name}",
    () => lead?.name || "your contact",
  );
  const link =
    lead &&
    (mailing
      ? emailLink(
          lead,
          email.draft.subject.replaceAll("{name}", () => lead.name),
          message,
        )
      : draftLink(lead, message));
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
        ? "No phone numbers or emails found. Try another category or file."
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
        preview.filter((l) => selected.includes(contactKey(l))),
        [...db.clients, ...db.leads],
      ).map((l) => ({ ...l, id: newId() }));
      if (!leads.length) throw Error("Select at least one new contact.");
      await save({ ...db, leads: [...leads, ...db.leads] });
      review(preview.filter((l) => !selected.includes(contactKey(l))));
      select([]);
      filterBy("");
      setOrigin("");
      tell(leads.length + " saved to Contacts.");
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
      if (senderStatus && changes.outcome !== senderStatus) pick("");
      tell("Contact updated.");
    });
  }
  function convert(lead) {
    run(async () => {
      if (
        db.clients.some(
          (c) =>
            (lead.phone && phoneNumber(c.phone) === lead.phone) ||
            (lead.email && c.email?.toLowerCase() === lead.email.toLowerCase()),
        )
      )
        throw Error("This contact is already linked to a client.");
      if (!confirm("Move " + lead.name + " to active clients?")) return;
      await save({
        ...db,
        clients: [
          {
            id: newId(),
            name: lead.name,
            phone: lead.phone ? "+" + lead.phone : "",
            email: lead.email,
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
      {notesContact && (
        <ContactNotes contact={notesContact} dismiss={() => setNotesId(null)} />
      )}
      {scrape && (
        <div className="sales-grid tools-grid">
          <section>
            <h2>
              <MapPin />
              Contact scraper
            </h2>
            <form onSubmit={lookup}>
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
                {[
                  {
                    name: "website",
                    label: "Include businesses with websites",
                    options: [
                      ["all", "Yes"],
                      ["missing", "No"],
                    ],
                  },
                  {
                    name: "depth",
                    label: "Scan depth",
                    options: [
                      ["5", "5"],
                      ["10", "10"],
                    ],
                  },
                ].map(({ name, label, options }) => (
                  <fieldset className="scan-choice" key={name} disabled={busy}>
                    <legend>{label}</legend>
                    <div className="depth-options">
                      {options.map(([value, text], index) => (
                        <label key={value}>
                          <input
                            type="radio"
                            name={name}
                            value={value}
                            defaultChecked={index === 0}
                          />
                          <span>{text}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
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
                  Scan Google Maps
                </button>
              )}
            </form>
            <p>
              Checks public listing cards for Indian mobile numbers. Review each
              match before saving.
            </p>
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
              Use Name and Phone or Email columns for CSV. Indian numbers
              default to +91. Include + and the country code for other numbers.
            </p>
          </section>
        </div>
      )}
      {(busy || notice) && (
        <p className="banner" role="status">
          {scanning ? "Searching Google Maps..." : busy ? "Working…" : notice}
        </p>
      )}
      {scrape && !!preview.length && (
        <section className="contacts review-contacts">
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
                select(e.target.checked ? preview.map(contactKey) : [])
              }
            />
            Select all ({preview.length})
          </label>
          <div className="lead-list">
            {preview.map((l) => (
              <label className="lead-check" key={contactKey(l)}>
                <input
                  type="checkbox"
                  checked={selected.includes(contactKey(l))}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, contactKey(l)]
                        : selected.filter((p) => p !== contactKey(l)),
                    )
                  }
                />
                {l.name} · {l.phone && "+" + l.phone} {l.email}{" "}
                <small>{l.source}</small>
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
        </section>
      )}

      {tab === "leads" && (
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
                {l.phone && <p>+{l.phone}</p>}
                {l.email && <p className="contact-email">{l.email}</p>}
                {l.notes?.trim() && (
                  <button
                    type="button"
                    className="link view-notes"
                    aria-haspopup="dialog"
                    onClick={() => setNotesId(l.id)}
                  >
                    View notes
                  </button>
                )}
              </div>
              <div>
                <small>{sourceType(l)}</small>
                <p>{l.source}</p>
              </div>
              <div>
                <b>{l.outcome}</b>
                {l.sent && <p>Last sent {l.sent}</p>}
              </div>
              <div className="contact-actions">
                <button className="link" onClick={() => edit("leads", l)}>
                  Edit
                </button>
                <button
                  className="link"
                  onClick={() => {
                    setSenderStatus("");
                    pick(l.id);
                    go("outreach");
                  }}
                >
                  WhatsApp
                </button>
                <button
                  className="link"
                  onClick={() => {
                    setSenderStatus("");
                    pick(l.id);
                    go("email");
                  }}
                >
                  Email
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
      )}
      {(tab === "outreach" || mailing) && (
        <section className="template-panel">
          <h2>
            <Icon />
            {mailing ? "Email" : "WhatsApp"} sender
          </h2>
          {guest ? (
            <button className="secondary recipient-field" onClick={signIn}>
              Sign in to select a contact
            </button>
          ) : (
            <>
              <label className="recipient-field">
                Filter by status
                <select
                  value={senderStatus}
                  disabled={busy}
                  onChange={(e) => {
                    const status = e.target.value;
                    setSenderStatus(status);
                    if (!lead || (status && lead.outcome !== status)) pick("");
                    tell("");
                  }}
                >
                  <option value="">All statuses</option>
                  {outcomes.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <label className="recipient-field">
                Recipient
                <select
                  value={lead?.id || ""}
                  disabled={busy || !matches.length}
                  onChange={(e) => {
                    pick(e.target.value);
                    tell("");
                  }}
                >
                  <option value="">Choose a contact</option>
                  {matches.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} (
                      {mailing
                        ? l.email || "No email"
                        : l.phone
                          ? "+" + l.phone
                          : "No phone"}
                      )
                    </option>
                  ))}
                </select>
              </label>
              {!matches.length && (
                <p>
                  {term || senderStatus
                    ? "No contacts match the current filters."
                    : "Add a contact in Contacts or import one in Scraper."}
                </p>
              )}
            </>
          )}
          {mailing && (
            <label>
              Subject
              <input
                maxLength={160}
                value={email.draft.subject}
                onChange={(e) =>
                  email.setDraft({ ...email.draft, subject: e.target.value })
                }
                onBlur={() => flush()}
                placeholder="Email subject"
              />
            </label>
          )}
          <label>
            Message template
            <textarea
              rows={6}
              maxLength={1500}
              placeholder={
                mailing
                  ? "Type your email here"
                  : "Type your WhatsApp message here"
              }
              value={draft}
              onBlur={() => flush()}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <p className="template-hint">
            <span className="full-hint">
              Use {"{name}"} to insert the contact&apos;s name.
            </span>
            <span className="short-hint">{"{name}"} inserts the name.</span>{" "}
            <span role="status">
              {guest ? (
                "Sign in to save."
              ) : draftStatus === "Changes save automatically." ? (
                <>
                  <span className="full-hint">{draftStatus}</span>
                  <span className="short-hint">Autosave on.</span>
                </>
              ) : (
                draftStatus
              )}
            </span>
          </p>
          {lead && (
            <label className="recipient-field">
              Outreach status
              <select
                disabled={busy}
                value={lead.outcome}
                onChange={(e) => update(outreachStatus(lead, e.target.value))}
              >
                {outcomes.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          )}
          {!busy &&
            (link ? (
              <a
                className={
                  mailing
                    ? "primary recipient-field"
                    : "primary whatsapp recipient-field"
                }
                href={link}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Icon />
                Open {channel}
              </a>
            ) : !lead ? (
              <p>Select a recipient to open {channel}.</p>
            ) : !canContact(lead) ? (
              <p>{channel} is unavailable for this contact status.</p>
            ) : (
              <button
                className="secondary recipient-field"
                onClick={() => edit("leads", lead)}
              >
                Add {mailing ? "email address" : "phone number"}
              </button>
            ))}
        </section>
      )}
    </div>
  );
}
