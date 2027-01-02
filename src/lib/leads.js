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
  "Interested",
  "Not interested",
  "Not on WhatsApp",
];
export function websiteMatch(filter, listed) {
  return (
    filter === "all" ||
    (filter === "listed" && listed) ||
    (filter === "missing" && !listed)
  );
}
export function clientChat(phone) {
  const digits = phoneNumber(phone);
  return digits ? "https://wa.me/" + digits : "";
}

export function validEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value)
  );
}
export function contactKey(row) {
  return phoneNumber(row.phone) || row.email?.trim().toLowerCase();
}
export function uniqueContacts(rows, existing = []) {
  const seen = new Set(existing.map((x) => contactKey(x)));
  const result = [];
  for (const row of rows) {
    const phone = phoneNumber(row.phone);
    const email = String(row.email ?? "").trim();
    const key = contactKey({ phone, email });
    if ((!phone && !validEmail(email)) || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name:
        String(row.name || "")
          .trim()
          .slice(0, 160) || (phone ? "+" + phone : email),
      ...(validEmail(email) ? { email } : {}),
      phone,
      source: String(row.source || "").slice(0, 200),
    });
  }
  return result;
}
export function canBulkDeleteContact(lead, time = Date.now()) {
  if (lead.outcome === "Not interested") return true;
  if (!["Sent", "Not on WhatsApp"].includes(lead.outcome)) return false;
  return !!lead.statusSince && time - lead.statusSince >= 7 * 86400000;
}

export function canDeleteContact(lead) {
  return !["New", "Interested"].includes(lead.outcome ?? "New");
}

export function canContact(lead) {
  return !["Do not contact", "Not interested"].includes(lead.outcome);
}
export function emailLink(lead, subject, message) {
  if (!canContact(lead) || !validEmail(lead.email)) return "";
  const url = new URL("https://mail.google.com/mail/");
  url.search = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: lead.email,
    su: subject.replace(/[\r\n]+/g, " "),
    body: message,
  }).toString();
  return url.href;
}
export function canWhatsApp(lead) {
  return canContact(lead) && lead.outcome !== "Not on WhatsApp";
}
export function draftLink(lead, message) {
  if (!canWhatsApp(lead)) return "";
  const url = clientChat(lead.phone);
  const text = message.trim();
  return url && text ? url + "?text=" + encodeURIComponent(text) : url;
}
