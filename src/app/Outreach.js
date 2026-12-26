import { useState, useRef, useEffect } from "react";
import { MapPin, FileUp, MessageCircle, Search, UserPlus } from "lucide-react";
import { request } from "./Cloud";
import {
  categories,
  draftLink,
  uniqueContacts,
  outcomes,
  phoneNumber,
} from "../lib/leads";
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
  const [draft, setDraft] = useState(db.template || defaultDraft);
  const [limit, show] = useState(30);
  const scrape = tab === "leads";
  const matches = db.leads.filter(
    (l) =>
      (!filter || l.outcome === filter) &&
      [l.name, l.phone, l.source, l.notes]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const lead = matches.find((l) => l.id === id) || matches[0];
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
  function convert() {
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
        <div className="sales-grid">
          <section>
            <h2>
              <MapPin />
              Find businesses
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
              {source === "google" ? (
                <>
                  <label>
                    Business category
                    <input
                      disabled={busy}
                      name="category"
                      list="map-types"
                      defaultValue="Coaching centres"
                      maxLength={80}
                      required={!guest}
                    />
                  </label>
                  <datalist id="map-types">
                    {[
                      "Coaching centres",
                      "Schools",
                      "Colleges",
                      "Shops",
                      "Clinics",
                      "Salons",
                      "Restaurants",
                      "Hotels",
                      "Gyms",
                      "Jewellery shops",
                      "Furniture shops",
                      "Electronics shops",
                    ].map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <label>
                    Scan depth
                    <select disabled={busy} name="depth" defaultValue="5">
                      <option value="2">Quick - 2 scrolls</option>
                      <option value="5">Standard - 5 scrolls</option>
                      <option value="10">Deep - 10 scrolls</option>
                    </select>
                  </label>
                  <label className="lead-check">
                    <input
                      disabled={busy}
                      type="checkbox"
                      name="onlyMissing"
                      defaultChecked
                    />
                    Only businesses without a listed website
                  </label>
                </>
              ) : (
                <label>
                  Category
                  <select name="category">
                    {Object.keys(categories).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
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
      {!!preview.length && (
        <section>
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
                {l.name} · +{l.phone}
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
      <div className="sales-grid">
        <section>
          <header>
            <h2>Leads ({matches.length})</h2>
            <button
              className="link"
              onClick={() => go(scrape ? "outreach" : "leads")}
            >
              {scrape ? "WhatsApp outreach" : "Find contacts"}
            </button>
          </header>
          <select
            aria-label="Filter lead status"
            value={filter}
            onChange={(e) => filterBy(e.target.value)}
          >
            <option value="">All statuses</option>
            {outcomes.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          {!matches.length && (
            <p>
              {guest
                ? "Sign in to access private contacts."
                : db.leads.length
                  ? "No matching leads."
                  : "Search listings, import a file or add a new lead."}
            </p>
          )}
          <div className="lead-list">
            {matches.slice(0, limit).map((l) => (
              <button
                className={l.id === lead?.id ? "chosen" : ""}
                key={l.id}
                onClick={() => {
                  pick(l.id);
                  tell("");
                }}
              >
                <span>
                  {l.name}
                  <small>+{l.phone}</small>
                </span>
                <small>{l.outcome}</small>
              </button>
            ))}
            {matches.length > limit && (
              <button onClick={() => show(limit + 30)}>Show more</button>
            )}
          </div>
        </section>
        <section>
          {lead ? (
            <>
              <header>
                <h2>{lead.name}</h2>
                <button className="link" onClick={() => edit("leads", lead)}>
                  Edit
                </button>
              </header>
              <p>
                +{lead.phone} · {lead.source}
                {lead.sent && " · Last sent " + lead.sent}
              </p>
              {lead.notes && <p>{lead.notes}</p>}
              <label>
                Outreach status
                <select
                  disabled={busy}
                  value={lead.outcome}
                  onChange={(e) =>
                    update({
                      outcome: e.target.value,
                      ...(e.target.value === "Sent" ? { sent: now() } : {}),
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
              {!["Do not contact", "Not interested"].includes(lead.outcome) && (
                <label className="lead-check">
                  <input
                    type="checkbox"
                    checked={lead.consent}
                    disabled={busy}
                    onChange={(e) => update({ consent: e.target.checked })}
                  />
                  Agreed to receive WhatsApp messages
                </label>
              )}
              <button className="secondary" disabled={busy} onClick={convert}>
                <UserPlus />
                Convert to client
              </button>
            </>
          ) : (
            <h2>
              <MessageCircle />
              {scrape ? "Contact details" : "WhatsApp message"}
            </h2>
          )}
          {scrape ? (
            <p>
              Select a lead to edit details, record permission or convert them
              to a client.
            </p>
          ) : (
            <>
              <label>
                Message template
                <textarea
                  rows={5}
                  value={draft}
                  maxLength={1500}
                  onChange={(e) => setDraft(e.target.value)}
                />
              </label>
              <button
                className="link"
                disabled={busy || !draft.trim()}
                onClick={() =>
                  run(async () => {
                    await save({ ...db, template: draft });
                    tell("Template saved.");
                  })
                }
              >
                Save template
              </button>
              <p>
                Use {"{name}"} for the contact’s name. Avoid putting private
                details in a shared template.
              </p>
              <div className="message-preview">{message}</div>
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
                  <p>Send the draft in WhatsApp, then mark it sent here.</p>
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
                    ? "Messaging requires permission and an eligible status."
                    : "Select a contact who has agreed to receive messages."}
                </p>
              )}
            </>
          )}
        </section>
      </div>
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
    </div>
  );
}
