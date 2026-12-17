import { sign, credentials } from "./login";
import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page, request }) => {
  const fixture = "http://127.0.0.1:8012";
  const signed = await request.post(fixture + "/auth/login", {
    data: credentials("admin"),
  });
  expect(signed.ok()).toBeTruthy();
  const reset = await request.post(fixture + "/admin/reset", {
    data: { code: "RESET" },
  });
  expect(reset.ok()).toBeTruthy();
  await page.route("**/api/**", async (route) => {
    const url = route.request().url().split("/api/")[1];
    const response = await route.fetch({ url: "http://127.0.0.1:8012/" + url });
    await route.fulfill({ response });
  });
});
test("mobile search and filters", async ({ page: p }) => {
  await p.goto("/");
  await expect(p.getByText("Live campus pools")).toBeVisible({
    timeout: 30000,
  });
  await p.locator(".hero").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ fullPage: true, path: "test-results/home.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "test-results/mobile.png" });
  expect(await p.evaluate(() => document.body.scrollWidth)).toBe(390);
  await p.getByPlaceholder("Search for food or restaurants").fill("paneer");
  await p.keyboard.press("Enter");
  await p.getByLabel("Diet").selectOption("Veg");
  await expect(p.getByText("Paneer Biryani", { exact: true })).toBeVisible();
  await expect(p.getByText("Chicken Dum Biryani", { exact: true })).toHaveCount(
    0,
  );
});
test("student checkout", async ({ page: p }) => {
  await p.goto("/#Login");
  await sign(p, "student");
  await p.locator(".pool").first().click();
  await expect(p.getByRole("heading", { name: "Pool cart" })).toBeVisible();
  await p.getByRole("button", { name: "Join pool", exact: true }).click();
  await p.getByText("Add", { exact: true }).first().click();
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹48");
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹120");
  await expect(p.getByText(/₹99 food · ₹120 total/)).toHaveCount(5);
  await p.getByText("Confirm demo payment").click();
  const code = p.getByText(/Pickup code \d/).first();
  const pin = (await code.innerText()).split(" ").pop()!;
  await p.getByPlaceholder("Enter pickup code").fill(pin, { timeout: 42000 });
  await p.getByText("Collect order").click();
  await expect(code).toHaveCount(0);
});
test("budget, assistant, partner and admin analytics", async ({ page: p }) => {
  await p.goto("/#Login");
  await sign(p, "student");
  await p.getByText("My budget").click();
  await p.getByLabel("monthly limit ₹").fill("3000");
  await p.getByText("Save limits").click();
  await expect(p.getByRole("status")).toHaveText("Saved");
  await p.goto("/#Campus%20AI");
  await p.getByText("Lunch under ₹150").click();
  await expect(p.locator(".answer")).toBeVisible();
  await p.getByText("Join Campus Pool", { exact: true }).first().click();
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹48");
  await p.getByText("Confirm demo payment").click();
  await expect(p.getByText(/Pickup code \d/)).toBeVisible();
  await p.goto("/#Profile");
  await sign(p, "partner");
  await expect(p.getByText(/5 orders/)).toBeVisible();
  await p.goto("/#Profile");
  await sign(p, "admin");
  await p.getByText("Business simulator").click();
  await expect(
    p.getByText("Pool margin", { exact: true }).first(),
  ).toBeVisible();
  await p.getByLabel("Delivery cost ₹").fill("1000");
  await expect(p.locator(".stats").last()).toContainText("-");
});

test("public survey and synthetic exclusion", async ({ page: p }) => {
  await p.goto("/#Survey");
  await p.locator('input[name="0"]').fill("2750");
  for (let i = 1; i <= 8; i++)
    await p.locator('select[name="' + i + '"]').selectOption({ index: 1 });
  await p.locator("textarea").fill("More pickup points");
  await p.getByText("Submit survey").click();
  await expect(p.getByText(/Response recorded/)).toBeVisible();
  await p.goto("/#Login");
  await sign(p, "admin");
  await p.getByText("Survey research").click();
  await expect(p.getByText(/1 responses/)).toBeVisible();
  await p.getByText("Include synthetic examples").click();
  await expect(p.getByText(/4 responses/)).toBeVisible();
  const download = p.waitForEvent("download");
  await p.getByText("Export CSV").click();
  expect((await download).suggestedFilename()).toBe("campus-research.csv");
});
test("pass redemption and dining request", async ({ page: p }) => {
  await p.goto("/#Login");
  await sign(p, "student");
  await p.getByText("Meal passes", { exact: true }).click();
  await p
    .locator('input[type="datetime-local"]')
    .first()
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await p.getByText("Redeem and schedule").first().click();
  await expect(p.getByText(/Pass · Demo payment/)).toBeVisible();
  await p.goto("/#Dining");
  await p
    .locator('input[type="datetime-local"]')
    .first()
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await p.getByText("Request booking").first().click();
  await expect(p.getByText(/Birthday · Biryani Junction/)).toBeVisible();
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
