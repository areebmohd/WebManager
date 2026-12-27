import { useEffect, useState } from "react";
import { Download } from "lucide-react";
export default function InstallApp() {
  const [prompt, setPrompt] = useState(null);
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    navigator.serviceWorker
      .register("/sw.js")
      .catch((error) => console.warn("Offline screen unavailable", error));
    function ready(event) {
      event.preventDefault();
      setPrompt(event);
    }
    function clear() {
      setPrompt(null);
    }
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", clear);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  return (
    prompt && (
      <button
        onClick={() => {
          prompt.prompt();
          setPrompt(null);
        }}
      >
        <Download aria-hidden="true" />
        Install WebManager
      </button>
    )
  );
}
