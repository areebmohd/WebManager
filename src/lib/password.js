import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
function key(password, salt) {
  return derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await key(password, salt)).toString("hex");
}
export async function verifyPassword(password, stored) {
  if (
    typeof password !== "string" ||
    !password ||
    password.length > 256 ||
    !stored
  )
    return false;
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  return (
    expected.length === 64 &&
    timingSafeEqual(await key(password, salt), expected)
  );
}
