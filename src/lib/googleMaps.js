import { phoneNumber, websiteMatch, uniqueContacts } from "./leads.js";

export function mapsQuery({
  city,
  category,
  depth,
  website = "all",
  onlyMissing,
}) {
  if (
    typeof city !== "string" ||
    typeof category !== "string" ||
    ![city, category].every(
      (s) =>
        s.trim().length >= 2 &&
        s.length <= 80 &&
        /^[\p{L}\p{M}\p{N} ,.&'()-]+$/u.test(s),
    ) ||
    !["all", "missing", "listed"].includes(website) ||
    !["2", "5", "10"].includes(depth)
  )
    throw Error("Choose a scan depth and enter a valid category and location.");
  const query = category.trim() + " in " + city.trim() + ", India";
  return {
    url:
      "https://www.google.com/maps/search/" +
      encodeURIComponent(query) +
      "?hl=en",
    query,
    depth: Number(depth),
    website: onlyMissing === "on" ? "missing" : website,
  };
}
export function contactsFromCards(cards, query, website = "all") {
  return uniqueContacts(
    cards
      .filter((c) => c.name && websiteMatch(website, c.website))
      .map((c) => ({
        ...c,
        phone: /^91[6-9]\d{9}$/.test(phoneNumber(c.phone)) ? c.phone : "",
        email: c.email || c.text?.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0],
        source:
          "Google Maps · " +
          query +
          (c.website ? " · Website listed" : " · No website listed"),
      })),
  );
}
async function launch() {
  const { default: puppeteer } = await import("puppeteer-core");
  if (!process.env.VERCEL)
    return puppeteer.launch({ channel: "chrome", headless: true });
  const { default: chromium } = await import("@sparticuz/chromium");
  return puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: "shell",
    timeout: 16000,
  });
}
export async function scanMaps(options, signal) {
  signal?.throwIfAborted();
  const browser = await launch().catch((e) => {
    console.error("Maps launch failed", e.message.slice(0, 200));
    throw Error(
      "Google Maps browser could not start. Try again or import a file.",
    );
  });
  const stop = () => {
    browser.close().catch(() => {});
  };
  signal?.addEventListener("abort", stop, { once: true });
  try {
    signal?.throwIfAborted();
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(options.url, {
      waitUntil: "domcontentloaded",
      timeout: 18000,
    });
    const selector =
      '[role="feed"],[data-item-id^="phone:tel:"],form[action*="consent"],#captcha-form';
    await page.waitForSelector(selector, { timeout: 10000 }).catch(() => {});
    const cards = new Map();
    let unchanged = 0;
    for (let i = 0; i <= options.depth; i++) {
      signal?.throwIfAborted();
      const { items, done } = await page.evaluate((scroll) => {
        const feed = document.querySelector('[role="feed"]');
        const details = (root) => ({
          email: root
            ?.querySelector('a[href^="mailto:"]')
            ?.getAttribute("href")
            ?.slice(7)
            .split("?")[0],
          text: root?.innerText,
        });
        if (!feed) {
          const info = details(document.querySelector('[role="main"]'));
          const tel = document.querySelector('[data-item-id^="phone:tel:"]');
          return {
            items:
              tel || info.email || info.text?.includes("@")
                ? [
                    {
                      name: document.querySelector("h1")?.textContent,
                      phone: tel?.dataset.itemId.slice(10),
                      ...info,
                      website: !!document.querySelector(
                        '[data-item-id="authority"]',
                      ),
                    },
                  ]
                : [],
            done: true,
          };
        }
        const items = Array.from(
          feed.querySelectorAll('a[href*="/maps/place/"]'),
          (link) => {
            const card = link.closest('[role="article"]') || link.parentElement;
            const number =
              card.querySelector(".UsdlK")?.textContent ||
              card.querySelector('a[href^="tel:"]')?.getAttribute("href") ||
              card.innerText.match(
                /(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/,
              )?.[0];
            return {
              name:
                link.getAttribute("aria-label") ||
                card.querySelector(".qBF1Pd")?.textContent,
              phone: number,
              ...details(card),
              website: [...card.querySelectorAll("a")].some((a) =>
                /\bwebsite\b|visit site/i.test(
                  a.innerText + " " + a.getAttribute("aria-label"),
                ),
              ),
            };
          },
        );
        const done = feed.innerText.includes(
          "You've reached the end of the list",
        );
        if (scroll && !done) feed.scrollTop = feed.scrollHeight;
        return { items, done };
      }, i < options.depth);
      const previous = cards.size;
      for (const item of items)
        if (item.name) cards.set(item.name + "|" + (item.phone || ""), item);
      unchanged = previous === cards.size ? unchanged + 1 : 0;
      if (done || unchanged >= 3 || i === options.depth) break;
      await new Promise((resolve) => setTimeout(resolve, 1450));
    }
    if (!cards.size)
      throw Error(
        "Google Maps returned no readable listings. Try another search or import a file.",
      );
    return {
      contacts: contactsFromCards(
        [...cards.values()],
        options.query,
        options.website,
      ),
      checked: cards.size,
    };
  } finally {
    signal?.removeEventListener("abort", stop);
    await browser.close().catch(() => {});
  }
}

export async function googleMaps(db, body, signal) {
  const options = mapsQuery(body);
  const access = db.collection("webmanager_access");
  const now = Date.now();
  try {
    await access.updateOne(
      { _id: "maps-scan", expires: { $lte: new Date(now) } },
      { $set: { expires: new Date(now + 90000) } },
      { upsert: true },
    );
  } catch (e) {
    if (e.code === 11000)
      throw Error("Please wait for the previous scan to finish.");
    throw e;
  }
  try {
    return await scanMaps(options, signal);
  } finally {
    await access.updateOne(
      { _id: "maps-scan", expires: new Date(now + 90000) },
      { $set: { expires: new Date(Date.now() + 5000) } },
    );
  }
}
