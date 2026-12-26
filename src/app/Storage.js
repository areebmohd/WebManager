import { request, previousWorkspace } from "./Cloud";
import { useState } from "react";
import { Download, Upload, Cloud, Contact } from "lucide-react";
import { migrate } from "../lib/work";

export default function Storage({ db, save, edit }) {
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
  async function restore(data) {
    const next = migrate(data);
    if (
      confirm(
        "Replace the shared cloud workspace on all devices with " +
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
      await save(next);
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
  async function cloud() {
    setBusy(true);
    show("");
    try {
      contacts((await request("contacts")).contacts);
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
        <h2>Workspace backup</h2>
        <p>
          Saved changes sync to MongoDB. Restoring a file replaces the shared
          workspace on every device. Download a private backup first.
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
                    await restore(JSON.parse(await file.text()));
                  } catch (err) {
                    show("Restore failed. " + err.message);
                  }
              }}
            />
          </label>
        </div>
      </section>
      <section>
        <h2>Previous browser workspace</h2>
        <p>
          Import projects from the old local version on this device. The
          original data stays in this browser.
        </p>
        <button
          className="secondary"
          disabled={busy}
          onClick={async () => {
            try {
              const previous = previousWorkspace();
              if (!previous?.clients.length) {
                show("No previous clients found in this browser.");
                return;
              }
              await restore(previous);
            } catch (err) {
              show(err.message);
            }
          }}
        >
          Import browser data
        </button>
      </section>
      <section>
        <h2>Previous CRM contacts</h2>
        <p>
          Review saved contacts individually. The original list stays intact.
        </p>
        <div className="buttons">
          {" "}
          <button className="secondary" disabled={busy} onClick={cloud}>
            <Cloud /> Find cloud contacts
          </button>
          <button
            className="secondary"
            onClick={() => {
              try {
                contacts(
                  JSON.parse(localStorage.getItem("ashu_leads") || "[]"),
                );
              } catch {
                show("Cannot read previous contacts.");
              }
            }}
          >
            <Contact /> Find browser contacts
          </button>
        </div>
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
