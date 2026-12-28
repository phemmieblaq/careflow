import { renderEmail, type AccountEmail } from "./email-template.js";
import nodemailer from "nodemailer";

const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT || 587);
const local =
  host === "mailpit" ||
  /^cfui[0-9]+-mail$/.test(host ?? "") ||
  host === "localhost" ||
  host === "127.0.0.1";
const transport = host
  ? nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: !local,
      ignoreTLS: local,
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
      ...(!local && process.env.SMTP_USER
        ? {
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASSWORD,
            },
          }
        : {}),
    })
  : null;

export function web(path: string) {
  const url = new URL(
    path,
    process.env.CAREFLOW_WEB_URL || "http://localhost:3000",
  );
  const devLink =
    process.env.CAREFLOW_DEV_LOCAL_LINKS === "true" &&
    process.env.NODE_ENV !== "production" &&
    url.origin === "http://localhost:3000";
  if (!local && !devLink && url.protocol !== "https:")
    throw Error("HTTPS required for external mail");
  return url.href;
}

export async function sendMail(email: string, mail: AccountEmail) {
  try {
    if (!transport || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(email)) throw Error();
    await transport.sendMail({
      from: {
        name: "CareFlow",
        address: process.env.SMTP_FROM || "careflow@localhost.test",
      },
      to: { name: "", address: email },
      ...renderEmail(mail, web),
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return true;
  } catch {
    console.error("CareFlow email delivery failed", mail.kind);
    return false;
  }
}
