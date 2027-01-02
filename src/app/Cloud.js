import { useState, useEffect, useCallback, useRef } from "react";
import { validate, migrate, storageKey } from "../lib/work";
import { Cloud, Eye, EyeOff, X } from "lucide-react";

export async function request(action, payload = {}, signal) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-WebManager": "1" },
    body: JSON.stringify({ action, ...payload }),
    keepalive: action === "message" || action === "email",
    signal:
      signal || AbortSignal.timeout(action === "directory" ? 38000 : 20000),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error), { status: response.status });
  return result;
}

export function previousWorkspace() {
  const raw = localStorage.getItem(storageKey);
  if (raw) return validate(JSON.parse(raw));
  const old = localStorage.getItem("ashu_client_work_v1");
  return old ? migrate({ version: 1, projects: JSON.parse(old) }) : null;
}

const preview = { db: migrate({ version: 1, projects: [] }), revision: 0 };
function Login({ close, login, busy, message }) {
  const ref = useRef(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="signin"
      aria-labelledby="login-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2 id="login-title">Sign in to WebManager</h2>
        <button
          type="button"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </header>
      <form onSubmit={login}>
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            placeholder="you@example.com"
          />
        </label>
        <div className="password-field">
          <label>
            Password
            <input
              name="password"
              required
              type={visible ? "text" : "password"}
              maxLength={256}
              autoComplete="current-password"
            />
          </label>
          <button
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        </div>
        {message && <p role="alert">{message}</p>}
        <button disabled={busy} className="primary">
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <p>
          Need an account? Email us to request one.
          <br />
          <a href="mailto:ashu9105628720@gmail.com?subject=WebManager%20account%20request">
            ashu9105628720@gmail.com
          </a>
        </p>
      </form>
    </dialog>
  );
}
export default function CloudWorkspace({ Content }) {
  const [loginOpen, openLogin] = useState(false);
  const [savedDraft, setSavedDraft] = useState("");
  const [savedEmail, setSavedEmail] = useState(null);
  const draftGeneration = useRef(0);
  const [store, setStore] = useState(null);
  const [status, setStatus] = useState("Opening workspace…");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, lock] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const load = useCallback(async (revision) => {
    const run = ++generation.current;
    const draftRun = draftGeneration.current;
    try {
      const result = await request("load", { revision });
      if (run !== generation.current) return;
      if (draftRun === draftGeneration.current) {
        setSavedDraft(result.draft ?? "");
        setSavedEmail(result.emailDraft ?? null);
      }
      if (result.revision !== revision) {
        const db = result.data
          ? validate(result.data)
          : migrate({ version: 1, projects: [] });
        setStore({ db, revision: result.revision });
      }
      openLogin(false);
      setStatus("Synced");
      setMessage("");
    } catch (err) {
      if (run !== generation.current) return;
      if (err.status === 401) {
        setStore(null);
        setMessage("");
        setStatus("Sign in");
      } else {
        setStatus("Offline");
        setMessage("Could not refresh. Check your connection and retry.");
      }
    }
  }, []);
  useEffect(() => {
    const id = setTimeout(() => load(), 0);
    return () => {
      clearTimeout(id);
    };
  }, [load]);
  async function login(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    generation.current++;
    setBusy(true);
    setMessage("");
    try {
      await request("login", {
        email: fields.get("email"),
        password: fields.get("password"),
      });
      await load();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (pending.current) return;
    generation.current++;
    try {
      await request("logout");
      setStore(null);
      setMessage("");
      setStatus("Sign in");
      lock(false);
    } catch (err) {
      setMessage("Sign out failed. Please retry.");
    }
  }
  const refresh = useCallback(() => {
    if (!pending.current && !document.hidden) load(store?.revision);
  }, [load, store?.revision]);
  useEffect(() => {
    if (!store || locked) return;
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [store, locked, refresh]);
  async function save(
    data,
    { deletedLeadIds, importContacts, bulkDelete } = {},
  ) {
    if (pending.current) throw Error("Wait for the previous save to finish.");
    const db = validate(data);
    generation.current++;
    pending.current = true;
    setStatus("Saving…");
    try {
      const {
        revision,
        skippedIds = [],
        statusChanges = [],
      } = await request("save", {
        deletedLeadIds,
        bulkDelete,
        importContacts,
        data: db,
        revision: store.revision,
      });
      const times = new Map(statusChanges);
      for (const row of db.leads) {
        if (times.has(row.id)) row.statusSince = times.get(row.id) ?? undefined;
      }
      const skipped = new Set(skippedIds);
      if (skipped.size)
        db.leads = db.leads.filter((row) => !skipped.has(row.id));
      setStore({ db, revision });
      setStatus("Synced");
      setMessage("");
      return skipped.size;
    } catch (err) {
      setStatus(err.status === 422 ? "Synced" : "Refresh needed");
      if (err.status === 401) {
        setStore(null);
        lock(false);
        setStatus("Sign in");
        setMessage("Session expired. Your last edit was not saved.");
      }
      throw err;
    } finally {
      pending.current = false;
    }
  }

  const saveDraft = useCallback(async (text) => {
    ++draftGeneration.current;
    await request("message", { text });
    ++draftGeneration.current;
    setSavedDraft(text);
  }, []);
  const saveEmail = useCallback(async (value) => {
    ++draftGeneration.current;
    await request("email", value);
    ++draftGeneration.current;
    setSavedEmail(value);
  }, []);
  const props = {
    savedEmail: store ? savedEmail : null,
    saveEmail,
    savedDraft: store ? savedDraft : "",
    saveDraft,
    store: store || preview,
    guest: !store,
    signIn: () => {
      setMessage("");
      openLogin(true);
    },
    save,
    lock,
    logout,
    status,
    refresh,
    notice: !loginOpen && message && (
      <p role="alert">
        {message}
        <button disabled={locked} onClick={refresh}>
          <Cloud /> Retry
        </button>
      </p>
    ),
  };
  return (
    <>
      <Content key={store ? "owner" : "guest"} {...props} />
      {loginOpen && !store && (
        <Login
          login={login}
          close={() => {
            openLogin(false);
            setMessage("");
          }}
          message={message}
          busy={busy}
        />
      )}
    </>
  );
}
