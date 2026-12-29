import { useEffect } from "react";
export default function useServiceWorker() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    navigator.serviceWorker
      .register("/sw.js")
      .catch((error) => console.warn("Offline screen unavailable", error));
  }, []);
}
