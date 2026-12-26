import { hashPassword } from "../src/lib/password.js";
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
  const email = process.env.WM_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.WM_OWNER_PASSWORD;
  if (
    !email ||
    !email.includes("@") ||
    !password ||
    password.length < 9 ||
    password.length > 256
  )
    throw Error("Missing credentials");
  if (current?.passwordHash && !process.argv.includes("--reset"))
    throw Error("Already configured");
  const passwordHash = await hashPassword(password);
  await auth.updateOne(
    { _id: "owner", digest },
    { $set: { email, passwordHash } },
    { upsert: true },
  );
  await auth.deleteMany({ _id: { $regex: /^[a-f0-9]{64}$/ } });
  console.log("Owner configured. Existing sessions revoked.");
} catch (err) {
  console.error(
    "Owner setup failed. Check credentials, existing owner and setup key.",
    err.code || err.name,
  );
  process.exitCode = 1;
} finally {
  await db?.client.close();
}
