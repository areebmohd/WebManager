import { googleMaps } from "@/lib/googleMaps";
import { directory } from "@/lib/directory";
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
    !["login", "logout", "load", "save", "contacts", "directory"].includes(
      body?.action,
    )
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
        if (body.source === "google")
          return reply(await googleMaps(db, body, request.signal));
        return reply({
          contacts: await directory(db, body.city, body.category, body.website),
        });
      } catch (error) {
        return reply(
          {
            error:
              /^(Google Maps |City |Choose |Wait |Please wait|Map service |Incomplete map)/.test(
                error.message,
              )
                ? error.message
                : body.source === "google"
                  ? "Google Maps could not load. Try a shorter scan or another source."
                  : "Directory unavailable. Try again later or import a file.",
          },
          503,
        );
      }
    }
    if (body.action === "contacts") {
      const contacts = await db
        .collection("leads")
        .find({}, { projection: { name: 1, phone: 1, _id: 0 } })
        .toArray();
      return reply({ contacts });
    }
    const backups = db.collection("webmanager_backups");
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
      const version = body.revision;
      if (!Number.isSafeInteger(version) || version < 0)
        return reply({ error: "Invalid revision." }, 400);
      const saved = new Date();
      if (version === 0) {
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
        const result = await backups.updateOne(filter, {
          $set: { data, saved, revision: version + 1 },
        });
        if (!result.matchedCount) return conflict();
      }
      return reply({ revision: version + 1 });
    }
    const current = await backups.findOne({ _id: "owner" });
    if (!current) return reply({ revision: 0, data: null });
    const revision = current.revision ?? 1;
    return reply(
      body.revision === revision
        ? { revision }
        : { data: validate(current.data), revision },
    );
  } catch {
    return reply(
      { error: "MongoDB is unavailable. Check your connection and retry." },
      503,
    );
  }
}
