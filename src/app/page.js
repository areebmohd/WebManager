"use client";
import { useState, useEffect, useRef } from "react";
import {
  ContactRound,
  Mail,
  MapPin,
  Layers,
  BriefcaseBusiness,
  Megaphone,
  MessageCircle,
  LogIn,
  LogOut,
  LayoutDashboard,
  Users,
  FolderKanban,
  ListChecks,
  Wallet,
  CalendarClock,
  Database,
  Search,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Menu,
  X,
  IndianRupee,
  Clock3,
  ArrowRight,
  Check,
  ChevronDown,
  Inbox,
  PanelLeft,
} from "lucide-react";
import {
  stages,
  status,
  now,
  fmt,
  cents,
  money,
  balance,
  sum,
  schedule,
} from "../lib/work";
import { clientChat } from "../lib/leads";
import useMessageDraft from "./useMessageDraft";
import Editor from "./Editor";
import CloudWorkspace from "./Cloud";
import InstallApp from "./InstallApp";
import Storage from "./Storage";
import Outreach from "./Outreach";
const nav = {
  overview: ["Overview", LayoutDashboard],
  clients: ["Clients", Users],
  projects: ["Projects", FolderKanban],
  tasks: ["Tasks", ListChecks],
  leads: ["Contacts", ContactRound],
  scraper: ["Contact scraper", MapPin],
  outreach: ["WhatsApp outreach", MessageCircle],
  email: ["Email", Mail],
  payments: ["Payments", Wallet],
  calendar: ["Schedule", CalendarClock],
  storage: ["Data & backup", Database],
};
const groups = [
  { label: "Overview", icon: LayoutDashboard, pages: ["overview"] },
  {
    label: "Workspaces",
    icon: Layers,
    pages: ["clients", "projects", "tasks"],
  },
  {
    label: "Business",
    icon: BriefcaseBusiness,
    pages: ["payments", "calendar", "storage"],
  },
  {
    label: "Sales",
    icon: Megaphone,
    pages: ["leads", "scraper", "outreach", "email"],
  },
];
const shortLabels = {
  scraper: "Scraper",
  outreach: "WhatsApp",
  storage: "Backup",
};
function MobileNavigation({ tab, go }) {
  const current = groups.find((group) => group.pages.includes(tab));
  return (
    <>
      {current.pages.length > 1 && (
        <nav className="subpages" aria-label={current.label + " pages"}>
          {current.pages.map((id) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => go(id)}
            >
              {shortLabels[id] ?? nav[id][0]}
            </button>
          ))}
        </nav>
      )}
      <nav className="bottom-tabs" aria-label="Main sections">
        {groups.map((group) => {
          const Icon = group.icon;
          return (
            <button
              key={group.label}
              aria-current={group === current ? "true" : undefined}
              onClick={() => go(group.pages[0])}
            >
              <Icon aria-hidden="true" />
              {group.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
const singular = {
  clients: "client",
  projects: "project",
  tasks: "task",
  payments: "payment",
};
const filters = {
  clients: status,
  projects: stages,
  tasks: ["Open", "Completed", "High priority"],
  payments: ["Project", "Maintenance"],
  calendar: [
    "Due now",
    "Follow-up",
    "Delivery",
    "Domain renewal",
    "Maintenance",
    "Task",
  ],
};
const palette = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#9469ed",
  "#94a3b8",
  "#475569",
];
function Avatar({ name }) {
  return (
    <span className={"avatar a" + (name.charCodeAt(0) % 5)}>
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function Chart({ payments, today }) {
  const [period, change] = useState(6);
  const bars = Array.from({ length: period }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + i + 1 - period);
    const month = d.toISOString().slice(0, 7);
    return {
      name: d.toLocaleDateString("en", { month: "short", timeZone: "UTC" }),
      total: sum(
        payments.filter((x) => x.date.startsWith(month)),
        (x) => cents(x.amount),
      ),
    };
  });
  const high = Math.max(100000, ...bars.map((b) => b.total));
  const step = Math.pow(10, Math.floor(Math.log10(high / 4)));
  const max = Math.ceil(high / 4 / step) * 4 * step;
  return (
    <section className="chart">
      <header>
        <h2>Revenue</h2>
        <select
          aria-label="Revenue period"
          value={period}
          onChange={(e) => change(+e.target.value)}
        >
          {[3, 6, 12].map((n) => (
            <option key={n} value={n}>
              Last {n} months
            </option>
          ))}
        </select>
      </header>
      <strong>{money(sum(bars, (b) => b.total))}</strong>
      <div className="plot">
        {[4, 3, 2, 1, 0].map((n) => (
          <div key={n} className="axis">
            <span>
              {new Intl.NumberFormat("en-IN", { notation: "compact" }).format(
                (max * n) / 400,
              )}
            </span>
          </div>
        ))}
        <div className="bars">
          {bars.map((b, i) => (
            <div
              key={i}
              tabIndex="0"
              aria-label={b.name + " " + money(b.total)}
            >
              <div
                className="bar"
                style={{ height: (100 * b.total) / max + "%" }}
              />
              <small>{b.name}</small>
              <span>{money(b.total)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
function Breakdown({ projects, go }) {
  let angle = 0;
  const groups = stages.map((s, i) => ({
    label: s,
    color: palette[i],
    value: projects.filter((x) => x.stage === s).length,
  }));
  const stops = groups.map((g) => {
    const start = angle;
    angle += (360 * g.value) / (projects.length || 1);
    return g.color + " " + start + "deg " + angle + "deg";
  });
  return (
    <section>
      <header>
        <h2>Project stages</h2>
        <button aria-label="View projects" onClick={() => go("projects")}>
          <ArrowUpRight />
        </button>
      </header>
      <div className="breakdown">
        <div
          className="donut"
          style={{
            background: projects.length
              ? "conic-gradient(" + stops.join(",") + ")"
              : "var(--line)",
          }}
        >
          <div>
            <strong>{projects.length}</strong>
            <small>Projects</small>
          </div>
        </div>
        <div className="legend">
          {groups.map((g) => (
            <button key={g.label} onClick={() => go("projects", g.label)}>
              <i style={{ background: g.color }} />
              {g.label}
              <b>{g.value}</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
export default function Home() {
  return <CloudWorkspace Content={Workspace} />;
}
function Workspace({
  store,
  save: push,
  lock,
  guest,
  signIn,
  logout,
  savedDraft,
  saveDraft,
  savedEmail,
  saveEmail,
  status: cloudStatus,
  refresh,
  notice,
}) {
  const db = store.db;
  const { draft, setDraft, flush, draftStatus } = useMessageDraft(
    guest,
    savedDraft,
    saveDraft,
  );
  const email = useMessageDraft(
    guest,
    savedEmail ?? {
      subject: "Student portal for {name}",
      text: "Hello {name} team,\n\nI am Areeb, a developer in Aligarh. I built a portal where teachers can mark attendance and students can check their timetable, fees and results.\n\nWould you like a two-minute Hindi walkthrough by email?\n\nRegards,\nAreeb",
    },
    saveEmail,
  );
  const [leadId, pickLead] = useState("");
  const [tab, setTab] = useState("overview");
  const [query, search] = useState("");
  const [filter, setFilter] = useState("");
  const [item, setItem] = useState(null);
  const [mobile, menu] = useState(false);
  const [quick, setQuick] = useState(false);
  const [error, warn] = useState("");
  const [today, setToday] = useState(now);
  const content = useRef(null);
  const searchBox = useRef(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1041px)");
    function closeDrawer() {
      if (desktop.matches) menu(false);
    }
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
  }, []);
  useEffect(() => {
    function key(e) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !item &&
        searchBox.current
      ) {
        e.preventDefault();
        menu(false);
        setQuick(false);
        searchBox.current.focus();
        searchBox.current.select();
      }
      if (e.key === "Escape" && !item) {
        menu(false);
        setQuick(false);
        search("");
      }
    }
    const tick = setInterval(() => setToday(now()), 60000);
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(tick);
      window.removeEventListener("keydown", key);
    };
  }, [item]);
  useEffect(() => {
    lock(Boolean(item));
  }, [item, lock]);
  async function save(data) {
    if (guest) return signIn();
    if (item && item.revision !== store.revision)
      throw Error("Changes arrived from another device. Reopen this record.");
    await push(data);
  }
  function go(key, value = "") {
    setTab(key);
    search("");
    setFilter(value);
    menu(false);
    setQuick(false);
    warn("");
    content.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  function edit(key, row) {
    if (guest) {
      menu(false);
      setQuick(false);
      return signIn();
    }
    setQuick(false);
    warn("");
    if (
      !row?.id &&
      ["tasks", "payments"].includes(key) &&
      !db.projects.length
    ) {
      warn("Add a project first to link this record.");
      key = "projects";
      row = undefined;
    }
    if (key === "projects" && !db.clients.length) {
      warn("Start with the client for this project.");
      key = "clients";
      row = undefined;
    }
    setItem({ key, row, revision: store.revision });
  }
  const client = (id) => db.clients.find((c) => c.id === id);
  const project = (id) => db.projects.find((p) => p.id === id);
  const tasks = db.tasks.filter((t) => !t.done);
  const events = schedule(db);
  const due = events.filter((e) => e.date <= today);
  const work = db.projects.filter((p) =>
    ["In progress", "Client review"].includes(p.stage),
  );
  const metrics = [
    ["Total clients", db.clients.length, Users, "clients", ""],
    ["Active projects", work.length, FolderKanban, "projects", "Active"],
    [
      "Outstanding",
      money(sum(db.projects, (p) => balance(p, db.payments))),
      IndianRupee,
      "projects",
      "Unpaid",
    ],
    ["Open tasks", tasks.length, ListChecks, "tasks", "Open"],
  ];
  const sales = ["leads", "scraper", "outreach", "email"].includes(tab);
  const searchable = tab !== "storage" && tab !== "scraper";
  const action = sales
    ? "leads"
    : singular[tab]
      ? tab
      : tab === "calendar"
        ? "tasks"
        : "clients";
  const term = query.trim().toLowerCase();
  function matches(k, r) {
    const p = r.projectId ? project(r.projectId) : null;
    return [
      r.name,
      r.site,
      r.title,
      r.label,
      r.contact,
      r.phone,
      r.email,
      r.type,
      r.url,
      r.notes,
      r.method,
      r.kind,
      p?.site,
      client(r.clientId || p?.clientId)?.name,
    ].some((v) => v?.toLowerCase().includes(term));
  }
  function rows(key) {
    const list = key === "calendar" ? events : db[key];
    const selected = list.filter((r) => {
      if (term && !matches(key, r)) return false;
      if (!filter || tab !== key) return true;
      if (key === "clients") return r.status === filter;
      if (key === "projects")
        return filter === "Active"
          ? work.includes(r)
          : filter === "Unpaid"
            ? balance(r, db.payments) > 0
            : r.stage === filter;
      if (key === "payments") return r.kind === filter;
      if (key === "calendar")
        return filter === "Due now" ? r.date <= today : r.label === filter;
      return filter === "High priority"
        ? r.priority === "High"
        : filter === "Open"
          ? !r.done
          : r.done;
    });
    if (key === "payments")
      selected.sort((a, b) => b.date.localeCompare(a.date));
    if (key === "tasks")
      selected.sort(
        (a, b) =>
          Number(a.done) - Number(b.done) ||
          (a.due || "z").localeCompare(b.due || "z"),
      );
    return selected;
  }
  function record(k, r) {
    const p = r.projectId ? project(r.projectId) : null;
    const name = r.name || r.site || r.title || p?.site;
    const chat = k === "clients" && clientChat(r.phone);
    let detail, tag, extra;
    if (k === "clients") {
      detail =
        [r.contact, r.phone, r.email].filter(Boolean).join(" · ") ||
        "No contact details";
      tag = r.status;
      const count = db.projects.filter((x) => x.clientId === r.id).length;
      extra = count + (count === 1 ? " project" : " projects");
    }
    if (k === "projects") {
      detail = client(r.clientId).name + " · " + r.type;
      tag = r.stage;
      extra = balance(r, db.payments)
        ? money(balance(r, db.payments)) + " due"
        : r.fee
          ? "Paid"
          : "Unpriced";
    }
    if (k === "tasks") {
      detail = p.site + " · " + client(p.clientId).name;
      tag = r.done ? "Completed" : r.priority;
      extra = r.due ? fmt(r.due) : "";
    }
    if (k === "calendar") {
      detail = r.label;
      tag = r.date < today ? "Overdue" : r.date === today ? "Today" : "";
      extra = fmt(r.date);
    }
    if (k === "payments") {
      detail = client(p.clientId).name + " · " + fmt(r.date);
      tag = r.kind;
      extra = money(cents(r.amount));
    }
    return (
      <div className="entry" key={r.id || r.label + r.row.id}>
        {k === "tasks" && (
          <button
            aria-label={"Toggle " + name}
            aria-pressed={r.done}
            className="tick"
            onClick={async () => {
              try {
                await save({
                  ...db,
                  tasks: db.tasks.map((t) =>
                    t.id === r.id ? { ...r, done: !t.done } : t,
                  ),
                });
              } catch (err) {
                warn(err.message);
              }
            }}
          >
            {r.done && <Check />}
          </button>
        )}
        <button
          className="record"
          onClick={() => (k === "calendar" ? edit(r.key, r.row) : edit(k, r))}
        >
          {k === "calendar" ? (
            <span className="datebox">
              {r.date.slice(8)}
              <small>{fmt(r.date).split(" ")[1]}</small>
            </span>
          ) : k !== "tasks" ? (
            <Avatar name={name} />
          ) : null}
          <span className="identity">
            <b>{name}</b>
            <small>{detail}</small>
          </span>
          {tag && (
            <span className={"badge " + tag.toLowerCase().replaceAll(" ", "-")}>
              {tag}
            </span>
          )}
          <span className="amount">{extra}</span>
          <ChevronRight />
        </button>
        {chat && (
          <a
            className="client-chat"
            href={chat}
            target="_blank"
            rel="noopener noreferrer"
            title="Open WhatsApp chat"
            aria-label={"WhatsApp " + name}
          >
            <MessageCircle aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        )}
        {k === "clients" && (
          <button
            className="icon"
            aria-label={"New project for " + r.name}
            title="New project"
            onClick={() => edit("projects", { clientId: r.id })}
          >
            <Plus />
            <span className="project-action-label">New project</span>
          </button>
        )}
      </div>
    );
  }
  function list(key, limit) {
    const data = rows(key);
    return (
      <section className={"list " + key}>
        <header>
          <h2>
            {key === "calendar" && limit
              ? "Up next"
              : key === "projects" && limit
                ? "Recent projects"
                : nav[key][0]}
          </h2>
          {limit ? (
            <button className="link" onClick={() => go(key)}>
              View all <ArrowRight />
            </button>
          ) : (
            <small>
              {data.length} {data.length === 1 ? "record" : "records"}
            </small>
          )}
        </header>
        {data.length ? (
          data.slice(0, limit).map((r) => record(key, r))
        ) : (
          <div className="empty">
            <Inbox />
            <span>
              {term || filter
                ? "No matching records"
                : key === "calendar"
                  ? "No deadlines scheduled"
                  : "No " + key + " yet"}
            </span>
            {!term && !filter && key !== "calendar" && (
              <button className="link" onClick={() => edit(key)}>
                Add {singular[key]}
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const globalSearch = term && tab === "overview";
  const options =
    tab === "projects" ? ["Active", "Unpaid", ...stages] : filters[tab];
  return (
    <div className="shell">
      {mobile && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => menu(false)}
        />
      )}
      <aside id="workspace-menu" className={mobile ? "shown" : ""}>
        <div className="brand">
          <span>W</span>WebManager
          <button
            className="mobile"
            aria-label="Close menu"
            onClick={() => menu(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {Object.entries(nav).map(([id, [title, Icon]]) => (
            <div key={id}>
              {id === "overview" && <small>Workspace</small>}
              {id === "leads" && <small>Sales</small>}
              {id === "payments" && <small>Business</small>}
              <button
                className={tab === id ? "selected" : ""}
                onClick={() => go(id)}
              >
                <Icon />
                {title}
                {id === "tasks" && tasks.length > 0 && <em>{tasks.length}</em>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidefoot">
          <InstallApp />
          <button
            disabled={cloudStatus === "Saving\u2026"}
            onClick={
              guest
                ? () => {
                    menu(false);
                    signIn();
                  }
                : async () => {
                    if (
                      (await Promise.all([flush(), email.flush()])).every(
                        Boolean,
                      )
                    )
                      await logout();
                    else
                      warn(
                        "Message not saved. Check your connection and try signing out again.",
                      );
                  }
            }
          >
            {guest ? (
              <LogIn aria-hidden="true" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
            {guest ? "Sign in" : "Sign out"}
          </button>
          <div className="profile">
            <span className="avatar">AW</span>
            <span>
              {guest ? "Guest preview" : "Ashu Websites"}
              <small>{guest ? "Read only" : cloudStatus}</small>
            </span>
          </div>
        </div>
      </aside>
      <div ref={content} className="body">
        <div className="top">
          <button
            className="mobile"
            onClick={() => menu(true)}
            aria-label="Open menu"
            aria-expanded={mobile}
            aria-controls="workspace-menu"
          >
            <Menu />
          </button>
          <div className={searchable ? "crumb" : "crumb no-search"}>
            <PanelLeft /> Workspace <ChevronRight />
            <b>{nav[tab][0]}</b>
          </div>
          {searchable && (
            <div className="search" role="search">
              <label>
                <Search aria-hidden="true" />
                <input
                  ref={searchBox}
                  placeholder={
                    tab === "overview"
                      ? "Search workspace…"
                      : "Search " + nav[tab][0].toLowerCase() + "…"
                  }
                  aria-label="Search"
                  aria-keyshortcuts="Control+K Meta+K"
                  autoComplete="off"
                  enterKeyHint="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {!query && <kbd aria-hidden="true">Ctrl K</kbd>}
              </label>
              {query && (
                <button
                  aria-label="Clear search"
                  onClick={() => {
                    search("");
                    searchBox.current.focus();
                  }}
                >
                  <X />
                </button>
              )}
            </div>
          )}
          {guest ? (
            <button className="primary login-trigger" onClick={signIn}>
              Sign in
            </button>
          ) : (
            <button
              className="icon schedule"
              title="Due now"
              aria-label="Due now"
              onClick={() => go("calendar", "Due now")}
            >
              <CalendarClock />
              {due.length > 0 && <i />}
            </button>
          )}
        </div>
        <MobileNavigation tab={tab} go={go} />
        <main>
          {notice}
          {cloudStatus === "Refresh needed" && (
            <div className="banner">
              Check for changes before retrying.
              <button onClick={refresh}>Refresh</button>
            </div>
          )}
          {!guest && !store.revision && tab === "overview" && (
            <div className="banner">
              New cloud workspace. Already have local projects?
              <button onClick={() => go("storage")}>Import browser data</button>
            </div>
          )}
          <header className="heading">
            <div>
              <h1>{globalSearch ? "Search results" : nav[tab][0]}</h1>
              <p>
                {guest && tab === "overview"
                  ? "Guest preview. Sign in to manage your workspace."
                  : tab === "overview"
                    ? new Date(today + "T12:00:00").toLocaleDateString(
                        "en-IN",
                        {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        },
                      )
                    : {
                        leads: "Manage saved contacts and track replies.",
                        scraper:
                          "Find businesses or import contacts to review.",
                        outreach: "Personalise messages and track replies.",
                        email:
                          "Prepare a personalised message and review it in Gmail.",
                        clients: "Contacts, relationships and follow-ups",
                        projects: "Website delivery, pricing and maintenance",
                        tasks: "Track work across your projects",
                        payments:
                          "Payments received for projects and maintenance",
                        calendar:
                          "Follow-ups, deadlines and renewals in date order",
                        storage: "Manage your private workspace",
                      }[tab]}
              </p>
            </div>
            {searchable && tab !== "outreach" && tab !== "email" && (
              <div className="add">
                <button className="primary" onClick={() => edit(action)}>
                  <Plus />
                  {action === "payments"
                    ? "Record payment"
                    : sales
                      ? "New contact"
                      : "New " + singular[action]}
                </button>
                <button
                  className="primary more"
                  aria-label="More actions"
                  aria-expanded={quick}
                  onClick={() => setQuick(!quick)}
                >
                  <ChevronDown />
                </button>
                {quick && (
                  <>
                    <button
                      className="dismiss"
                      tabIndex={-1}
                      aria-label="Dismiss"
                      onClick={() => setQuick(false)}
                    />
                    <div
                      className="popup"
                      role="group"
                      aria-label="Quick actions"
                    >
                      {Object.entries(singular).map(([k, label]) => {
                        const Icon = nav[k][1];
                        return (
                          <button key={k} onClick={() => edit(k)}>
                            <Icon aria-hidden="true" />
                            {k === "payments"
                              ? "Record payment"
                              : "New " + label}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </header>
          {error && (
            <p role="alert">
              {error}
              <button onClick={() => warn("")}>
                <X />
              </button>
            </p>
          )}
          {globalSearch ? (
            Object.keys(singular).some((k) => rows(k).length) ? (
              Object.keys(singular)
                .filter((k) => rows(k).length)
                .map((k) => (
                  <div className="result" key={k}>
                    {list(k)}
                  </div>
                ))
            ) : (
              <section>No results found.</section>
            )
          ) : tab === "overview" ? (
            <>
              <div className="metrics">
                {metrics.map(([label, value, Icon, k, v], i) => (
                  <button key={label} onClick={() => go(k, v)}>
                    <span className={"avatar a" + i}>
                      <Icon />
                    </span>
                    <span>
                      {label}
                      <strong>{value}</strong>
                    </span>
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
              <div className="grid">
                <Chart payments={db.payments} today={today} />
                <Breakdown projects={db.projects} go={go} />
                {list("projects", 5)}
                {list("calendar", 5)}
              </div>
            </>
          ) : sales ? (
            <Outreach
              {...{
                tab,
                guest,
                signIn,
                db,
                save,
                edit,
                term,
                go,
                draft,
                setDraft,
                flush,
                draftStatus,
                email,
                id: leadId,
                pick: pickLead,
              }}
            />
          ) : tab === "storage" ? (
            guest ? (
              <div className="storage">
                {[
                  [
                    "Workspace backup",
                    "Download backups or restore saved work.",
                  ],
                  [
                    "Previous browser workspace",
                    "Import projects stored on this device.",
                  ],
                  [
                    "Previous CRM contacts",
                    "Review previous contacts stored in this browser.",
                  ],
                ].map(([title, description]) => (
                  <section key={title}>
                    <h2>{title}</h2>
                    <p>{description}</p>
                    <button className="secondary" onClick={signIn}>
                      Sign in to continue
                    </button>
                  </section>
                ))}
              </div>
            ) : (
              <Storage db={db} save={save} edit={edit} />
            )
          ) : (
            <>
              <div className="filters">
                {["", ...options].map((f) => (
                  <button
                    key={f}
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {f || "All"}
                  </button>
                ))}
              </div>
              {tab === "projects" && (
                <div className="summary">
                  <div>
                    Project value{" "}
                    <b>{money(sum(rows("projects"), (p) => cents(p.fee)))}</b>
                  </div>
                  <div>
                    Outstanding{" "}
                    <b>
                      {money(
                        sum(rows("projects"), (p) => balance(p, db.payments)),
                      )}
                    </b>
                  </div>
                  <div>
                    Live maintenance / month{" "}
                    <b>
                      {money(
                        sum(
                          rows("projects").filter((p) => p.stage === "Live"),
                          (p) => cents(p.monthly),
                        ),
                      )}
                    </b>
                  </div>
                </div>
              )}
              {tab === "payments" && (
                <div className="summary">
                  {["Project", "Maintenance"].map((k) => (
                    <div key={k}>
                      {k} received{" "}
                      <b>
                        {money(
                          sum(
                            rows("payments").filter((x) => x.kind === k),
                            (x) => cents(x.amount),
                          ),
                        )}
                      </b>
                    </div>
                  ))}
                  <div>
                    Total received{" "}
                    <b>
                      {money(sum(rows("payments"), (x) => cents(x.amount)))}
                    </b>
                  </div>
                </div>
              )}
              {list(tab)}
            </>
          )}
        </main>
      </div>
      {item && (
        <Editor
          key={item.key + (item.row?.id || "")}
          edit={edit}
          item={item}
          db={db}
          save={save}
          close={() => setItem(null)}
        />
      )}
    </div>
  );
}
