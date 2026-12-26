import { database } from "@/lib/mongodb";
import { validate } from "@/lib/work";
import { timingSafeEqual } from "node:crypto";

function reply(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
// Owner-initiated transfers only. Never accept legacy unauthenticated sync actions.
export async function POST(request) {
  const secret = process.env.WEBMANAGER_BACKUP_KEY;
  if (!secret || secret.length < 32 || !process.env.MONGODB_URI)
    return reply(
      {
        error:
          "Cloud access is off. Configure MongoDB and the private backup key first.",
      },
      503,
    );
  const token = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (token.length !== expected.length || !timingSafeEqual(token, expected))
    return reply({ error: "Incorrect backup key." }, 401);
  const body = await request.json().catch(() => null);
  if (!["save", "load", "contacts"].includes(body?.action))
    return reply({ error: "Unknown operation." }, 400);
  try {
    const db = await database();
    if (body.action === "contacts") {
      const contacts = await db
        .collection("leads")
        .find({}, { projection: { name: 1, phone: 1, _id: 0 } })
        .toArray();
      return reply({ contacts });
    }
    const backups = db.collection("webmanager_backups");
    if (body.action === "save") {
      const data = validate(body.data);
      await backups.replaceOne(
        { _id: "owner" },
        { data, saved: new Date() },
        { upsert: true },
      );
      return reply({ ok: true });
    }
    const backup = await backups.findOne({ _id: "owner" });
    return backup
      ? reply({ data: backup.data })
      : reply({ error: "No cloud backup found." }, 404);
  } catch {
    return reply(
      {
        error:
          "Transfer failed. Check the database connection and backup format.",
      },
      500,
    );
  }
}
