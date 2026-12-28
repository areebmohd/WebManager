import Papa from "papaparse";
import { Parser } from "htmlparser2";
import { uniqueContacts, validEmail, phoneNumber } from "./leads.js";
export function extract(text, filename) {
  const rows = [];
  function add(name, phone, email) {
    rows.push({ name, phone, email, source: filename });
  }
  if (/\.vcf$/i.test(filename) || /^BEGIN:VCARD/im.test(text)) {
    for (const card of text
      .replace(/\r?\n[ \t]/g, "")
      .split(/BEGIN:VCARD/i)
      .slice(1)) {
      const name = card.match(/^(?:FN|ORG)(?:;[^:\n]*)?:(.*)$/im)?.[1];
      const email = card.match(
        /^(?:item\d+\.)?EMAIL(?:;[^:\n]*)?:(.*)$/im,
      )?.[1];
      const start = rows.length;
      for (const [, phone] of card.matchAll(
        /^(?:item\d+\.)?TEL(?:;[^:\n]*)?:(.*)$/gim,
      ))
        add(name, phone, email);
      if (rows.length === start && email) add(name, "", email);
    }
  } else if (/\.html?$/i.test(filename)) {
    let title = "",
      heading = "",
      inTitle = false,
      inHeading = false,
      hidden = 0,
      link = null;
    const emails = new Set();
    let start = 0;
    function finishSection() {
      const phones = rows.slice(start);
      if (phones.length === 1 && emails.size === 1)
        phones[0].email = [...emails][0];
      else for (const email of emails) add(heading || title, "", email);
      emails.clear();
      start = rows.length;
    }
    const parser = new Parser({
      onopentag(tag, attrs) {
        if (["script", "style", "noscript", "template"].includes(tag)) hidden++;
        if (hidden) return;
        if (tag === "title") inTitle = true;
        if (/^h[1-6]$/.test(tag)) {
          finishSection();
          heading = "";
          inHeading = true;
        }
        if (tag === "a" && /^mailto:/i.test(attrs.href))
          emails.add(attrs.href.slice(7).split("?")[0]);
        if (tag === "a" && /^tel:/i.test(attrs.href))
          link = { phone: attrs.href, text: "" };
      },
      ontext(t) {
        if (hidden) return;
        if (inTitle) title += t;
        if (inHeading) heading += t;
        for (const email of t.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || [])
          emails.add(email);
        if (link) link.text += t;
        else
          for (const [phone] of t.matchAll(
            /(?<!\d)(?:\+?91[\s.-]?)?[6-9](?:[\s.-]?\d){9}(?!\d)/g,
          ))
            add(heading || title, phone);
      },
      onclosetag(tag) {
        if (["script", "style", "noscript", "template"].includes(tag)) hidden--;
        if (tag === "title") inTitle = false;
        if (/^h[1-6]$/.test(tag)) inHeading = false;
        if (tag === "a" && link) {
          add(heading || title || link.text, link.phone);
          link = null;
        }
      },
    });
    parser.end(text);
    finishSection();
  } else {
    const { data } = Papa.parse(text, { skipEmptyLines: "greedy" });
    const header = (data[0] || []).map((s) => s.trim().toLowerCase());
    const name = header.findIndex((s) =>
      /^(name|full name|first name|organization|company|business name|organisation)$/.test(
        s,
      ),
    );
    const email = header.findIndex((s) =>
      /^(e-?mail|email address|e-mail 1 - value)$/.test(s),
    );
    const columns = header.flatMap((s, i) =>
      /phone|mobile|whatsapp|^tel$/.test(s) && !/label|type/.test(s) ? [i] : [],
    );
    for (const row of data.slice(columns.length || email >= 0 ? 1 : 0)) {
      const address =
        email >= 0 ? row[email] : !columns.length ? row.find(validEmail) : "";
      const numbers = columns.length
        ? columns.map((col) => row[col]).filter(phoneNumber)
        : email < 0
          ? row.filter(phoneNumber)
          : [];
      const label =
        name >= 0
          ? row[name]
          : row.find((v) => !validEmail(v) && !phoneNumber(v));
      for (const phone of numbers.length ? numbers : [""])
        add(label, phone, address);
    }
  }
  return uniqueContacts(rows);
}
