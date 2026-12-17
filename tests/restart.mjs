// Start isolated processes against one temporary database. Run after npm run build.
import { chromium, expect } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

const dir = await mkdtemp(join(tmpdir(), "campus-restart-"));
const env = {
  ...process.env,
  DATABASE_URL: "sqlite:///" + join(dir, "qa.db"),
  DEMO: "1",
  SECURE: "0",
  OPENAI_API_KEY: "",
};
const front = "http://127.0.0.1:3017",
  back = "http://127.0.0.1:8017";
let api, web, browser;
async function start(kind) {
  const isApi = kind === "api";
  const child = isApi
    ? spawn(
        ".venv/bin/python",
        [
          "-c",
          "import api,uvicorn;api.migrate();uvicorn.run(api.app,host='127.0.0.1',port=8017)",
        ],
        { env },
      )
    : spawn(
        process.execPath,
        [
          "node_modules/next/dist/bin/next",
          "start",
          "--hostname",
          "127.0.0.1",
          "--port",
          "3017",
        ],
        { env },
      );
  child.stdout.resume();
  child.stderr.resume();
  for (let i = 0; i < 150; i++) {
    await pause(100);
    if (child.exitCode !== null) throw Error("Could not start " + kind);
    if (
      await fetch(isApi ? back + "/docs" : front)
        .then((r) => r.ok)
        .catch(() => false)
    )
      return child;
  }
  child.kill();
  throw Error("Startup timeout");
}
async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  await exited;
}
try {
  api = await start("api");
  web = await start("web");
  browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.route("**/api/**", async (route) => {
    const response = await route.fetch({
      url: back + "/" + route.request().url().split("/api/")[1],
    });
    await route.fulfill({ response });
  });
  const email = "restart.student@gmail.com",
    password = "Case!" + randomBytes(16).toString("hex");
  async function form(register = false, wrong = false) {
    await p.goto(front + (register ? "/#Register" : "/#Login"));
    await p.getByPlaceholder("Email address").fill(email);
    await p
      .locator("[name=password]")
      .fill(wrong ? password.toLowerCase() : password);
    if (register) {
      await p.getByPlaceholder("Full name").fill("Restart Student");
      await p.locator("[name=confirm]").fill(password);
    }
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const result = p.waitForResponse((r) =>
      r.url().endsWith(register ? "/auth/register" : "/auth/login"),
    );
    await p.locator("form button.primary").first().click();
    return (await result).status();
  }
  async function home() {
    await expect(
      p.getByText("Restart Student’s campus", { exact: true }),
    ).toBeVisible();
    await p.reload();
    await expect(p.locator(".avatar")).toHaveText("R");
    await p.locator(".avatar").click();
    await p.getByRole("button", { name: "Sign out" }).click();
    await expect(p.locator(".avatar")).toHaveCount(0);
  }
  const startTime = Date.now();
  expect(await form(true)).toBe(200);
  await home();
  console.log(
    "Mobile signup, dashboard, refresh and logout passed in",
    Date.now() - startTime,
    "ms",
  );
  expect(await form(true)).toBe(409);
  expect(await form(false, true)).toBe(401);
  expect(await form()).toBe(200);
  await home();
  for (const kind of ["api", "web"]) {
    if (kind === "api") {
      await stop(api);
      api = await start(kind);
    } else {
      await stop(web);
      if (process.env.QA_REBUILD === "1") {
        execFileSync("npm", ["run", "build"], { env, stdio: "inherit" });
      }
      web = await start(kind);
    }
    await p.goto("about:blank");
    expect(await form()).toBe(200);
    await home();
    console.log("Browser login passed after", kind, "restart");
  }
  expect(await form()).toBe(200);
  const call = async (path, data) => {
    const response = await p.evaluate(
      async ({ path, data }) => {
        const r = await fetch(
          "/api/" + path,
          data
            ? {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
              }
            : {},
        );
        return { status: r.status, body: await r.json() };
      },
      { path, data },
    );
    expect(response.status).toBe(200);
    return response.body;
  };
  const pool = await call("student/create", {
    kind: "Pool",
    id: 1,
    point: 1,
    item: 1,
    capacity: 3,
  });
  const solo = await call("student/create", {
    kind: "Solo",
    id: 1,
    point: 1,
    item: 1,
  });
  await call("student/confirm", { id: solo.id });
  const before = await call("state");
  expect(before.orders.length).toBe(1);
  await stop(api);
  await stop(web);
  api = await start("api");
  web = await start("web");
  await p.reload();
  const after = await call("state");
  expect(after.orders[0].pin).toBe(before.orders[0].pin);
  expect(after.orders[0].id).toBe(before.orders[0].id);
  const retained = after.pools.find((x) => x.id === pool.id);
  expect(retained.code).toBe(pool.code);
  expect(retained.members[0].food).toBe(99);
  console.log(
    "Pool membership, cart, order and pickup code survived both restarts",
  );
} finally {
  await browser?.close();
  await stop(web);
  await stop(api);
  await rm(dir, { recursive: true, force: true });
}
