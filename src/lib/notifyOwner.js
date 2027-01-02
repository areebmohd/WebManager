import nodemailer from "nodemailer";
const owner = "hellostarksolutions@gmail.com";
export function notification(entry) {
  return {
    from: owner,
    to: owner,
    replyTo: entry.email,
    subject: "New Stark Solutions enquiry · " + entry.service,
    text: [
      entry.emailOnly
        ? "This contact was previously deleted. This enquiry was delivered by email only."
        : "A new enquiry is saved in WebManager.",
      "Service: " + entry.service,
      "Name: " + entry.name,
      "Email: " + entry.email,
      entry.phone
        ? "WhatsApp: +" + entry.phone
        : "WhatsApp number not provided",
      "",
      "Visitor message:",
      entry.project,
      "",
      "Open WebManager: https://ashuwebmanager.vercel.app/",
    ].join("\n"),
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
export function mailer(pass) {
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user: owner, pass },
    connectionTimeout: 4500,
    greetingTimeout: 4000,
    socketTimeout: 6000,
  });
}
export async function notifyOwner(entry) {
  let pass = process.env.STARK_GMAIL_APP_PASSWORD;
  if (!pass && !process.env.VERCEL) {
    const { readFile } = await import("node:fs/promises");
    const { parseEnv } = await import("node:util");
    const local = parseEnv(await readFile(".env.stark-mail", "utf8"));
    pass = local.STARK_GMAIL_APP_PASSWORD;
  }
  if (!pass) throw Error("Gmail is not configured");
  await mailer(pass.replace(/\s/g, "")).sendMail(notification(entry));
}
