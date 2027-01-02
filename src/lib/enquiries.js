import { createHash, timingSafeEqual } from "node:crypto";
import { contactFingerprints, stampStatuses } from "./deletedContacts.js";
import { z } from "zod";
import { validate } from "./work.js";
import { validEmail } from "./leads.js";
export const source = "Stark Solutions";
const schema = z.object({
  id: z.uuid(),
  name: z
    .string()
    .trim()
    .min(1)
    .max(70)
    .regex(/^[^\r\n]+$/),
  email: z.string().trim().max(120).refine(validEmail),
  phone: z
    .string()
    .regex(/^([1-9]\d{7,14})?$/)
    .default(""),
  service: z.enum([
    "Websites",
    "Mobile apps",
    "Custom software",
    "Automation",
    "Other",
  ]),
  project: z.string().trim().min(1).max(1200),
});
function addLead(data, entry, now) {
  const leads = [...data.leads];
  const index = leads.findIndex(
    (l) => l.email?.toLowerCase() === entry.email.toLowerCase(),
  );
  const byNumber = entry.phone
    ? leads.findIndex((l) => l.phone === entry.phone)
    : -1;
  const pos = index >= 0 ? index : byNumber;
  const prior = pos >= 0 ? leads.splice(pos, 1)[0] : null;
  const notes = [
    source +
      " • " +
      entry.service +
      " • " +
      now.toISOString().slice(0, 16).replace("T", " ") +
      " UTC",
    entry.name + " — " + entry.email,
    entry.phone ? "WhatsApp +" + entry.phone : "",
    entry.project,
  ]
    .filter(Boolean)
    .join("\n");
  // A public submission must never overwrite an existing contact's trusted details.
  leads.unshift(
    prior
      ? { ...prior, notes: [notes, prior.notes].filter(Boolean).join("\n\n") }
      : {
          id: entry.id,
          name: entry.name,
          email: entry.email,
          // Preserve short international numbers in notes instead of treating them as Indian local numbers.
          phone: entry.phone.length === 10 ? "" : entry.phone,
          source,
          notes,
          outcome: "New",
          sent: "",
        },
  );
  return validate({ ...data, leads });
}
export async function saveEnquiry(backups, entry) {
  const now = new Date();
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        entry.email.toLowerCase(),
        entry.phone,
        entry.service,
        entry.project,
      ]),
    )
    .digest("hex");
  const filter = { _id: "owner" };
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await backups.findOne(filter);
    if (!current?.data) throw new Error("Owner workspace unavailable");
    if (
      current.submissions?.some(
        (x) =>
          x.id === entry.id ||
          (x.key === key && now.getTime() - x.time < 300000),
      )
    )
      return false;
    if (
      contactFingerprints(entry).some((key) =>
        current.deletedContactKeys?.includes(key),
      )
    )
      return "emailOnly";
    const data = addLead(validate(current.data), entry, now);
    stampStatuses(current, data.leads, now.getTime());
    const revision = current.revision ?? 1;
    const result = await backups.updateOne(
      { ...filter, revision: current.revision ?? { $exists: false } },
      {
        $set: { "data.leads": data.leads, saved: now, revision: revision + 1 },
        $push: {
          submissions: {
            $each: [{ key, id: entry.id, time: now.getTime() }],
            $slice: -256,
          },
        },
      },
    );
    if (result.matchedCount) return true;
  }
  throw new Error("Workspace busy");
}
export async function receive(request, { token, getBackups, notify }) {
  const reply = (code) =>
    Response.json(
      { ok: code === 201 },
      { status: code, headers: { "Cache-Control": "no-store" } },
    );
  if (!token || token.length < 32) return reply(503);
  const expected = Buffer.from("Bearer " + token);
  const sent = Buffer.from(request.headers.get("authorization") || "");
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected))
    return reply(401);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply(415);
  if (Number(request.headers.get("content-length")) > 8192) return reply(413);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(422);
  let fresh;
  try {
    fresh = await saveEnquiry(await getBackups(), parsed.data);
  } catch {
    return reply(503);
  }
  if (fresh)
    try {
      await notify({ ...parsed.data, emailOnly: fresh === "emailOnly" });
    } catch {
      if (fresh === "emailOnly") return reply(503);
      console.warn(
        "Enquiry saved. Email notification unavailable.",
        parsed.data.id,
      );
    }
  return reply(201);
}
