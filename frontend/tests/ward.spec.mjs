import { test, expect } from "@playwright/test";

import { createRequire } from "node:module";
const { TOTP } = createRequire(
  new URL("../../backend/package.json", import.meta.url),
)("otpauth");
import { readFileSync, writeFileSync } from "node:fs";
async function verify(page, role) {
  await expect(page.locator("[name=factor]")).toBeVisible({ timeout: 20000 });
  const enrolling = await page.locator("details code").count();
  const file = process.env.CAREFLOW_TEST_CODES + "/" + role;
  const saved = enrolling ? [] : JSON.parse(readFileSync(file, "utf8"));
  const code = enrolling
    ? new TOTP({
        secret: await page.locator("details code").textContent(),
      }).generate()
    : saved.pop();
  if (!enrolling) writeFileSync(file, JSON.stringify(saved));
  await page.fill("[name=factor]", code);
  await button(page, "Verify and continue").click();
  if (enrolling) {
    await expect(page.locator("code")).toHaveCount(10);
    writeFileSync(
      file,
      JSON.stringify(await page.locator("code").allTextContents()),
      { mode: 0o600 },
    );
    await page.getByText("I saved my codes").click();
  }
}
async function visit(page, path) {
  await page.goto(path);
  await expect(page.locator(".ward-status")).toBeVisible();
}
function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function login(page, role) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(role + "@staff.test");
  await page
    .locator("#login-password")
    .fill(process.env.CAREFLOW_TEST_PASSWORD);
  await button(page, "Log in").click();
  if (["admin", "manager"].includes(role)) await verify(page, role);
  // The isolated Next.js server compiles each role's home on first login.
  await expect(page.locator(".ward-status")).toBeVisible({ timeout: 30000 });
  await expect(
    page.getByText(/Exit demo|Switch roles|Synthetic data/),
  ).toHaveCount(0);
}
test("no session cannot enter any role", async ({ page }) => {
  for (const route of ["/", "/nurse", "/admin", "/workspace"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  }
});
test("roles are fixed and logout removes access", async ({ page }) => {
  for (const [role, wrong, home] of [
    ["hca", "/nurse", "/"],
    ["nurse", "/admin", "/nurse"],
    ["admin", "/", "/admin"],
  ]) {
    await login(page, role);
    await page.goto(wrong);
    await expect(page).toHaveURL(process.env.CAREFLOW_TEST_URL + home);
    await button(page, "Log out").first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(home);
    await expect(page).toHaveURL(/\/login$/);
  }
});
test("admin grants an account and maintains ward assignments", async ({
  page,
}) => {
  await login(page, "admin");
  await visit(page, "/admin/staff");
  await page
    .locator("article")
    .filter({ hasText: "pending@staff.test" })
    .getByText("Manage")
    .click();
  await page
    .locator("select[name=wardId]")
    .selectOption({ label: "Demo Ward 4" });
  await page.locator("select[name=access]").selectOption("active");
  await button(page, "Save changes").click();
  await expect(page.getByText("Directory saved")).toBeVisible();
  await visit(page, "/admin/wards");
  await page.getByLabel("Ward name").fill("New unit");
  await button(page, "Add ward").click();
  await expect(
    page.locator("article").filter({ hasText: "New unit" }),
  ).toBeVisible();
  await visit(page, "/admin/patients");
  await page.getByLabel("First name").fill("River");
  await page.getByLabel("Last name").fill("Smith");
  await page.getByLabel("Assigned ward").selectOption({ label: "Demo Ward 4" });
  await page.getByLabel("Bed", { exact: true }).fill("C3");
  await button(page, "Add patient").click();
  await expect(page.getByText("Directory saved")).toBeVisible();
  await button(page, "Log out").first().click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, "pending");
  await expect(
    page.locator(".patient-link").filter({ hasText: "River Smith" }),
  ).toBeVisible();
  await expect(page.getByText("Alex Lee")).toHaveCount(0);
});
test("settings persist and keyboard search opens the patient record", async ({
  page,
}) => {
  await login(page, "hca");
  await visit(page, "/settings");
  for (const name of [/Dark mode/, /Larger text/]) {
    const saved = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/settings",
    );
    await page.getByRole("switch", { name }).check();
    expect((await saved).ok()).toBeTruthy();
  }
  await page.reload();
  await expect(page.locator(".workspace")).toHaveAttribute("data-dark", "true");
  await expect(page.locator(".workspace")).toHaveAttribute(
    "data-large",
    "true",
  );
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search workspace")).toBeVisible({
      timeout: 700,
    });
  }).toPass({ timeout: 8000 });
  await page.getByLabel("Search workspace").fill("Taylor James");
  await expect(page.locator(".command-row")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Taylor James" }),
  ).toBeVisible();
  await expect(page.getByText("No observations for this date.")).toBeVisible();
});

