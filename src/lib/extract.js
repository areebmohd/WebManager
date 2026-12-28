import Papa from "papaparse";
import { Parser } from "htmlparser2";
import { uniqueContacts } from "./leads.js";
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
    const parser = new Parser({
      onopentag(tag, attrs) {
        if (["script", "style", "noscript", "template"].includes(tag)) hidden++;
        if (hidden) return;
        if (tag === "title") inTitle = true;
        if (/^h[1-6]$/.test(tag)) {
          heading = "";
          inHeading = true;
        }
        if (tag === "a" && /^tel:/i.test(attrs.href))
          link = { phone: attrs.href, text: "" };
      },
      ontext(t) {
        if (hidden) return;
        if (inTitle) title += t;
        if (inHeading) heading += t;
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
      if (columns.length)
        for (const col of columns)
          add(row[name < 0 ? 0 : name], row[col], row[email]);
      else if (email >= 0) add(row[name], "", row[email]);
      else add(row.length > 1 ? row[0] : "", row[1] || row[0]);
    }
  }
  return uniqueContacts(rows);
}
