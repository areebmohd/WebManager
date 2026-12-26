export function phoneNumber(raw) {
  let phone = String(raw ?? "")
    .trim()
    .replace(/^tel:/i, "")
    .split(/[;,]/)[0]
    .replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(phone)) return "";
  if (phone.startsWith("00")) phone = phone.slice(2);
  else if (phone.startsWith("+")) phone = phone.slice(1);
  else if (/^0?[1-9]\d{9}$/.test(phone)) phone = "91" + phone.slice(-10);
  return /^[1-9]\d{7,14}$/.test(phone) ? phone : "";
}
export const outcomes = [
  "New",
  "Sent",
  "Replied",
  "Interested",
  "Not interested",
  "Do not contact",
];
export function websiteMatch(filter, listed) {
  return (
    filter === "all" ||
    (filter === "listed" && listed) ||
    (filter === "missing" && !listed)
  );
}
export const categories = {
  "Coaching & education":
    '["amenity"~"^(school|college|university|language_school|training|coaching|education|music_school|kindergarten)$"]',
  "Coaching centres":
    '["name"~"coaching|academy|tutorial|tuition|institute|classes",i]',
  Shops: '["shop"]',
  "Restaurants & cafés": '["amenity"~"^(restaurant|cafe|fast_food)$"]',
  Hotels: '["tourism"~"^(hotel|guest_house|hostel|resort)$"]',
  "Clinics & hospitals": '["amenity"~"^(clinic|hospital|dentist|doctors)$"]',
  Offices: '["office"]',
};
export function uniqueContacts(rows, existing = []) {
  const seen = new Set(existing.map((x) => phoneNumber(x.phone)));
  const result = [];
  for (const row of rows) {
    const phone = phoneNumber(row.phone);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    result.push({
      name:
        String(row.name || "")
          .trim()
          .slice(0, 160) || "+" + phone,
      phone,
      source: String(row.source || "").slice(0, 200),
    });
  }
  return result;
}
export function draftLink(lead, message) {
  const phone = phoneNumber(lead.phone);
  if (
    !lead.consent ||
    !phone ||
    ["Do not contact", "Not interested"].includes(lead.outcome) ||
    !message.trim()
  )
    return "";
  return (
    "https://wa.me/" + phone + "?text=" + encodeURIComponent(message.trim())
  );
}
