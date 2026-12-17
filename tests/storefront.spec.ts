import { expect, test } from "@playwright/test";

test("storefront keeps its styles when external CSS requests fail", async ({
  page,
}) => {
  await page.route("**/api/state*", async (route) => {
    const response = await route.fetch({ url: "http://127.0.0.1:8012/state" });
    await route.fulfill({ response });
  });
  await page.route("**/*.css*", (route) => route.abort());
  await page.setViewportSize({ width: 1068, height: 786 });
  await page.goto("/#Home");
  await expect(page.locator(".hero")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(() => {
    const hero = document.querySelector(".hero")!;
    return {
      image: getComputedStyle(hero, "::before").backgroundImage,
      font: Array.from(document.fonts).some(
        (face) => face.family.includes("Jakarta") && face.status === "loaded",
      ),
      columns: getComputedStyle(
        document.querySelector(".cards")!,
      ).gridTemplateColumns.split(" ").length,
      width: document.documentElement.scrollWidth,
    };
  });
  expect(result.image).toContain("hero.webp");
  expect(result.font).toBeTruthy();
  expect(result.columns).toBe(4);
  expect(result.width).toBe(1068);
});