test("phone bed drawer opens observation form for the right patient", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await login(page, "hca");
  await visit(page, "/ward");
  await page.locator(".bed-card").first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("DEMO-001");
  await button(drawer, "Record observation").click();
  await expect(page.locator(".ward-dialog select").first()).toHaveValue(
    "DEMO-001",
  );
  await page.keyboard.press("Escape");
  await button(page, "More").click();
  await button(page.getByRole("dialog"), "Analytics").click();
  await expect(
    page.getByRole("heading", { name: "Ward analytics" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await button(page, "Download CSV").click();
  expect((await download).suggestedFilename()).toBe("careflow-report.csv");
});
test("review request syncs to the nurse and acknowledgement returns to the HCA", async ({
  page,
  browser,
}) => {
  await login(page, "hca");
  await visit(page, "/patients/DEMO-001");
  const nurse = await browser.newPage({
    baseURL: process.env.CAREFLOW_TEST_URL,
  });
  await login(nurse, "nurse");
  await visit(nurse, "/nurse/escalations");
  await button(page, "Flag concern").click();
  await page.locator("dialog[open] textarea").fill("Synthetic note");
  await button(page, "Request review").click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await nurse.reload();
  const record = nurse.locator("article").filter({ hasText: "Alex Lee" });
  await button(record, "Open case").click();
  await nurse.locator("dialog[open] textarea").fill("Received");
  await button(nurse, "Acknowledge").click();
  await expect(nurse.locator("dialog[open]")).toHaveCount(0);
  await nurse.close();
  await page.reload();
  await expect(
    page.locator(".facts").filter({ hasText: "Latest NEWS2" }),
  ).toContainText("Acknowledged");
  await button(page, "View escalation").click();
  await expect(button(page, "Start review")).toHaveCount(0);
});
test("all workspace routes fit narrow and wide screens", async ({ page }) => {
  test.setTimeout(180000);
  const routes = [
    "",
    "patients",
    "patients/DEMO-001",
    "shift",
    "escalations",
    "handover",
    "ward",
    "analytics",
    "settings",
    "profile",
  ];
  for (const route of [
    ...routes.map((r) => "/" + r),
    ...routes.map((r) => "/nurse/" + r),
    ...["", "wards", "patients", "staff", "settings", "profile"].map(
      (r) => "/admin/" + r,
    ),
  ]) {
    if (["/", "/nurse/", "/admin/"].includes(route)) {
      await page.context().clearCookies();
      await login(page, route.split("/")[1] || "hca");
    }
    await visit(page, route);
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      expect(overflow, route + " at " + width).toBe(false);
    }
  }
});

test("Super Admin issues a single-use administrator invitation", async ({
  page,
  browser,
}) => {
  await page.goto("/login");
  await page.fill("[name=email]", "owner@staff.test");
  await page.fill("#login-password", process.env.CAREFLOW_TEST_PASSWORD);
  await button(page, "Log in").click();
  await verify(page, "owner");
  await expect(page).toHaveURL(/\/super-admin$/);
  await page.getByRole("link", { name: /Review staff requests/ }).click();
  await expect(page).toHaveURL(/\/admin\/staff$/);
  await page.getByRole("link", { name: "Super Admin dashboard" }).click();
  await page.fill("[name=email]", "manager@staff.test");
  await button(page, "Create invitation").click();
  const code = await page.locator("code").first().innerText();
  const recipient = await browser.newPage({
    baseURL: process.env.CAREFLOW_TEST_URL,
  });
  await recipient.goto("/accept-invite");
  for (const [name, value] of Object.entries({
    first: "Test",
    last: "Manager",
    email: "manager@staff.test",
    code,
    password: process.env.CAREFLOW_TEST_PASSWORD,
    confirm: process.env.CAREFLOW_TEST_PASSWORD,
  }))
    await recipient.fill("[name=" + name + "]", value);
  await button(recipient, "Activate administrator account").click();
  await expect(recipient).toHaveURL(/\/login$/);
  await login(recipient, "manager");
  await recipient.goto("/super-admin");
  await expect(recipient).toHaveURL(/\/admin$/);
  await page.reload();
  await page.getByRole("link", { name: "Ward administration" }).click();
  await expect(
    page.getByRole("link", { name: "Super Admin dashboard" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Super Admin dashboard" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("group", { name: "manager@staff.test" })
    .getByRole("button", { name: "Disable" })
    .click();
  await expect(page.getByText("manager@staff.test · Disabled")).toBeVisible();
  await recipient.reload();
  await expect(recipient).toHaveURL(/\/login$/);
  await recipient.close();
});

test("email recovery, session revocation and password change", async ({
  page,
  request,
}) => {
  const email = "nurse@staff.test";
  const updated = crypto.randomUUID();
  await login(page, "nurse");
  await page.goto("/login");
  await page.getByText("Forgot password?").click();
  await expect(page).toHaveURL(/forgot-password$/);
  await expect(button(page, "Send reset link")).toBeVisible();
  await page.fill("[name=email]", email);
  await button(page, "Send reset link").click();
  await expect(page.getByText(/If your account is active/)).toBeVisible();
  let id;
  await expect
    .poll(async () => {
      const inbox = await (
        await request.get(process.env.MAIL_TEST_URL + "/api/v1/messages")
      ).json();
      id = inbox.messages.find(
        (m) =>
          m.Subject === "CareFlow | Reset your password" &&
          m.To.some((t) => t.Address === email),
      )?.ID;
      return !!id;
    })
    .toBe(true);
  const mail = await (
    await request.get(process.env.MAIL_TEST_URL + "/api/v1/message/" + id)
  ).json();
  const link = mail.Text.match(
    /http:\/\/localhost:3311\/reset-password#[a-f0-9]{64}/,
  )[0];
  await page.goto(link);
  await expect(page.locator("[name=code]")).toHaveValue(/[a-f0-9]{64}/);
  await page.fill("[name=password]", updated);
  await page.fill("[name=confirm]", updated);
  await button(page, "Reset password").click();
  await expect(page.getByText(/Password updated/)).toBeVisible({
    timeout: 30000,
  });
  await page.goto("/login");
  await page.fill("[name=email]", email);
  await page.fill("#login-password", updated);
  await button(page, "Log in").click();
  await expect(page.locator(".ward-status")).toBeVisible();
  await page.goto("/security");
  await page.fill("[name=current]", updated);
  await page.fill("[name=password]", process.env.CAREFLOW_TEST_PASSWORD);
  await page.fill("[name=confirm]", process.env.CAREFLOW_TEST_PASSWORD);
  await button(page, "Change password").click();
  await expect(page.getByText(/Password updated/)).toBeVisible({
    timeout: 30000,
  });
  await login(page, "nurse");
});

test("admin-assisted recovery requires identity and password confirmation", async ({
  page,
}) => {
  await login(page, "admin");
  await visit(page, "/admin/staff");
  await page
    .locator("article")
    .filter({ hasText: "hca@staff.test" })
    .getByText("Manage")
    .click();
  await button(page, "Password and sessions").click();
  await page.getByText("I verified the staff member’s identity").click();
  await page.fill("[name=current]", process.env.CAREFLOW_TEST_PASSWORD);
  await button(page, "Issue recovery code").click();
  await expect(page.locator("code").first()).toHaveText(/^[a-f0-9]{64}$/);
});

test("shift allocation, delegation and review sync without reload", async ({
  page,
  browser,
}) => {
  const nurse = await browser.newPage({
    baseURL: process.env.CAREFLOW_TEST_URL,
  });
  await login(nurse, "nurse");
  await visit(nurse, "/nurse/shift");
  await login(page, "hca");
  await page.setViewportSize({ width: 375, height: 830 });
  await visit(page, "/shift");
  await nurse.fill("[name=label]", "Day shift");
  await button(nurse, "Start shift").click();
  await nurse.locator("[name=patient]").first().selectOption("DEMO-001");
  await nurse.locator("[name=hca]").selectOption({ label: "hca Tester" });
  await button(nurse, "Allocate patient").click();
  await expect(page.locator(".shift-board a").first()).toContainText(
    "Alex Lee",
  );
  await visit(page, "/");
  const overview = page.getByRole("region", { name: "Shift overview" });
  await expect(overview).toContainText("No tasks assigned yet");
  await nurse.fill("[name=title]", "Test follow-up");
  const due = new Date(Date.now() + 3600000);
  await nurse.fill(
    "[name=due]",
    new Date(+due - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  );
  await button(nurse, "Delegate task").click();
  await expect(overview).toContainText("Test follow-up");
  await expect(overview).toContainText("Alex Lee");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await overview.getByRole("link", { name: /Open my shift/ }).click();
  await expect(
    page.getByRole("heading", { name: "Test follow-up" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Notifications,/ }).click();
  await expect(
    page.locator("dialog").getByText("New task · Test follow-up"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await button(nurse, "Set high").click();
  await expect(page.getByText("High · Pending")).toBeVisible();
  for (const tab of [page, nurse])
    for (const width of [320, 768, 1024, 1440]) {
      await tab.setViewportSize({ width, height: 820 });
      expect(
        await tab.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
  page.once("dialog", (dialog) => dialog.accept());
  await visit(nurse, "/nurse");
  const wardSummary = nurse.getByRole("region", { name: "Shift overview" });
  await expect(wardSummary).toContainText("High priority");
  await button(page, "Mark complete").click();
  await expect(wardSummary).toContainText("1 of 1 tasks complete");
  await expect(wardSummary).toContainText("ready for review");
  await wardSummary.getByRole("link", { name: /Manage shift/ }).click();
  await button(nurse, "Mark reviewed").click();
  await expect(page.getByText("High · Reviewed")).toBeVisible();
  nurse.once("dialog", (dialog) => dialog.accept());
  await button(nurse, "End shift").click();
  await expect(page.getByText("No active shift")).toBeVisible();
  await nurse.close();
});

test("NEWS2 emergency, automatic nurse alert, review and SBAR", async ({
  page,
  browser,
}) => {
  const nurse = await browser.newPage({
    baseURL: process.env.CAREFLOW_TEST_URL,
  });
  await login(nurse, "nurse");
  await visit(nurse, "/nurse/escalations");
  await login(page, "hca");
  await visit(page, "/patients/DEMO-002");
  await button(page, "Record observation").first().click();
  const dialog = page.locator("dialog[open]");
  const numbers = dialog.locator("input[type=number]");
  for (const [i, v] of ["22", "95", "98", "115", "37.2"].entries())
    await numbers.nth(i).fill(v);
  await dialog.locator("[name=oxygen]").selectOption("No");
  await dialog.locator("[name=consciousness]").selectOption("Alert");
  await dialog.locator("[name=eligible]").check();
  await dialog.locator("[name=scale]").selectOption("1");
  await expect(dialog).toContainText("NEWS2 7 · Emergency response");
  await button(dialog, "Save observation").click();
  await expect(dialog).toHaveCount(0);
  const card = nurse.locator("article").filter({ hasText: "Taylor James" });
  await expect(card).toContainText("Low systolic BP 98 mmHg");
  await expect(card).toContainText("Elevated pulse 115 bpm");
  await expect(
    nurse.getByText("Continuous monitoring", { exact: true }),
  ).toBeVisible();
  await button(nurse, "Open case").first().waitFor();
  await button(card, "Open case").click();
  await nurse.locator("dialog[open] textarea").fill("Synthetic review");
  await button(nurse, "Acknowledge").click();
  await expect(nurse.locator("dialog[open]")).toHaveCount(0);
  await expect(
    page.locator(".facts").filter({ hasText: "Latest NEWS2" }),
  ).toContainText("Acknowledged");
  await button(page, "Write a handover note").first().click();
  await button(dialog, "Generate SBAR draft").click();
  await expect(dialog.locator("textarea")).toHaveValue(
    /NEWS2 7.*Emergency response[\s\S]*Elevated pulse 115 bpm[\s\S]*Recommendation: Activate/,
  );
  await dialog
    .locator("[name=to]")
    .selectOption({ label: "nurse Tester · Nurse" });
  await dialog.locator("input[type=checkbox]").check();
  await button(dialog, "Send handover").click();
  await expect(dialog).toHaveCount(0);
  for (const [verb, note] of [
    ["Start review", "Review underway"],
    ["Close case", "Documented follow-up plan confirmed"],
  ]) {
    await button(card, "Open case").click();
    await nurse.locator("dialog[open] textarea").fill(note);
    await button(nurse, verb).click();
    await expect(nurse.locator("dialog[open]")).toHaveCount(0);
  }
  await expect(button(page, "Flag concern")).toBeVisible();
  await button(page, "Write a handover note").first().click();
  await button(dialog, "Generate SBAR draft").click();
  await expect(dialog.locator("textarea")).toHaveValue(
    /Escalation closed by nurse Tester[\s\S]*Last recorded NEWS2 7[\s\S]*Documented follow-up plan confirmed/,
  );
  await expect(dialog.locator("textarea")).not.toHaveValue(
    /Activate the local|Continuous monitoring/,
  );
  await expect(dialog).toContainText("Saved in Handover");
  await button(dialog, "Close").click();
  await visit(page, "/handover");
  await button(page, "Drafts").click();
  await button(page, "Resume draft").click();
  await expect(dialog.locator("textarea")).toHaveValue(
    /Documented follow-up plan confirmed/,
  );
  await visit(nurse, "/nurse/handover");
  await button(nurse, "Drafts").click();
  await expect(nurse.getByText("No saved drafts.")).toBeVisible();
  await button(nurse, "Unread").click();
  await expect(nurse.locator(".notes-page article")).toHaveCount(1);
  await dialog
    .locator("[name=to]")
    .selectOption({ label: "nurse Tester · Nurse" });
  await dialog.locator("input[type=checkbox]").check();
  await button(dialog, "Send handover").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("No saved drafts.")).toBeVisible();
  await button(page, "From you").click();
  await expect(page.locator(".notes-page article")).toHaveCount(2);
  await expect(nurse.locator(".notes-page article")).toHaveCount(2);
  await button(nurse, "Review").first().click();
  await button(nurse, "Mark reviewed").click();
  await expect(nurse.locator(".notes-page article")).toHaveCount(1);
  await expect(
    page.locator(".notes-page article").filter({ hasText: "Reviewed" }),
  ).toHaveCount(1);
  await button(nurse, "To you").click();
  await expect(nurse.locator(".notes-page article")).toHaveCount(2);
  await nurse.close();
});
