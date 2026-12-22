import { expect, request, test } from "@playwright/test";
import { api, login } from "./util";

const BASE = "http://localhost:3100";

test("AC-13: an answer given offline syncs exactly once", async ({ page, context }, info) => {
  test.skip(info.project.name !== "chromium", "offline flow on desktop");
  const hooks = await request.newContext({ baseURL: BASE });
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["DEC.add"] } });
  const hook = await api(page, `/api/test/item?itemId=${s.item.itemId}`);
  const count = async () => (await (await hooks.get(`/api/test/attempts?sessionId=${s.sessionId}`)).json()).count as number;
  const base = await count();
  await page.goto(`/session/${s.sessionId}`);
  const input = page.getByLabel("Tu respuesta");
  await input.fill(hook.answer.text);
  await context.setOffline(true);
  await input.press("Enter");
  await expect(page.getByText("Pendiente de sincronizar")).toBeVisible();
  await expect(page.getByText("¡Correcto!")).toHaveCount(0);
  expect(await count()).toBe(base);
  await context.setOffline(false);
  await expect(page.getByText("¡Correcto!")).toBeVisible();
  await expect.poll(count).toBe(base + 1);
  await page.waitForTimeout(1500);
  expect(await count()).toBe(base + 1);
  await hooks.dispose();
});

test("manifest, icons, and a service worker that never caches the API", async ({ page, context }, info) => {
  test.skip(info.project.name !== "chromium", "service worker checks on chromium");
  const m = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  expect(m).toMatchObject({ name: "MathQuest", display: "standalone", theme_color: "#3730a3" });
  expect(m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)).toEqual(expect.arrayContaining(["192x192:maskable", "512x512:maskable", "512x512:any"]));
  for (const i of m.icons) expect((await page.request.get(BASE + i.src)).headers()["content-type"]).toBe("image/png");

  await login(page, "student");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.evaluate(async () => { await fetch("/api/v1/progress"); await fetch("/api/v1/auth/me"); });
  await page.goto("/progress");
  const cached = await page.evaluate(async () => {
    const out: string[] = [];
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  expect(cached).toContain("/offline.html");
  expect(cached.filter((p) => p.startsWith("/api/"))).toEqual([]);
  expect(cached.filter((p) => ["/today", "/progress", "/"].includes(p))).toEqual([]);

  await context.setOffline(true);
  await page.goto("/train").catch(() => {});
  await expect(page.getByRole("heading", { name: "Estás sin conexión" })).toBeVisible();
  await context.setOffline(false);
});

test("exam answers typed offline survive closing the tab and sync on return", async ({ page, context }, info) => {
  test.skip(info.project.name !== "chromium", "offline flow on desktop");
  await login(page, "student");
  const e = await api(page, "/api/v1/sessions", { mode: "exam", scope: { blueprintId: "unit_FRA" } });
  const idx = e.items.findIndex((it: { exercise: { interaction: string } }) => ["number", "fraction"].includes(it.exercise.interaction));
  expect(idx).toBeGreaterThanOrEqual(0);
  const itemId = e.items[idx].itemId;
  await page.goto(`/exams/${e.sessionId}`);
  await page.getByRole("button", { name: new RegExp(`^Pregunta ${idx + 1}(,|$)`) }).click();
  await context.setOffline(true);
  await page.getByLabel("Tu respuesta").fill("7/9");
  await expect(page.getByText("Sin conexión: respuestas guardadas aquí")).toBeVisible();
  await page.close();
  await context.setOffline(false);

  const p2 = await context.newPage();
  await p2.goto(`/exams/${e.sessionId}`);
  await p2.getByRole("button", { name: new RegExp(`^Pregunta ${idx + 1}(,|$)`) }).click();
  await expect(p2.getByLabel("Tu respuesta")).toHaveValue("7/9");
  await expect(p2.getByText("Todas las respuestas guardadas")).toBeVisible();
  const v = await api(p2, `/api/v1/sessions/${e.sessionId}`);
  expect(v.items.find((it: { itemId: string }) => it.itemId === itemId).drafts.main.input).toEqual({ text: "7/9" });
  await send(p2, e.sessionId);
});

async function send(p: import("@playwright/test").Page, id: string) {
  const base = p.url().match(/^https?:\/\/[^/]+/)![0];
  await p.request.post(`${base}/api/v1/sessions/${id}/finish`, { data: {}, headers: { origin: base } });
}
