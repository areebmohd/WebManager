import { useState, useEffect, useCallback, useRef } from "react";
import { validate, migrate, storageKey } from "../lib/work";
import { Cloud, KeyRound } from "lucide-react";

export async function request(action, payload = {}) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-WebManager": "1" },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(20000),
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

export default function CloudWorkspace({ Content }) {
  const [store, setStore] = useState(null);
  const [status, setStatus] = useState("Opening workspace…");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, lock] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const load = useCallback(async (revision) => {
    const run = ++generation.current;
    try {
      const result = await request("load", { revision });
      if (run !== generation.current) return;
      if (result.revision !== revision) {
        const db = result.data
          ? validate(result.data)
          : migrate({ version: 1, projects: [] });
        setStore({ db, revision: result.revision });
      }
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
    const key = e.target.elements.key.value;
    setBusy(true);
    setMessage("");
    try {
      await request("login", { key });
      await load();
    } catch (err) {
      setMessage(err.status === 401 ? "Incorrect owner key." : err.message);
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
  async function save(data) {
    if (pending.current) throw Error("Wait for the previous save to finish.");
    const db = validate(data);
    generation.current++;
    pending.current = true;
    setStatus("Saving…");
    try {
      const { revision } = await request("save", {
        data: db,
        revision: store.revision,
      });
      setStore({ db, revision });
      setStatus("Synced");
      setMessage("");
    } catch (err) {
      setStatus("Refresh needed");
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
  if (!store)
    return (
      <main className="signin">
        <section>
          <div className="brand">
            <span>W</span>WebManager
          </div>
          {status === "Sign in" ? (
            <form onSubmit={login}>
              <h1>Owner sign in</h1>
              <p>Access your private client workspace on this device.</p>
              <label>
                Owner key
                <input
                  name="key"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your private key"
                />
              </label>
              <button disabled={busy} className="primary">
                <KeyRound />
                {busy ? "Connecting…" : "Sign in"}
              </button>
            </form>
          ) : (
            <p>{status}</p>
          )}
          {message && <p role="alert">{message}</p>}
          {status === "Offline" && (
            <button className="secondary" onClick={() => load()}>
              Retry
            </button>
          )}
        </section>
      </main>
    );
  const props = {
    store,
    save,
    lock,
    logout,
    status,
    refresh,
    notice: message && (
      <p role="alert">
        {message}
        <button disabled={locked} onClick={refresh}>
          <Cloud /> Retry
        </button>
      </p>
    ),
  };
  return <Content {...props} />;
}
