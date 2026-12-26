import { z } from "zod";
export const stages = [
  "Proposal",
  "In progress",
  "Client review",
  "Live",
  "On hold",
  "Closed",
];
export const status = ["Prospect", "Active", "Inactive"];
export const types = [
  "Academic Website",
  "Business website",
  "Portfolio",
  "Online store",
  "Custom web app",
];
export const collections = ["clients", "projects", "tasks", "payments"];
export const storageKey = "webmanager.workspace.v2";
export const newId = () => crypto.randomUUID();
export const now = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
export const fmt = (d) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const formatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});
export const money = (n) => formatter.format(n / 100);
export const cents = (s) => Math.round(Number(s || 0) * 100);
export const sum = (rows, fn) => rows.reduce((n, r) => n + fn(r), 0);
export function balance(project, payments) {
  return (
    cents(project.fee) -
    sum(
      payments.filter(
        (r) => r.projectId === project.id && r.kind === "Project",
      ),
      (r) => cents(r.amount),
    )
  );
}
const text = z.string().trim();
const required = text.min(1, "Fill in all required fields.");
const optional = text.default("");
const date = z.union([z.literal(""), z.iso.date()]).default("");
const price = z
  .string()
  .regex(/^(?:\d{1,10}(?:\.\d{1,2})?)?$/, "Enter a valid rupee amount.")
  .default("");
const siteUrl = optional.refine(
  (v) => !v || (/^https?:\/\//i.test(v) && URL.canParse(v)),
  "Enter a full HTTP or HTTPS website URL.",
);
const base = { id: required, notes: optional };
const schema = z.object({
  version: z.literal(2),
  clients: z.array(
    z.object({
      ...base,
      name: required,
      contact: optional,
      phone: optional,
      email: optional,
      status: z.enum(status),
      follow: date,
    }),
  ),
  projects: z.array(
    z.object({
      ...base,
      clientId: required,
      site: required,
      type: required,
      stage: z.enum(stages),
      url: siteUrl,
      hosting: optional,
      due: date,
      renewal: date,
      billing: date,
      fee: price,
      monthly: price,
    }),
  ),
  tasks: z.array(
    z.object({
      ...base,
      projectId: required,
      name: required,
      due: date,
      done: z.boolean(),
      priority: z.enum(["Normal", "High"]).default("Normal"),
    }),
  ),
  payments: z.array(
    z.object({
      ...base,
      projectId: required,
      amount: price.refine((x) => cents(x) > 0, "Payment must be positive."),
      kind: z.enum(["Project", "Maintenance"]),
      date: z.iso.date(),
      method: optional,
    }),
  ),
});
export function validate(data) {
  const result = schema.safeParse(data);
  if (!result.success) throw Error(result.error.issues[0].message);
  const db = result.data;
  for (const key of collections)
    if (new Set(db[key].map((x) => x.id)).size !== db[key].length)
      throw Error("Duplicate record ID.");
  const clients = new Set(db.clients.map((x) => x.id)),
    projects = new Set(db.projects.map((x) => x.id));
  if (db.projects.some((p) => !clients.has(p.clientId)))
    throw Error("Reassign or remove this client’s projects first.");
  if ([...db.tasks, ...db.payments].some((t) => !projects.has(t.projectId)))
    throw Error(
      "This project has tasks or payments. Move them first or close the project.",
    );
  if (db.projects.some((p) => balance(p, db.payments) < 0))
    throw Error(
      "Project payments cannot exceed the project price. Check the amount or payment type.",
    );
  return db;
}
export function migrate(old) {
  if (old.version === 2) return validate(old);
  if (old.version !== 1 || !Array.isArray(old.projects))
    throw Error("Unrecognised backup.");
  const db = { version: 2, clients: [], projects: [], tasks: [], payments: [] };
  for (const p of old.projects) {
    let client = db.clients.find(
      (c) => c.name === p.client && c.phone === p.phone,
    );
    if (!client) {
      client = {
        id: newId(),
        name: p.client,
        phone: p.phone,
        status: "Active",
      };
      db.clients.push(client);
    }
    db.projects.push({ ...p, clientId: client.id });
    for (const k of ["tasks", "payments"])
      for (const row of p[k])
        db[k].push({ ...row, id: newId(), projectId: p.id });
  }
  return validate(db);
}
export function schedule(db) {
  const items = [];
  for (const c of db.clients)
    if (c.follow)
      items.push({
        date: c.follow,
        title: c.name,
        label: "Follow-up",
        key: "clients",
        row: c,
      });
  for (const p of db.projects) {
    if (p.stage === "Closed") continue;
    for (const [date, label] of [
      [p.stage !== "Live" && p.due, "Delivery"],
      [p.renewal, "Domain renewal"],
      [p.billing, "Maintenance"],
    ]) {
      if (date)
        items.push({ date, title: p.site, label, key: "projects", row: p });
    }
  }
  for (const t of db.tasks)
    if (t.due && !t.done)
      items.push({
        date: t.due,
        title: t.name,
        label: "Task",
        key: "tasks",
        row: t,
      });
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
export function demo() {
  const day = (offset) => {
    const d = new Date(now());
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const names = [
    "Apex Coaching",
    "Luma Studio",
    "Maple Dental",
    "Northstar Books",
    "Cedar Academy",
    "Indigo Labs",
  ];
  const clients = names.map((name, i) => ({
    id: "c" + i,
    name,
    status: i === 5 ? "Prospect" : "Active",
    follow: i === 5 ? day(1) : "",
  }));
  const projects = [
    "Student portal",
    "Design portfolio",
    "Clinic website",
    "Bookstore",
    "Academic portal",
    "Product website",
  ].map((site, i) => ({
    id: "p" + i,
    clientId: "c" + i,
    site,
    type: types[[0, 2, 1, 3, 0, 1][i]],
    stage: stages[[1, 2, 3, 1, 3, 0][i]],
    fee: String([46000, 28000, 33000, 52000, 54000, 32000][i]),
    due: i === 0 ? day(5) : "",
    monthly: [2, 4].includes(i) ? "2000" : "",
    billing: i === 2 ? day(3) : "",
    renewal: i === 4 ? day(12) : "",
  }));
  const tasks = [
    "Review admission form",
    "Approve homepage copy",
    "Check mobile checkout",
    "Set up fee receipts",
  ].map((name, i) => ({
    id: "t" + i,
    name,
    projectId: "p" + [0, 1, 3, 0][i],
    due: day(i * 2),
    done: i === 3,
    priority: i === 0 ? "High" : "Normal",
  }));
  const payments = [18000, 15000, 33000, 22000, 54000, 2000].map((v, i) => {
    const d = new Date(now());
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - [0, 1, 4, 2, 3, 0][i]);
    return {
      id: "r" + i,
      amount: String(v),
      projectId: "p" + (i === 5 ? 2 : i),
      date: d.toISOString().slice(0, 10),
      method: "UPI",
      kind: i === 5 ? "Maintenance" : "Project",
    };
  });
  return validate({ version: 2, clients, projects, tasks, payments });
}
