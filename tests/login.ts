import { expect, type Page } from "@playwright/test";
export function credentials(who: string) {
  return { email: who + "@example.org", password: process.env.QA_PASSWORD! };
}
export async function sign(p: Page, who = "student") {
  await p.goto("/#Login");
  const c = credentials(who);
  await p.getByPlaceholder("Email address").fill(c.email);
  await p.locator("input[name=password]").fill(c.password);
  const login = p.waitForResponse(
    (r) =>
      r.url().endsWith("/api/auth/login") && r.request().method() === "POST",
  );
  await p.locator("form button.primary").first().click();
  expect((await login).status()).toBe(200);
  await expect(
    p.getByRole("heading", { name: "Login", exact: true }),
  ).toHaveCount(0);
  await expect(p.locator(".avatar")).toBeVisible();
}
