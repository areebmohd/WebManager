import { useState, useRef, useEffect } from "react";
import {
  ContactRound,
  Send,
  ThumbsUp,
  ThumbsDown,
  MessageCircleOff,
  Pencil,
  Trash2,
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
  canDeleteContact,
  canBulkDeleteContact,
  canWhatsApp,
  draftLink,
  uniqueContacts,
  outcomes,
  phoneNumber,
} from "../lib/leads";
import { newId, outreachStatus } from "../lib/work";

const statusIcons = {
  "": ContactRound,
  New: UserPlus,
  Sent: Send,
  Interested: ThumbsUp,
  "Not interested": ThumbsDown,
  "Not on WhatsApp": MessageCircleOff,
};

function ContactSummary({ contacts, filter, onFilter }) {
  const counts = new Map(outcomes.map((status) => [status, 0]));
  for (const { outcome } of contacts)
    counts.set(outcome, counts.get(outcome) + 1);
  return (
    <div className="contact-summary" role="group" aria-label="Contact analysis">
      {["", ...outcomes].map((status) => {
        const Icon = statusIcons[status];
        return (
          <button
            type="button"
            key={status}
            aria-pressed={filter === status}
            data-status={status}
            onClick={() => onFilter(status === filter ? "" : status)}
          >
            <span className="avatar" aria-hidden="true">
              <Icon />
            </span>
            <span className="summary-label">{status || "Total contacts"}</span>
            <strong>{status ? counts.get(status) : contacts.length}</strong>
          </button>
        );
      })}
    </div>
  );
}

