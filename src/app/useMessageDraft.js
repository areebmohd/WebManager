import { useState, useEffect, useRef, useCallback } from "react";

export default function useMessageDraft(guest, saved, save) {
  const [local, setLocal] = useState(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef(null);
  const writing = useRef(null);
  const timer = useRef(null);
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (guest || pending.current === null) return true;
    if (writing.current) return writing.current;
    writing.current = (async () => {
      try {
        while (pending.current !== null) {
          const value = pending.current;
          await save(value);
          if (pending.current === value) pending.current = null;
        }
        setLocal(null);
        setFailed(false);
        return true;
      } catch {
        setFailed(true);
        return false;
      } finally {
        writing.current = null;
      }
    })();
    return writing.current;
  }, [guest, save]);
  function setDraft(text) {
    setLocal(text);
    if (guest) return;
    pending.current = text;
    setFailed(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 450);
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) flush();
    }
    window.addEventListener("online", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("online", flush);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [flush]);
  return {
    draft: local ?? saved,
    setDraft,
    flush,
    draftStatus: failed
      ? "Could not save. Check your connection and edit again."
      : local !== null
        ? "Saving..."
        : saved
          ? "Saved to your account"
          : "Changes save automatically.",
  };
}
