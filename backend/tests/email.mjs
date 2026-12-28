import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { renderEmail } from "../src/email-template.ts";

const code = "a".repeat(64);
const web = (path) => "https://careflow.example.test" + path;
for (const [mail, path] of [
  [{ kind: "invite", code }, "/accept-invite"],
  [{ kind: "approved" }, "/login"],
  [{ kind: "reset", code, admin: true }, "/reset-password#admin-" + code],
  [{ kind: "reset", code, admin: false }, "/reset-password#" + code],
  [{ kind: "changed" }, null],
  [{ kind: "assisted" }, null],
]) {
  test(
    "CareFlow mail " + mail.kind + " " + (mail.admin ? "admin" : ""),
    async () => {
      const message = renderEmail(mail, web);
      if (path) {
        assert.ok(message.text.includes(web(path)));
        assert.ok(message.html.includes('href="' + web(path) + '"'));
      } else {
        assert.ok(!message.html.includes("href="));
      }
      if (mail.kind === "invite") {
        assert.ok(message.html.includes(code));
        assert.ok(message.text.includes(code));
      }
      const stream = nodemailer.createTransport({
        streamTransport: true,
        buffer: true,
      });
      const { message: raw } = await stream.sendMail({
        ...message,
        from: "sender@example.test",
        to: "staff@example.test",
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      const mime = raw.toString();
      assert.match(mime, /multipart\/alternative/);
      assert.match(mime, /text\/plain/);
      assert.match(mime, /text\/html/);
      for (const image of message.attachments) {
        assert.ok(message.html.includes("cid:" + image.cid));
        assert.ok(mime.includes("Content-ID: <" + image.cid + ">"));
      }
    },
  );
}