function DeleteContacts({ contacts, busy, onDelete, dismiss }) {
  const dialog = useRef(null);
  const single = contacts.length === 1;
  const [checked, setChecked] = useState(
    () => new Set(single ? [contacts[0].id] : []),
  );
  const [review, setReview] = useState(single);
  const [error, setError] = useState("");
  const selected = contacts.filter((c) => checked.has(c.id));
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function submit() {
    if (!review) {
      setReview(true);
      return;
    }
    setError("");
    try {
      await onDelete(selected);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="remove-contacts"
      aria-labelledby="removal-title"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={dismiss}
    >
      <header>
        <h2 id="removal-title">
          {review
            ? single
              ? "Delete contact?"
              : "Delete " + selected.length + " contacts?"
            : "Select contacts"}
        </h2>
        <button aria-label="Close" disabled={busy} onClick={dismiss}>
          <X />
        </button>
      </header>
      <div className="removal-body">
        {review ? (
          <p>
            These contact details and notes will be permanently removed from
            WebManager. This cannot be undone.
          </p>
        ) : (
          <label className="check">
            <input
              type="checkbox"
              checked={checked.size === contacts.length}
              onChange={(e) =>
                setChecked(
                  new Set(e.target.checked ? contacts.map((c) => c.id) : []),
                )
              }
            />
            Select all eligible contacts ({contacts.length})
          </label>
        )}
        <div className="removal-list" key={String(review)}>
          {(review ? selected : contacts).map((c) => {
            const Row = review ? "div" : "label";
            return (
              <Row className="removal-row" key={c.id}>
                {!review && (
                  <input
                    type="checkbox"
                    checked={checked.has(c.id)}
                    onChange={() => {
                      const next = new Set(checked);
                      if (next.has(c.id)) next.delete(c.id);
                      else next.add(c.id);
                      setChecked(next);
                    }}
                  />
                )}
                <span>
                  <b>{c.name}</b>
                  <small>
                    {[c.phone && "+" + c.phone, c.email]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <small>{c.outcome}</small>
              </Row>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      <footer>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            if (review && !single) {
              setReview(false);
              setError("");
            } else dismiss();
          }}
        >
          {review && !single ? "Back" : "Cancel"}
        </button>
        <button
          className={review ? "primary confirm-delete" : "primary"}
          disabled={busy || !checked.size}
          onClick={submit}
        >
          {busy
            ? "Deleting…"
            : review
              ? "Delete"
              : "Review (" + checked.size + ")"}
        </button>
      </footer>
    </dialog>
  );
}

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
  const [removing, setRemoving] = useState(null);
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
    if (
      l.source === "Stark Solutions" ||
      l.notes?.includes("Stark Solutions \u2022")
    )
      return "Website";
    return /^(Google Maps|OpenStreetMap)/.test(l.source)
      ? "Scraped"
      : l.source === "Manual"
        ? "Manual"
        : "Imported";
  }

  const [limit, show] = useState(30);
  const scrape = tab === "scraper";
  const activeStatus = tab === "leads" ? filter : senderStatus;
  const visibleContacts = db.leads.filter(
    (l) =>
      (tab !== "leads" || !origin || origin === sourceType(l)) &&
      [l.name, l.phone, l.email, l.source, l.notes]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const matches = activeStatus
    ? visibleContacts.filter((l) => l.outcome === activeStatus)
    : visibleContacts;
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (tab !== "leads") return;
    const tick = () => setClock(Date.now());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [tab]);
  const deletable = matches.filter((row) => canBulkDeleteContact(row, clock));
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
          ? "No new contacts. Matches were duplicates or invalid."
          : fresh.length +
            " new contacts found. " +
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
      const skipped = await save(
        { ...db, leads: [...leads, ...db.leads] },
        { importContacts: true },
      );
      review(preview.filter((l) => !selected.includes(contactKey(l))));
      select([]);
      filterBy("");
      setOrigin("");
      tell(
        leads.length -
          skipped +
          " saved to Contacts." +
          (skipped
            ? " Previously deleted contacts skipped: " + skipped + "."
            : ""),
      );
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
  async function deleteContacts(rows) {
    if (guest || busy || !rows.length) return;
    const ids = new Set(rows.map((row) => row.id));
    const current = db.leads.filter((row) => ids.has(row.id));
    if (
      current.length !== rows.length ||
      current.some((row) => !rows.includes(row))
    )
      throw Error(
        "Contacts changed. Close this window and review the current list.",
      );
    setBusy(true);
    try {
      await save(
        { ...db, leads: db.leads.filter((row) => !ids.has(row.id)) },
        { deletedLeadIds: [...ids], bulkDelete: removing.bulk },
      );
      if (ids.has(id)) pick("");
      setRemoving(null);
      tell(
        rows.length === 1
          ? "Contact deleted."
          : rows.length + " contacts deleted.",
      );
    } finally {
      setBusy(false);
    }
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
      {tab === "leads" && !guest && removing && (
        <DeleteContacts
          contacts={removing.rows}
          busy={busy}
          onDelete={deleteContacts}
          dismiss={() => setRemoving(null)}
        />
      )}
      {notesContact && (
        <ContactNotes contact={notesContact} dismiss={() => setNotesId(null)} />
      )}
      {scrape && (
        <div className="sales-grid tools-grid">
          <section>
            <h2>
              <MapPin />
              Scraper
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
              Checks listings for Indian mobile numbers and public emails.
              Review each match before saving.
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
              CSV accepts Name, Phone and Email. Include either or both contact
              details. Indian numbers default to +91. Include + and the country
              code for other numbers.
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
        <ContactSummary
          contacts={visibleContacts}
          filter={filter}
          onFilter={filterBy}
        />
      )}
      {tab === "leads" && (
        <section className="contacts directory">
          <header>
            <div className="contact-title">
              <h2>
                Contacts <span className="contact-count">{matches.length}</span>
              </h2>
              {!guest && deletable.length > 0 && (
                <button
                  className="remove-many"
                  disabled={busy}
                  onClick={() => setRemoving({ rows: deletable, bulk: true })}
                >
                  <Trash2 />
                  Delete contacts
                </button>
              )}
            </div>
            <div className="contact-filters">
              <select
                aria-label="Contact source"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              >
                <option value="">All sources</option>
                {["Website", "Scraped", "Imported", "Manual"].map((x) => (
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
          {!!matches.length && (
            <table className="contact-table" aria-label="Contacts">
              <thead>
                <tr>
                  {[
                    "Name",
                    "Contact details",
                    "Source",
                    "Status",
                    "Actions",
                  ].map((title) => (
                    <th key={title} scope="col">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matches.slice(0, limit).map((l) => (
                  <tr className="contact-row" key={l.id}>
                    <td className="contact-name">
                      <b>{l.name}</b>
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
                    </td>
                    <td className="contact-reach">
                      <p>{l.phone ? "+" + l.phone : "No phone"}</p>
                      <p>
                        {l.email ? (
                          <>
                            {l.email.split("@")[0]}
                            <wbr />@{l.email.split("@")[1]}
                          </>
                        ) : (
                          "No email"
                        )}
                      </p>
                    </td>
                    <td className="contact-source">
                      <small>{sourceType(l)}</small>
                      {l.source && l.source !== sourceType(l) && (
                        <p>{l.source}</p>
                      )}
                    </td>
                    <td className="contact-status">
                      <small>{l.outcome}</small>
                      {l.sent && <p>Last sent {l.sent}</p>}
                    </td>
                    <td>
                      <div className="contact-actions">
                        <button
                          title="Edit contact"
                          aria-label="Edit"
                          onClick={() => edit("leads", l)}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="chat-action"
                          title="WhatsApp"
                          aria-label="WhatsApp"
                          disabled={!canWhatsApp(l)}
                          onClick={() => {
                            setSenderStatus("");
                            pick(l.id);
                            go("outreach");
                          }}
                        >
                          <MessageCircle />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          title="Email"
                          aria-label="Email"
                          onClick={() => {
                            setSenderStatus("");
                            pick(l.id);
                            go("email");
                          }}
                        >
                          <Mail />
                          <span>Email</span>
                        </button>
                        <button
                          title="Convert to client"
                          aria-label="Convert to client"
                          disabled={busy}
                          onClick={() => convert(l)}
                        >
                          <UserPlus />
                          <span>Convert to client</span>
                        </button>
                        {!guest && canDeleteContact(l) && (
                          <button
                            className="remove-one"
                            title="Delete contact"
                            aria-label={"Delete " + l.name}
                            disabled={busy}
                            onClick={() =>
                              setRemoving({ rows: [l], bulk: false })
                            }
                          >
                            <Trash2 />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
            ) : !(mailing ? canContact(lead) : canWhatsApp(lead)) ? (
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
