import { checkContactChanges, stampStatuses } from "@/lib/deletedContacts";
import { googleMaps } from "@/lib/googleMaps";
import { database } from "@/lib/mongodb";
import { validate } from "@/lib/work";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";

import { verifyPassword } from "@/lib/password";
export const maxDuration = 90;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const lifetime = 7 * 24 * 3600;
function reply(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request) {
  if (
    request.headers.get("x-webmanager") !== "1" ||
    !request.headers.get("content-type")?.startsWith("application/json") ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({ error: "Invalid request." }, 403);
  const body = await request.json().catch(() => null);
  if (
    ![
      "login",
      "logout",
      "load",
      "save",
      "message",
      "email",
      "directory",
    ].includes(body?.action)
  )
    return reply({ error: "Unknown operation." }, 400);
  if (!process.env.MONGODB_URI)
    return reply({ error: "MongoDB is not configured." }, 503);
  const jar = await cookies();
  const token = jar.get("wm_session")?.value;
  const unauthorized = () => reply({ error: "Please sign in." }, 401);
  if (!token && body.action !== "login") return unauthorized();
  try {
    const db = await database();
    const access = db.collection("webmanager_access");
    if (body.action === "login") {
      const owner = await access.findOne({ _id: "owner" });
      if (!owner)
        return reply({ error: "Owner access has not been configured." }, 503);

      const email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const ip = request.headers.get("x-vercel-forwarded-for") || "local";
      const bucket =
        "attempt:" + digest(ip) + ":" + Math.floor(Date.now() / 600000);
      const attempts = await access.findOneAndUpdate(
        { _id: bucket },
        {
          $inc: { count: 1 },
          $setOnInsert: { expires: new Date(Date.now() + 1200000) },
        },
        { upsert: true, returnDocument: "after" },
      );
      if (attempts.count > 10)
        return reply(
          { error: "Too many attempts. Try again in 10 minutes." },
          429,
        );
      if (
        !(await verifyPassword(body.password, owner.passwordHash)) ||
        !email ||
        email !== owner.email
      )
        return reply({ error: "Incorrect email or password." }, 401);
      await access.deleteOne({ _id: bucket });
      const session = randomBytes(32).toString("base64url");
      await access.insertOne({
        _id: digest(session),
        expires: new Date(Date.now() + lifetime * 1000),
      });
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(request.url).hostname,
      );
      jar.set("wm_session", session, {
        httpOnly: true,
        secure: !local || request.headers.get("x-forwarded-proto") === "https",
        sameSite: "strict",
        path: "/",
        maxAge: lifetime,
      });
      return reply({ ok: true });
    }
    const id = digest(token);
    if (body.action === "logout") {
      await access.deleteOne({ _id: id });
      jar.delete("wm_session");
      return reply({ ok: true });
    }
    if (!(await access.findOne({ _id: id, expires: { $gt: new Date() } })))
      return unauthorized();
    if (body.action === "directory") {
      try {
        return reply(await googleMaps(db, body, request.signal));
      } catch (error) {
        return reply(
          {
            error: /^(Google Maps |Choose |Please wait)/.test(error.message)
              ? error.message
              : "Google Maps could not load. Try a shorter scan or import a file.",
          },
          503,
        );
      }
    }
    const backups = db.collection("webmanager_backups");

    if (body.action === "email") {
      const { subject, text } = body;
      if (
        typeof subject !== "string" ||
        subject.length > 160 ||
        /[\r\n]/.test(subject) ||
        typeof text !== "string" ||
        text.length > 1500
      )
        return reply({ error: "Invalid email template." }, 400);
      await backups.updateOne(
        { _id: "email" },
        { $set: { subject, text } },
        { upsert: true },
      );
      return reply({ ok: true });
    }
    if (body.action === "message") {
      if (typeof body.text !== "string" || body.text.length > 1500)
        return reply({ error: "Invalid WhatsApp message." }, 400);
      await backups.updateOne(
        { _id: "whatsapp" },
        { $set: { text: body.text } },
        { upsert: true },
      );
      return reply({ ok: true });
    }
    const conflict = () =>
      reply(
        {
          error:
            "Newer changes exist on another device. Close the editor to refresh before trying again.",
        },
        409,
      );
    if (body.action === "save") {
      let data;
      try {
        data = validate(body.data);
      } catch {
        return reply({ error: "Invalid workspace." }, 400);
      }
      let skippedIds = [];
      let statusChanges;
      const version = body.revision;
      if (!Number.isSafeInteger(version) || version < 0)
        return reply({ error: "Invalid revision." }, 400);
      const saved = new Date();
      if (version === 0) {
        statusChanges = stampStatuses(null, data.leads, saved.getTime());
        try {
          await backups.insertOne({ _id: "owner", revision: 1, data, saved });
        } catch (error) {
          if (error.code === 11000) return conflict();
          throw error;
        }
      } else {
        const filter =
          version === 1
            ? {
                _id: "owner",
                $or: [{ revision: 1 }, { revision: { $exists: false } }],
              }
            : { _id: "owner", revision: version };
        const current = await backups.findOne(filter, {
          projection: {
            "data.leads.id": 1,
            "data.leads.outcome": 1,
            "data.leads.sent": 1,
            "data.leads.statusSince": 1,
            saved: 1,
            "data.leads.phone": 1,
            "data.leads.email": 1,
            deletedContactKeys: 1,
          },
        });
        if (!current) return conflict();
        const checked = checkContactChanges(current, data.leads, body);
        if (checked.error) return reply({ error: checked.error }, 422);
        skippedIds = checked.skippedIds;
        data.leads = checked.leads;
        statusChanges = stampStatuses(current, data.leads, saved.getTime());
        const result = await backups.updateOne(filter, {
          ...(checked.addedKeys.length
            ? {
                $addToSet: { deletedContactKeys: { $each: checked.addedKeys } },
              }
            : {}),
          $set: { data, saved, revision: version + 1 },
        });
        if (!result.matchedCount) return conflict();
      }
      return reply({ revision: version + 1, skippedIds, statusChanges });
    }
    const [current, message, email] = await Promise.all([
      backups.findOne({ _id: "owner" }),
      backups.findOne({ _id: "whatsapp" }, { projection: { text: 1 } }),
      backups.findOne(
        { _id: "email" },
        { projection: { _id: 0, subject: 1, text: 1 } },
      ),
    ]);
    const drafts = { draft: message?.text ?? "", emailDraft: email };
    if (!current) return reply({ revision: 0, data: null, ...drafts });
    const revision = current.revision ?? 1;
    if (body.revision === revision) return reply({ revision, ...drafts });
    const data = validate(current.data);
    stampStatuses(current, data.leads);
    return reply({ ...drafts, data, revision });
  } catch {
    return reply(
      { error: "MongoDB is unavailable. Check your connection and retry." },
      503,
    );
  }
}
