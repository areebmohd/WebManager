import { websiteMatch, categories, uniqueContacts } from "./leads.js";
const headers = {
  "User-Agent": "AshuWebManager/1.0 (+https://ashuwebmanager.vercel.app/)",
  Accept: "application/json",
};
export async function directory(db, city, category, website = "all") {
  if (
    typeof city !== "string" ||
    !/^[\p{L}\p{M} .'-]{2,60}$/u.test(city) ||
    typeof category !== "string" ||
    !/^[\p{L}\p{M}\p{N} &'-]{2,80}$/u.test(category.trim()) ||
    !["all", "listed", "missing"].includes(website)
  )
    throw Error("Choose a category and enter an Indian city.");
  const cache = db.collection("webmanager_access");
  const cityKey = "city:" + city.trim().toLowerCase();
  const key = cityKey + ":v2:" + category + ":" + website;
  const preset = Object.keys(categories).find(
    (k) => k.toLowerCase() === category.trim().toLowerCase(),
  );
  const clause = preset
    ? categories[preset]
    : '["name"~"' + category.trim() + '",i]';
  const get = (_id) => cache.findOne({ _id, expires: { $gt: new Date() } });
  const put = (_id, fields, ttl) =>
    cache.updateOne(
      { _id },
      { $set: { ...fields, expires: new Date(Date.now() + ttl) } },
      { upsert: true },
    );
  const cached = await get(key);
  if (cached) return cached.results;
  try {
    await cache.updateOne(
      { _id: "directory-cooldown", expires: { $lte: new Date() } },
      { $set: { expires: new Date(Date.now() + 10000) } },
      { upsert: true },
    );
  } catch {
    throw Error("Please wait 10 seconds before searching again.");
  }
  let location = await get(cityKey);
  if (!location) {
    const geo = await fetch(
      "https://nominatim.openstreetmap.org/search?" +
        new URLSearchParams({
          city: city.trim(),
          countrycodes: "in",
          format: "jsonv2",
          limit: "1",
        }),
      { headers, signal: AbortSignal.timeout(4500) },
    );
    if (!geo.ok) throw Error("City lookup unavailable. Try again later.");
    const [first] = await geo.json();
    if (!first) throw Error("City not found. Check the spelling.");
    location = { lat: Number(first.lat), lon: Number(first.lon) };
    await put(cityKey, location, 30 * 86400000);
  }
  const { lat, lon } = location;
  const data =
    "[out:json][timeout:5][maxsize:33554432];nwr(" +
    [lat - 0.06, lon - 0.07, lat + 0.06, lon + 0.07]
      .map((v) => v.toFixed(4))
      .join(",") +
    ")" +
    clause +
    '["name"];out tags 500;';
  let result;
  const failures = [];
  for (const url of [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ]) {
    try {
      const post = url.includes("maps.mail.ru");
      const params = new URLSearchParams({ data });
      const response = await fetch(post ? url : url + "?" + params, {
        ...(post ? { method: "POST", body: params } : {}),
        headers,
        signal: AbortSignal.timeout(9000),
      });
      if (response.ok) {
        const body = await response.json();
        if (!body.remark && Array.isArray(body.elements)) {
          result = body;
          break;
        }
      }
      failures.push(response.status);
    } catch (e) {
      failures.push(e.name);
      continue;
    }
  }
  if (!result)
    throw Error(
      "Map service busy. Try later or import a file. (" +
        failures.join(", ") +
        ")",
    );
  if (result.remark) throw Error("Incomplete map response. Try again later.");
  const results = uniqueContacts(
    result.elements
      .filter(({ tags: t }) =>
        websiteMatch(website, !!(t.website || t["contact:website"] || t.url)),
      )
      .map(({ tags: t }) => ({
        name: t.name,
        phone:
          t["contact:whatsapp"] ||
          t["contact:mobile"] ||
          t.mobile ||
          t["contact:phone"] ||
          t.phone,
        source:
          "OpenStreetMap · " +
          city +
          " · " +
          category +
          (t.website || t["contact:website"] || t.url
            ? " · Website listed"
            : " · No website listed"),
      })),
  ).slice(0, 100);
  await put(key, { results }, 86400000);
  return results;
}
