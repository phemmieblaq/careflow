import { test, expect } from "@playwright/test";

async function visit(page, path) {
  await page.goto(path);
  await expect(page.locator(".demo-bar")).toBeVisible();
}
function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

test("settings persist and keyboard search opens the patient record", async ({
  page,
}) => {
  await visit(page, "/settings");
  await page.getByRole("switch", { name: /Dark mode/ }).check();
  await page.getByRole("switch", { name: /Larger text/ }).check();
  await page.reload();
  await expect(page.locator(".workspace")).toHaveAttribute("data-dark", "true");
  await expect(page.locator(".workspace")).toHaveAttribute(
    "data-large",
    "true",
  );
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search workspace").fill("patients with NEWS2 above 5");
  await expect(page.locator(".command-row")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Taylor James" }),
  ).toBeVisible();
  await button(page, "Compare").click();
  await expect(page.locator(".comparison")).toContainText("Respiratory rate");
});

test("phone bed drawer opens observation form for the right patient", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await visit(page, "/ward");
  await page.locator(".bed-card").first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("PT-1076");
  await button(drawer, "Record observation").click();
  await expect(page.locator(".ward-dialog select").first()).toHaveValue(
    "PT-1076",
  );
  await page.keyboard.press("Escape");
  await button(page, "More").click();
  await button(page.getByRole("dialog"), "Analytics").click();
  await expect(
    page.getByRole("heading", { name: "Ward analytics" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await button(page, "Download CSV").click();
  expect((await download).suggestedFilename()).toBe("careflow-demo-report.csv");
});
test("review request syncs to the nurse and acknowledgement returns to the HCA", async ({
  page,
  context,
}) => {
  await visit(page, "/patients/PT-1080");
  const nurse = await context.newPage();
  await visit(nurse, "/nurse/escalations");
  await button(page, "Flag concern").click();
  await page.locator("dialog[open] textarea").fill("Synthetic note");
  await button(page, "Request review").click();
  const record = nurse.locator("article").filter({ hasText: "Alex Lee" });
  await button(record, "Open case").click();
  await nurse.locator("dialog[open] textarea").fill("Received");
  await button(nurse, "Acknowledge").click();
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
    "patients/PT-1080",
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
    ...[
      "",
      "wards",
      "patients",
      "staff",
      "simulation",
      "settings",
      "profile",
    ].map((r) => "/admin/" + r),
  ]) {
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
