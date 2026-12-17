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
import type { Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
test("seven viewport sizes and navigation", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (x) => {
    if (x.type() === "error") errors.push(x.text());
  });
  await sign(p);
  for (const name of [
    "Home",
    "Campus",
    "Restaurants",
    "Menu/1",
    "Dish/1",
    "Campus Pool",
    "Create/1/Pool",
    "Room/1",
    "Group cart",
    "Deals",
    "Orders",
    "Budget",
    "Rewards",
    "Profile",
    "Meal passes",
    "Dining",
    "Campus AI",
    "Survey",
    "Simulator",
    "More",
    "Login",
    "Register",
    "partner",
    "admin",
    "Research",
  ]) {
    if (name === "partner" || name === "admin") await sign(p, name);
    await p.goto("/#" + encodeURI(name));
    const heading =
      (
        {
          "Menu/1": "Biryani Junction",
          "Dish/1": "Chicken Dum Biryani",
          "Create/1/Pool": "Start a pool",
          "Room/1": "Pool cart",
          partner: "Restaurant workspace",
          admin: "Campus operations",
        } as Record<string, string>
      )[name] || name;
    if (name !== "Home")
      await expect(p.locator("main h2").first()).toHaveText(heading);
    for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate(
        () =>
          new Promise<void>((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      if (["Home", "Create/1/Pool", "Register"].includes(name))
        await p.screenshot({
          path: "/tmp/check-" + name.split("/")[0] + width + ".png",
        });
      const extra = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (extra > 0) errors.push(name + " " + width + " overflow " + extra);
    }
  }
  expect(errors).toEqual([]);
});
test("register, dashboard, logout, login and preferences", async ({
  page: p,
}) => {
  await p.goto("/#Register");
  await p.getByPlaceholder("Full name").fill("Campus QA");
  const credentials = async () => {
    await p.getByPlaceholder("Email address").fill("qa@gmail.com");
    await p.locator("[name=password]").fill("QA-local-2026");
  };
  await credentials();
  await button(p, "Show password").click();
  await expect(p.locator("[name=password]")).toHaveAttribute("type", "text");
  await button(p, "Hide password").click();
  await expect(p.locator("[name=password]")).toHaveValue("QA-local-2026");
  await p.locator("[name=confirm]").fill("QA-local-2026");
  await button(p, "Create account").click();
  await expect(p).toHaveURL(/#Home/);
  await expect(p.getByText(/Campus QA’s campus/)).toBeVisible();
  await expect(p.locator("[name=code]")).toHaveCount(0);
  await p.locator(".avatar").click();
  await p.getByText(/Vegetarian recommendations/).click();
  await expect(p.getByText(/recommendations · On/)).toBeVisible();
  await button(p, "Sign out").click();
  await button(p, "Sign in").click();
  await credentials();
  await p
    .locator("form button[type=submit],form button.primary")
    .first()
    .click();
  await expect(p.locator(".avatar")).toHaveText("C");
  await p.reload();
  await expect(p.locator(".avatar")).toHaveText("C");
});
test("two students join and settle group cart", async ({
  page: p,
  browser,
}) => {
  await sign(p);
  await button(p, "Cart").click();
  await button(p, "Create group").click();
  await button(p, "Create cart").click();
  const code = (await p.getByText(/Invite code/).innerText()).split(" · ")[1];
  await button(p, "Add").click();
  const friend = await browser.newPage({
    baseURL: test.info().project.use.baseURL,
  });
  await friend.route("**/api/**", async (route) => {
    const response = await route.fetch({
      url: "http://127.0.0.1:8012/" + route.request().url().split("/api/")[1],
    });
    await route.fulfill({ response });
  });
  await sign(friend, "friend");
  await friend.goto("/#Group%20cart");
  await friend.getByPlaceholder("Group code").fill(code);
  await button(friend, "Join group").click();
  await button(friend, "Add").click();
  await expect(friend.getByText(/Group total/)).toContainText("₹276");
  await button(friend, "Confirm demo payment").click();
  await expect(friend.getByText(/Waiting for host/)).toBeVisible();
  await expect(p.getByText(/Group total/)).toContainText("₹276", {
    timeout: 9000,
  });
  await button(p, "Confirm demo payment").click();
  await button(p, "Finalize checkout").click();
  await expect(p.getByText(/Pickup code \d/)).toBeVisible();
  await friend.goto("/#Orders");
  await expect(friend.getByText(/Pickup code \d/)).toBeVisible({
    timeout: 9000,
  });
  await friend.close();
});
test("partner menu and admin controls", async ({ page: p }) => {
  await sign(p, "partner");
  await p.locator("[name=eta]").fill("22");
  await button(p, "Save profile").click();
  await expect(p.getByRole("status")).toHaveText("Saved");
  await p.locator("[name=name]").last().fill("QA Bowl");
  await p.locator("[name=price]").fill("88");
  await button(p, "Save dish").click();
  await expect(p.locator("option").filter({ hasText: "QA Bowl" })).toHaveCount(
    1,
  );
  await sign(p, "admin");
  await p.locator("[name=delivery]").fill("57");
  await button(p, "Save settings").click();
  await expect(p.getByRole("status")).toHaveText("Saved");
  await p.getByPlaceholder("College", { exact: true }).fill("QA College");
  await p.getByPlaceholder(/Email domain/).fill("qa.ac.in");
  await button(p, "Add campus").click();
  await p
    .getByLabel("Campus", { exact: true })
    .selectOption({ label: "QA College" });
  await p.getByPlaceholder("Pickup name").fill("Test gate");
  await p.getByPlaceholder("Instructions").fill("East");
  await button(p, "Save pickup").click();
  await expect(
    p.locator("option").filter({ hasText: "Test gate" }),
  ).toHaveCount(1);
  p.once("dialog", (d) => d.accept("RESET"));
  await button(p, "Reset demo data").click();
  await expect(p.getByText("Welcome to Swiggy Campus")).toBeVisible();
});
test("loading, failed connection, empty search and recovery", async ({
  page: p,
}) => {
  await p.route(
    "**/api/state*",
    (route) => route.fulfill({ status: 503, body: "Offline" }),
    { times: 1 },
  );
  await p.goto("/");
  await expect(p.locator(".skeleton")).toBeVisible();
  await expect(p.getByText(/Connection lost/)).toBeVisible();
  await expect(p.getByText("Live campus pools")).toBeVisible({ timeout: 9000 });
  await button(p, "Restaurants").click();
  await p.getByLabel("Search").fill("zzyyx-absent");
  await expect(p.getByText(/Nothing here/).first()).toBeVisible();
  await p.getByLabel("Search").clear();
  await p.getByLabel("Price").selectOption("99");
  await p.getByLabel("Service").selectOption("Pool");
  await expect(p.locator(".card").first()).toBeVisible();
  await p.goto("/#Create");
  await expect(p.getByText("Live campus pools")).toBeVisible();
});
test("public campus selection, pool creation, quantities and leave", async ({
  page: p,
}) => {
  await p.goto("/#Campus");
  await p.getByLabel("College", { exact: true }).selectOption("2");
  await button(p, "Select campus").click();
  await expect(p.locator(".location")).toContainText("IIT Delhi");
  await sign(p);
  await button(p, "Explore pools").click();
  await button(p, "Create pool").click();
  await p.getByLabel("Pickup point").selectOption("3");
  await button(p, "Create cart").click();
  await button(p, "Confirm demo payment").click();
  await expect(p.getByRole("status")).toContainText("below minimum");
  await button(p, "Add").click();
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹168");
  await button(p, "+").click();
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹272");
  await button(p, "−").click();
  await expect(p.getByText(/Your estimated saving/)).toContainText("₹168");
  await button(p, "Leave cart").click();
  await expect(p.getByText(/Nothing here/)).toBeVisible();
});
test("solo checkout and cancellation via restaurant menu", async ({
  page: p,
}) => {
  await sign(p);
  await button(p, "Restaurants").click();
  await p
    .locator("button.card")
    .filter({ hasText: "Biryani Junction" })
    .first()
    .click();
  await button(p, "View Chicken Dum Biryani").click();
  await button(p, "Start solo cart").click();
  await button(p, "Create cart").click();
  await button(p, "Confirm demo payment").click();
  await button(p, "Cancel order").click();
  await expect(p.getByText(/Cancelled · refunded/)).toBeVisible();
  await p.goto("/#Home");
  await expect(p.getByText(/0 active orders/)).toBeVisible();
});
test("filter combinations, charts, pass choice and assistant follow-up", async ({
  page: p,
}) => {
  await sign(p);
  await button(p, "Deals").click();
  for (const [field, value] of Object.entries({
    Price: "149",
    Diet: "Veg",
    Cuisine: "Hyderabadi",
    Rating: "4.5",
    Minutes: "15",
    Service: "Pool",
    Category: "Offers",
  })) {
    await p.getByLabel(field, { exact: true }).selectOption(value);
  }
  await expect(p.getByText("Paneer Biryani", { exact: true })).toBeVisible();
  await button(p, "More").click();
  await button(p, "Budget").click();
  await button(p, "Last 30 days").click();
  await expect(p.locator(".recharts-wrapper").first()).toBeVisible();
  await button(p, "Last 7 days").click();
  await button(p, "More").click();
  await button(p, "Meal passes").click();
  await p.getByLabel("Participating restaurant").selectOption("2");
  await p.getByRole("button", { name: /10 meals/ }).click();
  await p.getByRole("button", { name: /Demo purchase/ }).click();
  await expect(p.getByText(/Bun Theory · 10\/10/)).toBeVisible();
  await button(p, "More").click();
  await button(p, "Campus AI").click();
  await button(p, "High protein under ₹150").click();
  await expect(p.getByText(/Your account has ₹0/)).toBeVisible();
  await expect(p.locator("article").first()).toBeVisible();
  await p.getByPlaceholder("Ask Campus AI").fill("under ₹1");
  await button(p, "Ask").click();
  await expect(p.getByText(/No matching meal/)).toBeVisible();
  await button(p, "New conversation").click();
  await p.getByPlaceholder("Ask Campus AI").fill("veg under 100");
  await button(p, "Ask").click();
  await expect(p.locator(".answer")).toHaveCount(1);
  await p.getByPlaceholder("Ask Campus AI").fill("near my hostel");
  await button(p, "Ask").click();
  await expect(p.locator(".answer")).toHaveCount(2);
});
test("operational filters and sample activity", async ({ page: p }) => {
  await sign(p, "admin");
  const orders = p
    .getByText("Total orders", { exact: true })
    .locator("..")
    .locator("h3");
  await expect(orders).toHaveText("0");
  await button(p, "Include sample orders").click();
  await expect(orders).toHaveText("4");
  await p.getByLabel("Restaurant", { exact: true }).selectOption("1");
  await expect(orders).toHaveText("1");
  await p.getByLabel("Campus", { exact: true }).selectOption("2");
  await expect(orders).toHaveText("0");
  await p.getByLabel("Campus", { exact: true }).selectOption("1");
  await p.getByLabel("To", { exact: true }).fill("2000-01-01");
  await expect(orders).toHaveText("0");
  await p.getByLabel("To", { exact: true }).clear();
  await expect(orders).toHaveText("1");
  await button(p, "Hide sample orders").click();
  await expect(orders).toHaveText("0");
});
test("voice final result submits once, follows up and confirms a cart", async ({
  page: p,
}) => {
  let requests = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/recommend")) requests++;
  });
  await p.addInitScript(() => {
    Object.assign(window, {
      SpeechRecognition: class {
        onresult?: (e: unknown) => void;
        start() {
          const e = { results: [[{ transcript: "Show me pizza" }]] };
          this.onresult?.(e);
          this.onresult?.(e);
        }
        abort() {}
      },
    });
  });
  await sign(p);
  await p.goto("/#Campus%20AI");
  await button(p, "Voice").click();
  await expect(p.locator(".answer")).toHaveCount(1);
  expect(requests).toBe(1);
  await expect(p.getByPlaceholder("Ask Campus AI")).toHaveValue(
    "Show me pizza",
  );
  for (const [i, q] of [
    "Under ₹150",
    "Only vegetarian",
    "Add the second item to my cart",
  ].entries()) {
    await p.getByPlaceholder("Ask Campus AI").fill(q);
    await button(p, "Ask").click();
    await expect(p.locator(".answer")).toHaveCount(Math.min(3, i + 2));
  }
  await expect(p.locator("article").first()).toContainText("Veg");
  const name = await p.locator("article h3").nth(1).innerText();
  await button(p, "Confirm add to cart").click();
  await expect(p).toHaveURL(/#Room/);
  await expect(p.locator("body")).toContainText(name);
});
test("campus directory filters and requests", async ({ page: p }) => {
  await p.goto("/#Campus");
  await p.getByLabel("Filter by state").selectOption("Uttar Pradesh");
  await p.getByLabel("Filter by city").selectOption("Noida");
  await p.getByLabel("Search colleges").fill("Amity");
  await expect(p.locator("select[name=id] option")).toHaveCount(1);
  await button(p, "Select campus").click();
  await expect(p.locator(".location")).toContainText("Amity");
  await p.goto("/#Campus");
  await p.locator("summary").click();
  await p.getByPlaceholder("Institution name").fill("Test campus");
  await p.getByPlaceholder("City", { exact: true }).fill("Noida");
  await p.getByPlaceholder("State", { exact: true }).fill("Uttar Pradesh");
  await button(p, "Send request").click();
  await expect(p.getByText("College request submitted")).toBeVisible();
});
test("AI refreshes partner prices and recovers from denied speech permission", async ({
  page: p,
  request,
}) => {
  await p.addInitScript(() => {
    Object.assign(window, {
      SpeechRecognition: class {
        onerror?: (e: unknown) => void;
        start() {
          this.onerror?.({ error: "not-allowed" });
        }
        abort() {}
      },
    });
  });
  await sign(p);
  await p.goto("/#Campus%20AI");
  await button(p, "Voice").click();
  await expect(p.getByText(/Microphone permission denied/)).toBeVisible();
  await p.getByPlaceholder("Ask Campus AI").fill("Chicken Dum Biryani");
  await button(p, "Ask").click();
  await expect(p.locator("article").first()).toContainText("Item ₹99");
  const base = "http://127.0.0.1:8012";
  expect(
    (
      await request.post(base + "/auth/login", { data: credentials("partner") })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post(base + "/partner/menu", {
        data: {
          id: 1,
          item: 1,
          name: "Chicken Dum Biryani",
          value: 83,
          flags: [1, 0, 1],
        },
      })
    ).ok(),
  ).toBeTruthy();
  await expect(p.locator("article").first()).toContainText("Item ₹83", {
    timeout: 11000,
  });
  await button(p, "View restaurant").click();
  await expect(p).toHaveURL(/#Menu\/1/);
});
test("Hindi speech and typing return identical ₹100 results", async ({
  page: p,
}) => {
  await p.addInitScript(
    () =>
      Object.assign(window, {
        SpeechRecognition: class {
          lang = "";
          onresult?: (e: unknown) => void;
          start() {
            if (this.lang !== "hi-IN") throw Error("language");
            const callback = this.onresult;
            for (let i = 0; i < 2; i++)
              callback?.({
                results: [[{ transcript: "मुझे 100 रुपये के अंदर खाना चाहिए" }]],
              });
          }
          abort() {}
        },
      }) && undefined,
  );
  await sign(p);
  await p.goto("/#Campus%20AI");
  const phrase = "मुझे 100 रुपये के अंदर खाना चाहिए";
  await p.getByLabel("Voice language").selectOption("hi-IN");
  const requests: string[] = [];
  p.on("request", (r) => {
    if (r.url().endsWith("/recommend")) requests.push(r.postData()!);
  });
  await button(p, "Voice").click();
  await expect(p.locator(".answer")).toContainText("₹100 तक");
  const dishes = await p.locator("article h3").allTextContents();
  expect(dishes.length).toBeGreaterThan(0);
  await button(p, "New conversation").click();
  await p.getByPlaceholder("Ask Campus AI").fill(phrase);
  await button(p, "Ask").click();
  await expect(p.locator(".answer")).toContainText("₹100 तक");
  expect(await p.locator("article h3").allTextContents()).toEqual(dishes);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toBe(requests[1]);
  await button(p, "कार्ट में डालें").click();
  await expect(p.getByText(/Your estimated saving/)).toBeVisible();
  await expect(p.locator("main")).toContainText(dishes[0]);
});
test("change password, revoke session and remember login", async ({
  page: p,
}) => {
  await sign(p);
  await p.locator(".avatar").click();
  await button(p, "Change password").click();
  await p.locator("[name=password]").fill(credentials("student").password);
  const pw = "Changed-qa-2026";
  await p.locator("[name=new_password]").fill(pw);
  await p.locator("[name=confirm]").fill(pw);
  await button(p, "Show new password").click();
  await expect(p.locator("[name=new_password]")).toHaveValue(pw);
  await button(p, "Save new password").click();
  await expect(p.locator("[name=new_password]")).toHaveCount(0);
  await p.getByPlaceholder("Email address").fill("student@example.org");
  await p.locator("[name=password]").fill(pw);
  await p.locator("[name=remember]").check();
  await p.locator("form button.primary").first().click();
  await expect(p.locator(".avatar")).toBeVisible();
  expect(
    (await p.context().cookies()).find((c) => c.name === "campus")?.expires,
  ).toBeGreaterThan(Date.now() / 1000 + 86400);
});
test("cheapest solo selection waits for approval", async ({ page: p }) => {
  await sign(p);
  await p.goto("/#Campus%20AI");
  for (const [index, q] of [
    "Pizza under ₹150",
    "Only vegetarian",
    "Add the cheapest item to my cart",
  ].entries()) {
    await p.getByPlaceholder("Ask Campus AI").fill(q);
    await button(p, "Ask").click();
    await expect(p.locator(".answer")).toHaveCount(Math.min(2, index + 1));
    await expect(p.locator("article").first()).toBeVisible();
  }
  const costs = (await p.locator("article").allInnerTexts()).map((t) =>
    Number(t.match(/Total\s*₹(\d+)/)?.[1]),
  );
  await expect(
    p.getByText(new RegExp("Solo ₹" + Math.min(...costs) + "$")),
  ).toBeVisible();
  await expect(p).toHaveURL(/Campus%20AI/);
  await button(p, "Confirm add to cart").click();
  await expect(p).toHaveURL(/#Room/);
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});
test("three registered students share a pool and collect", async ({
  page: p,
  browser,
}) => {
  test.setTimeout(105000);
  const pages = [p];
  try {
    for (const name of ["Asha", "Bina", "Chitra"]) {
      const q =
        name === "Asha"
          ? p
          : await browser.newPage({ baseURL: test.info().project.use.baseURL });
      if (q !== p) {
        pages.push(q);
        await q.route("**/api/**", async (r) =>
          r.fulfill({
            response: await r.fetch({
              url:
                "http://127.0.0.1:8012/" + r.request().url().split("/api/")[1],
            }),
          }),
        );
      }
      await q.goto("/#Register");
      await q.getByPlaceholder("Full name").fill(name);
      await q.getByPlaceholder("Email address").fill(name + "@gmail.com");
      for (const k of ["password", "confirm"])
        await q.locator("[name=" + k + "]").fill("Pool-2026-" + name);
      await button(q, "Create account").click();
      await expect(q.locator(".avatar")).toHaveText(name[0]);
    }
    await p.goto("/#Campus%20Pool");
    await button(p, "Create pool").click();
    for (const [k, v] of Object.entries({
      shop: "1",
      point: "3",
      capacity: "3",
    }))
      await p
        .locator("select[name=" + k + "]")
        .selectOption(v, { timeout: 5000 });
    await p.locator("[name=minutes]").fill("7");
    await button(p, "Create cart").click();
    const code = (await p.getByText(/Invite code/).innerText()).split(" · ")[1];
    expect(code).toMatch(/^[A-F0-9]{16}$/);
    await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await p.bringToFront();
    await button(p, "Copy link").click();
    await expect(p.getByText("Invitation link copied")).toBeVisible();
    const link = await p.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain("#Invite/Pool/" + code);
    for (const [i, q] of pages.entries()) {
      if (i) {
        await q.goto(i === 1 ? "/#Campus%20Pool" : link);
        const input = q.getByPlaceholder("Pool code");
        if (i === 1) await input.fill(code.toLowerCase());
        else await expect(input).toHaveValue(code);
        await button(q, "Join by code").click();
      }
      await button(q, "Add").click({ timeout: 6000 });
      await expect(p.getByText(/Your estimated saving/)).toContainText(
        ["₹168", "₹138", "₹128"][i],
        { timeout: 11000 },
      );
    }
    for (const q of pages) {
      await q.reload();
      await expect(q.getByText(/3\/3 joined/)).toContainText("₹384");
      await expect(q.getByText(/Your estimated saving/)).toContainText("₹40");
      await button(q, "Confirm demo payment").click();
      await expect(q.getByText("Confirm demo payment")).toHaveCount(0);
    }
    const orders = await Promise.all(
      pages.map(async (q) => {
        await q.goto("/#Orders");
        await expect(q.getByText(/Pickup code \d/)).toBeVisible({
          timeout: 11000,
        });
        return q.evaluate(
          async () => (await (await fetch("/api/state")).json()).orders[0],
        );
      }),
    );
    expect(new Set(orders.map((o) => o.order)).size).toBe(1);
    expect(new Set(orders.map((o) => o.pin)).size).toBe(3);
    expect(new Set(orders.map((o) => o.id)).size).toBe(3);
    await Promise.all(
      pages.map(async (q, i) => {
        await q
          .getByPlaceholder("Enter pickup code")
          .fill(orders[i].pin, { timeout: 42000 });
        await button(q, "Collect order").click();
        await expect(q.getByText(/Pickup code \d/)).toHaveCount(0);
      }),
    );
  } finally {
    for (const q of pages.slice(1)) {
      await q.unrouteAll({ behavior: "wait" });
      await q.close();
    }
  }
});
