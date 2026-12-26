import { phoneNumber } from "../lib/leads";
import { useEffect, useRef, useState } from "react";
import { X, Trash2, ExternalLink } from "lucide-react";
import {
  status,
  stages,
  types,
  money,
  balance,
  now,
  newId,
  cents,
  fmt,
} from "../lib/work";

const labels = {
  leads: "contact",
  clients: "client",
  projects: "project",
  tasks: "task",
  payments: "payment",
};
const options = (values) => values.map((v) => <option key={v}>{v}</option>);
function Field({ name, label, value = "", type = "text", ...props }) {
  return (
    <label>
      {label}
      {props.required ? " *" : ""}
      <input name={name} type={type} defaultValue={value} {...props} />
    </label>
  );
}
export default function Editor({ item, db, save, close, edit }) {
  const { key, row: r = {} } = item;
  const dialog = useRef(null);
  const [error, setError] = useState("");
  const [project, setProject] = useState(r.projectId || db.projects[0]?.id);
  const [dirty, setDirty] = useState(false);
  const p = db.projects.find((p) => p.id === project);
  const title = labels[key];
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function related(k, data) {
    if (!dirty || confirm("Discard unsaved changes?")) edit(k, data);
  }
  function cancel() {
    if (saving) return;
    if (!dirty || confirm("Discard unsaved changes?")) close();
  }
  const [saving, setSaving] = useState(false);
  async function commit(rows) {
    if (saving) return;
    setSaving(true);
    try {
      await save({ ...db, [key]: rows });
      close();
    } catch (err) {
      setSaving(false);
      setError(err.message);
    }
  }
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const edited = { ...r, ...data, id: r.id || newId() };
    if (key === "leads") {
      edited.consent =
        data.consent === "on" &&
        (!r.id || phoneNumber(r.phone) === phoneNumber(data.phone));
      if (r.id && phoneNumber(r.phone) !== phoneNumber(data.phone)) {
        edited.sent = "";
        edited.outcome = "New";
      }
      if (!r.id) edited.source = r.source || "Manual";
    }
    if (key === "tasks") edited.done = data.done === "on";
    if (key === "payments" && data.date > now()) {
      setError("Use the date the payment was received.");
      return;
    }
    commit(
      r.id
        ? db[key].map((x) => (x.id === r.id ? edited : x))
        : [edited, ...db[key]],
    );
  }
  const field = (name, label, type = "text", props = {}) => (
    <Field {...{ name, label, type }} value={r[name]} {...props} />
  );
  const select = (name, label, values, initial) => (
    <label>
      {label}
      <select name={name} defaultValue={r[name] || initial}>
        {options(values)}
      </select>
    </label>
  );
  const amount = { min: 0, max: 9999999999.99, step: 0.01 };
  return (
    <dialog
      aria-labelledby="dialog-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form inert={saving} onSubmit={submit} onChange={() => setDirty(true)}>
        <header>
          <h2 id="dialog-title">
            {r.id ? "Edit" : key === "payments" ? "Record" : "New"} {title}
          </h2>
          <button type="button" aria-label="Close" onClick={cancel}>
            <X />
          </button>
        </header>
        {r.id && ["clients", "projects"].includes(key) && (
          <div className="related">
            {key === "clients" ? (
              <>
                <button
                  type="button"
                  className="link"
                  onClick={() => related("projects", { clientId: r.id })}
                >
                  + New project
                </button>
                {db.projects
                  .filter((p) => p.clientId === r.id)
                  .map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => related("projects", p)}
                    >
                      {p.site} ? {p.stage}
                    </button>
                  ))}
              </>
            ) : (
              <>
                <button
                  className="link"
                  type="button"
                  onClick={() => related("tasks", { projectId: r.id })}
                >
                  + New task
                </button>
                <button
                  className="link"
                  type="button"
                  onClick={() => related("payments", { projectId: r.id })}
                >
                  + Record payment
                </button>
                {db.tasks
                  .filter((t) => t.projectId === r.id)
                  .map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => related("tasks", t)}
                    >
                      {t.done ? "Done" : "Task"} ? {t.name}
                    </button>
                  ))}
                {db.payments
                  .filter((t) => t.projectId === r.id)
                  .map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => related("payments", t)}
                    >
                      {fmt(t.date)} ? {t.kind} ? {money(cents(t.amount))}
                    </button>
                  ))}
              </>
            )}
          </div>
        )}
        <div className="form-grid">
          {key === "leads" && (
            <>
              {" "}
              {field("name", "Business or contact", "text", { required: true })}
              {field("phone", "Phone", "tel", { required: true })}
              <label className="wide lead-check">
                <input
                  type="checkbox"
                  name="consent"
                  defaultChecked={r.consent}
                />{" "}
                This contact agreed to receive WhatsApp messages
              </label>
            </>
          )}
          {key === "clients" && (
            <>
              {field("name", "Client or organisation", "text", {
                required: true,
              })}
              {field("contact", "Contact person")}
              {field("phone", "Phone", "tel")}
              {field("email", "Email", "email")}
              {select("status", "Relationship", status, "Active")}
              {field("follow", "Next follow-up", "date")}
            </>
          )}
          {key === "projects" && (
            <>
              <label>
                Client *
                <select name="clientId" required defaultValue={r.clientId}>
                  {db.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone}
                    </option>
                  ))}
                </select>
              </label>
              {field("site", "Project name", "text", { required: true })}
              {field("type", "Website type", "text", {
                list: "types",
                required: true,
                value: r.type || types[0],
              })}
              <datalist id="types">{options(types)}</datalist>
              {select("stage", "Stage", stages, "In progress")}
              {field("fee", "Agreed price (₹)", "number", amount)}
              {field("due", "Delivery date", "date")}
              {field("url", "Website URL", "url", { placeholder: "https://" })}
              {field("hosting", "Hosting provider")}
              {field("renewal", "Domain renewal", "date")}
              {field("monthly", "Monthly maintenance (₹)", "number", amount)}
              {field("billing", "Next maintenance payment", "date")}
              {r.id && (
                <div className="hint">
                  Project balance {money(balance(r, db.payments))}
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer">
                      Visit website <ExternalLink />
                    </a>
                  )}
                </div>
              )}
            </>
          )}
          {["tasks", "payments"].includes(key) && (
            <label className="wide">
              Project *
              <select
                required
                name="projectId"
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                {db.projects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site} ·{" "}
                    {db.clients.find((c) => c.id === s.clientId).name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {key === "tasks" && (
            <>
              {field("name", "Task", "text", { required: true })}
              {field("due", "Due date", "date")}
              {select("priority", "Priority", ["Normal", "High"])}
              <label className="check">
                <input type="checkbox" name="done" defaultChecked={r.done} />{" "}
                Completed
              </label>
            </>
          )}
          {key === "payments" && (
            <>
              {select("kind", "Payment for", ["Project", "Maintenance"])}
              {field("amount", "Amount (₹)", "number", {
                ...amount,
                min: 0.01,
                required: true,
              })}
              {field("date", "Received on", "date", {
                value: r.date || now(),
                required: true,
                max: now(),
              })}
              {select("method", "Payment method", [
                "UPI",
                "Bank transfer",
                "Cash",
                "Card",
                "Other",
              ])}
              <p className="wide">
                Project balance before this entry ·{" "}
                {money(
                  balance(
                    p,
                    db.payments.filter((x) => x.id !== r.id),
                  ),
                )}
                . Maintenance is tracked separately. Update its next due date in
                the project.
              </p>
            </>
          )}
          <label className="wide">
            Notes
            <textarea
              name="notes"
              defaultValue={r.notes}
              rows="3"
              placeholder="Requirements, next steps or references"
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          {r.id && (
            <button
              className="delete"
              type="button"
              onClick={() => {
                if (confirm("Permanently delete this " + title + "?"))
                  commit(db[key].filter((x) => x.id !== r.id));
              }}
            >
              <Trash2 /> Delete
            </button>
          )}
          <button type="button" className="secondary" onClick={cancel}>
            Cancel
          </button>
          <button className="primary">
            {saving ? "Saving?" : "Save " + title}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
