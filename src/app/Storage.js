import { useState, useRef } from "react";
import { Download, Upload, Cloud, Contact } from "lucide-react";
import { migrate } from "../lib/work";

export default function Storage({ db, save, edit }) {
  const secret = useRef(null);
  const [message, show] = useState("");
  const [busy, setBusy] = useState(false);
  const [leads, setLeads] = useState([]);
  const [query, setQuery] = useState("");
  function download() {
    const a = document.createElement("a");
    a.download =
      "WebManager-" + new Date().toISOString().slice(0, 10) + ".json";
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(db)], { type: "application/json" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function restore(data) {
    const next = migrate(data);
    if (
      confirm(
        "Replace local records with " +
          next.clients.length +
          " clients, " +
          next.projects.length +
          " projects, " +
          next.tasks.length +
          " tasks and " +
          next.payments.length +
          " payments? Download a backup first.",
      )
    ) {
      save(next);
      show("Workspace restored.");
    }
  }
  function contacts(list) {
    const clean = list
      .filter((x) => typeof x?.name === "string")
      .map((x) => ({ name: x.name, phone: String(x.phone || "") }));
    setLeads(clean);
    show(
      clean.length +
        " contacts found. Select a contact to review it before saving.",
    );
  }
  async function cloud(action) {
    if (
      action === "save" &&
      !confirm("Replace the existing private cloud backup with this workspace?")
    )
      return;
    setBusy(true);
    show("");
    try {
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + secret.current.value,
        },
        body: JSON.stringify({
          action,
          data: action === "save" ? db : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (action === "save") show("Saved to MongoDB.");
      if (action === "load") restore(result.data);
      if (action === "contacts") contacts(result.contacts);
    } catch (err) {
      show(err.message);
    } finally {
      setBusy(false);
    }
  }
  const matches = leads
    .filter((l) =>
      (l.name + " " + l.phone).toLowerCase().includes(query.toLowerCase()),
    )
    .slice(0, 50);
  return (
    <div className="storage">
      <section>
        <h2>Local workspace</h2>
        <p>
          Changes save in this browser on this device. Download a private copy
          before switching devices or clearing browser data. Restoring replaces
          local records.
        </p>
        <div className="buttons">
          <button className="primary" onClick={download}>
            <Download /> Download backup
          </button>
          <label className="secondary file">
            <Upload /> Restore file
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (file)
                  try {
                    restore(JSON.parse(await file.text()));
                  } catch (err) {
                    show("Restore failed. " + err.message);
                  }
              }}
            />
          </label>
        </div>
      </section>
      <section>
        <h2>Private cloud backup</h2>
        <p>
          Optional manual transfers require MongoDB and an owner key configured
          on the server. The key stays in this form until you leave.
        </p>
        <label>
          Backup key
          <input type="password" ref={secret} autoComplete="off" />
        </label>
        <div className="buttons">
          <button
            disabled={busy}
            className="secondary"
            onClick={() => cloud("save")}
          >
            <Cloud /> Save to cloud
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => cloud("load")}
          >
            Restore cloud copy
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => cloud("contacts")}
          >
            Find cloud contacts
          </button>
        </div>
      </section>
      <section>
        <h2>Previous CRM contacts</h2>
        <p>
          Review saved contacts individually. The original list stays intact.
        </p>
        <button
          className="secondary"
          onClick={() => {
            try {
              contacts(JSON.parse(localStorage.getItem("ashu_leads") || "[]"));
            } catch {
              show("Cannot read previous contacts.");
            }
          }}
        >
          <Contact /> Find browser contacts
        </button>
      </section>
      <p role="status">{busy ? "Working…" : message}</p>
      {leads.length > 0 && (
        <section>
          <input
            aria-label="Find old contact"
            placeholder="Search by name or phone • showing up to 50"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {matches.map((l, i) => (
            <button
              key={i}
              className="record"
              onClick={() => edit("clients", { ...l, status: "Prospect" })}
            >
              {l.name} · {l.phone}
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
