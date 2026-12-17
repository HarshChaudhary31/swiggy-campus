import { sign } from "./login";
import { test, expect } from "@playwright/test";
test("native microphone attempt leaves typed search available", async ({
  page: p,
}) => {
  await p.route("**/api/**", async (r) => {
    const response = await r.fetch({
      url: "http://127.0.0.1:8012/" + r.request().url().split("/api/")[1],
    });
    await r.fulfill({ response });
  });
  await p.goto("/#Login");
  await sign(p, "student");
  await expect(p.locator(".avatar")).toBeVisible();
  await p.goto("/#Campus%20AI");
  console.log(
    "Browser speech API",
    await p.evaluate(
      () =>
        "SpeechRecognition" in window || "webkitSpeechRecognition" in window,
    ),
  );
  await p.getByRole("button", { name: "Voice", exact: true }).click();
  await expect(p.locator("aside, main section .cards").first()).toBeVisible({
    timeout: 19000,
  });
  console.log("Recognition outcome", await p.locator("aside").allInnerTexts());
  await expect(p.getByPlaceholder("Ask Campus AI")).toBeEditable();
  await expect(p.getByText("Listening…")).toHaveCount(0);
});
test("local images and font load", async ({ page: p }) => {
  await p.goto("/");
  await expect(p.locator(".hero")).toBeVisible();
  const result = await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from({ length: 44 }, async (_, i) => {
        const img = new Image();
        img.src = "/" + (i + 1) + ".webp";
        await img.decode();
      }),
    );
    return [
      Array.from(document.fonts).some(
        (x) => x.family.includes("Jakarta") && x.status === "loaded",
      ),
      getComputedStyle(document.querySelector(".hero")!, "::before")
        .backgroundImage,
    ];
  });
  expect(result[0]).toBeTruthy();
  expect(result[1]).toContain("hero.webp");
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
