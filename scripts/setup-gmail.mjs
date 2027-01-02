import { writeFile } from "node:fs/promises";
import { mailer } from "../src/lib/notifyOwner.js";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

async function configure() {
  if (!process.stdin.isTTY) throw Error("Open this setup in a local terminal.");
  const hidden = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: hidden,
    terminal: true,
    historySize: 0,
  });
  console.log(
    "Stark Solutions - Gmail setup for hellostarksolutions@gmail.com",
  );
  console.log("Use a Google app password. Never enter your regular password.");
  process.stdout.write("App password (hidden, press Enter when done): ");
  const pass = await new Promise((resolve) => rl.question("", resolve));
  rl.close();
  console.log();
  const key = pass.replace(/\s/g, "");
  if (!/^[a-zA-Z0-9]{16}$/.test(key))
    throw Error("Expected a 16-character app password.");
  const smtp = mailer(key);
  try {
    await smtp.verify();
  } catch {
    throw Error(
      "Gmail verification failed. Check the app password and network. Nothing saved.",
    );
  } finally {
    smtp.close();
  }
  await writeFile(".env.stark-mail", "STARK_GMAIL_APP_PASSWORD=" + key + "\n", {
    mode: 0o600,
  });
  console.log(
    "Gmail connection verified. New local enquiries will trigger an email notification.",
  );
}
configure().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
