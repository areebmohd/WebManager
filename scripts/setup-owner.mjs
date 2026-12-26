import { database } from "../src/lib/mongodb.js";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";

let db;
try {
  db = await database();
  const auth = db.collection("webmanager_access");
  const current = await auth.findOne({ _id: "owner" });
  let key = process.env.WEBMANAGER_BACKUP_KEY;
  if (!key) {
    if (current) throw Error("Owner already exists");
    key = randomBytes(32).toString("base64url");
    appendFileSync(".env.local", "\nWEBMANAGER_BACKUP_KEY=" + key + "\n", {
      mode: 0o600,
    });
  }
  if (key.length < 32) throw Error("Invalid key");
  const digest = createHash("sha256").update(key).digest("hex");
  if (current && current.digest !== digest) throw Error("Owner mismatch");
  await auth.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  if (!current) await auth.insertOne({ _id: "owner", digest });
  console.log("Owner verified. The private key is in .env.local.");
} catch (err) {
  console.error(
    "Owner setup failed. Verify the database connection and existing key.",
    err.code || err.name,
  );
  process.exitCode = 1;
} finally {
  await db?.client.close();
}
