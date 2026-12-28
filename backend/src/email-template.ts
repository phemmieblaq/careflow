import { readFileSync } from "node:fs";

export type AccountEmail =
  | { kind: "invite"; code: string }
  | { kind: "approved" }
  | { kind: "reset"; code: string; admin: boolean }
  | { kind: "changed" }
  | { kind: "assisted" };

type Content = {
  subject: string;
  category: string;
  title: string;
  intro: string;
  note: string;
  action?: { label: string; url: string };
  code?: string;
  expiry?: string;
};

function content(mail: AccountEmail, web: (path: string) => string): Content {
  switch (mail.kind) {
    case "invite":
      return {
        subject: "Administrator invitation",
        category: "Administrator invitation",
        title: "Welcome to CareFlow",
        intro:
          "You’ve been invited to manage wards and staff as a CareFlow administrator. Use this email address and the invitation code below to activate your account.",
        code: mail.code,
        expiry: "Valid for 24 hours",
        action: { label: "Activate account", url: web("/accept-invite") },
        note: "Keep this code private. If you weren’t expecting an invitation, confirm it with your organisation before activating your account.",
      };
    case "approved":
      return {
        subject: "Account approved",
        category: "Staff access",
        title: "Your account is ready",
        intro:
          "Your administrator has approved your access to CareFlow. Sign in with your work email and password to open your ward workspace.",
        action: { label: "Sign in to CareFlow", url: web("/login") },
        note: "If you didn’t request a CareFlow account, contact your organisation’s administrator.",
      };
    case "reset":
      return {
        subject: "Reset your password",
        category: "Account security",
        title: "Reset your password",
        intro:
          "We received a request to reset your CareFlow password. Use the secure link below to choose a new one." +
          (mail.admin
            ? " Have your authenticator or a backup code ready."
            : ""),
        expiry: "Single-use link · Expires in 15 minutes",
        action: {
          label: "Reset password",
          url:
            web("/reset-password") + (mail.admin ? "#admin-" : "#") + mail.code,
        },
        note: "Didn’t request a reset? Leave the link unopened and let your administrator know. Your password hasn’t changed.",
      };
    case "changed":
      return {
        subject: "Your password changed",
        category: "Account security",
        title: "Your password has changed",
        intro:
          "Your CareFlow password was updated. We signed you out on all devices. Use your new password the next time you sign in.",
        note: "If you didn’t change your password, contact your organisation’s administrator immediately.",
      };
    case "assisted":
      return {
        subject: "Administrator-assisted recovery",
        category: "Account security",
        title: "A reset code was issued",
        intro:
          "An administrator issued a single-use password reset code for your CareFlow account. Use the code your administrator gave you on the password reset page.",
        expiry: "Code expires in 15 minutes",
        note: "If you didn’t ask for help resetting your password, contact your organisation immediately. Never share your code.",
      };
  }
}

const images = ["mark", "pulse"].map((name) => ({
  filename: name + ".png",
  cid: name + "@careflow",
  contentType: "image/png",
  content: readFileSync(new URL("../assets/" + name + ".png", import.meta.url)),
}));
const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function renderEmail(mail: AccountEmail, web: (path: string) => string) {
  const { subject, category, title, intro, action, code, expiry, note } =
    content(mail, web);
  const text = [
    title,
    intro,
    code && "Invitation code: " + code,
    expiry,
    action && action.label + ": " + action.url,
    note,
    "CareFlow · Staff portal",
  ]
    .filter(Boolean)
    .join("\n\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject)}</title>
<style>@media only screen and (max-width:520px){.outer{padding:16px 8px!important}.body{padding:26px 20px!important}.brand{padding-left:16px!important}.wave{display:none!important}.headline{font-size:26px!important;line-height:32px!important}.cta{width:100%!important}.code{font-size:14px!important}}</style>
</head>
<body style="margin:0;background:#eff5f8;font-family:Arial,Helvetica,sans-serif;color:#082b45">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eff5f8"><tr><td class="outer" align="center" style="padding:40px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:580px;border-radius:18px;overflow:hidden;border:1px solid #dce7ed">
<tr><td bgcolor="#082b45" style="border-bottom:4px solid #43e6d2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="brand" height="94" style="padding-left:32px;color:#ffffff;font-size:27px;font-weight:bold;letter-spacing:-1px;white-space:nowrap">
<img src="cid:mark@careflow" width="46" height="46" alt="" style="vertical-align:middle;margin-right:6px">Care<span style="color:#67ebd9">Flow</span></td>
<td class="wave" width="250"><img src="cid:pulse@careflow" width="250" height="94" alt="" style="display:block"></td>
</tr></table></td></tr>
<tr><td class="body" style="padding:36px 40px 32px">
<p style="margin:0 0 10px;color:#08796f;font-size:12px;letter-spacing:1.6px;font-weight:bold;text-transform:uppercase">${escape(category)}</p>
<h1 class="headline" style="margin:0 0 14px;font-size:31px;line-height:38px;letter-spacing:-.9px;color:#082b45">${escape(title)}</h1>
<p style="margin:0;color:#385368;font-size:16px;line-height:25px">${escape(intro)}</p>
${
  code
    ? `<div style="background:#effaf8;border:1px solid #bfe6e0;padding:16px 18px;border-radius:10px;margin-top:22px">
<p style="margin:0 0 8px;font-weight:bold;font-size:14px;color:#08685f">Invitation code</p>
<div class="code" style="font:16px/23px 'Courier New',monospace;word-break:break-all;overflow-wrap:anywhere;color:#082b45">${escape(code)}</div></div>`
    : ""
}
${expiry ? `<p style="margin:14px 0 0;font-size:14px;line-height:21px;color:#08796f;font-weight:bold">${escape(expiry)}</p>` : ""}
${
  action
    ? `<table class="cta" role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px"><tr><td align="center" bgcolor="#1266a3" style="border-radius:9px;mso-padding-alt:15px 26px">
<a href="${escape(action.url)}" style="display:block;padding:15px 26px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${escape(action.label)} &nbsp;→</a></td></tr></table>`
    : ""
}
<p style="border-top:1px solid #e0e9ed;padding-top:20px;margin:28px 0 0;font-size:14px;line-height:22px;color:#526b7c">${escape(note)}</p>
</td></tr></table>
<p style="color:#526b7c;font-size:13px;line-height:20px;margin:20px 0 0"><strong>CareFlow</strong> &nbsp;·&nbsp; Staff portal<br>Automated message. Please don’t reply.</p>
</td></tr></table></body></html>`;
  return { subject: "CareFlow | " + subject, text, html, attachments: images };
}
