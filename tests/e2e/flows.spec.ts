import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { api, login, noSeriousA11y } from "./util";

const send = async (page: Page, path: string, method: "PUT" | "POST", data: unknown) => {
  const base = page.url().match(/^https?:\/\/[^/]+/)![0];
  const r = await page.request.fetch(base + path, { method, data, headers: { origin: base } });
  return r.json();
};

/** Answer every remaining item of a practice-like session correctly through the API. */
async function answerAll(page: Page, sessionId: string, max = 40) {
  let v = await api(page, `/api/v1/sessions/${sessionId}`);
  let item = v.item;
  for (let i = 0; item && i < max; i++) {
    const hook = await api(page, `/api/test/item?itemId=${item.itemId}`);
    const r = await send(page, `/api/v1/sessions/${sessionId}/attempts`, "POST", { itemId: item.itemId, idempotencyKey: randomUUID(), answer: hook.answer, activeMs: 3000 });
    item = r.nextItem;
  }
}

test.describe.configure({ mode: "serial" });

test("diagnostic → mission → summary → progress shows calibrating skills", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "one full journey is enough");
  test.setTimeout(120_000);
  await login(page, "student");
  await expect(page.getByRole("heading", { name: "Empieza con un diagnóstico rápido" })).toBeVisible();
  await page.getByRole("button", { name: "Empezar diagnóstico" }).click();
  await page.waitForURL("**/session/**");
  const diagId = page.url().split("/session/")[1]!;
  await answerAll(page, diagId);
  await page.reload();
  await page.getByRole("button", { name: "Ver mi resumen" }).click();
  await expect(page.getByRole("heading", { name: "Diagnóstico guardado" })).toBeVisible();

  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Empieza con un diagnóstico rápido" })).toHaveCount(0);
  await page.getByRole("button", { name: "Empezar misión" }).click();
  await page.waitForURL("**/session/**");
  const missionId = page.url().split("/session/")[1]!;
  await answerAll(page, missionId);
  await page.reload();
  await page.getByRole("button", { name: "Ver mi resumen" }).click();
  await expect(page.getByRole("heading", { name: "¡Misión completada!" })).toBeVisible();
  await expect(page.getByText("✓ hoy")).toBeVisible();

  await page.goto("/progress");
  await expect(page.getByRole("heading", { name: "Progreso", level: 1 })).toBeVisible();
  await expect(page.getByText("calibrando").first()).toBeVisible();
  await noSeriousA11y(page);
  await page.goto(`/review/${missionId}`);
  await expect(page.getByRole("heading", { name: "Repaso", level: 1 })).toBeVisible();
});

test("sprint 60 s with a fake clock shows the score", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "clock flow on desktop");
  test.setTimeout(120_000);
  await login(page, "student");
  // Unlock: two accurate practice sessions on times tables with 10+ answers in total.
  for (let k = 0; k < 2; k++) {
    const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["NAT.tables"] } });
    let item = s.item;
    for (let i = 0; i < 6 && item; i++) {
      const hook = await api(page, `/api/test/item?itemId=${item.itemId}`);
      item = (await send(page, `/api/v1/sessions/${s.sessionId}/attempts`, "POST", { itemId: item.itemId, idempotencyKey: randomUUID(), answer: hook.answer, activeMs: 3000 })).nextItem;
    }
    await send(page, `/api/v1/sessions/${s.sessionId}/finish`, "POST", {});
  }
  await page.clock.install();
  await page.goto("/challenges");
  const card = page.locator(".card", { hasText: "Tablas del 2 al 12" });
  await card.getByRole("button", { name: "60 s" }).click();
  await page.waitForURL("**/session/**");
  const id = page.url().split("/session/")[1]!;
  for (let i = 0; i < 3; i++) {
    const v = await api(page, `/api/v1/sessions/${id}`);
    const hook = await api(page, `/api/test/item?itemId=${v.item.itemId}`);
    const input = page.getByLabel("Tu respuesta");
    await input.fill(hook.answer.text);
    await input.press("Enter");
    await expect.poll(async () => (await api(page, `/api/test/attempts?sessionId=${id}`)).count).toBe(i + 1);
  }
  await page.clock.fastForward(61_000);
  await expect(page.getByRole("heading", { name: "¡Sprint terminado!" })).toBeVisible();
  await expect(page.getByTestId("sprint-score")).toHaveText("3");
});

test("exam drafts survive a reload and the result shows criteria A–D", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "exam flow on desktop");
  test.setTimeout(120_000);
  await login(page, "student");
  await page.goto("/challenges");
  await noSeriousA11y(page);
  await page.locator(".spread", { hasText: "Control de números decimales" }).getByRole("button", { name: "Empezar", exact: true }).click();
  await page.waitForURL("**/exams/**");
  const id = page.url().split("/exams/")[1]!;
  const v = await api(page, `/api/v1/sessions/${id}`);
  const idx = v.items.findIndex((it: { exercise: { interaction: string } }) => it.exercise.interaction === "number");
  expect(idx).toBeGreaterThanOrEqual(0);
  const hook = await api(page, `/api/test/item?itemId=${v.items[idx].itemId}`);
  await page.getByRole("button", { name: new RegExp(`^Pregunta ${idx + 1}(,|$)`) }).click();
  // Exams have no on-screen keypad: even a number box must open the full keyboard (negatives, "/", ",").
  await expect(page.getByLabel("Tu respuesta")).toHaveAttribute("inputmode", "text");
  await page.getByLabel("Tu respuesta").fill(hook.answer.text);
  await expect(page.getByText("Todas las respuestas guardadas")).toBeVisible();
  await page.getByRole("button", { name: "Marcar para revisar" }).click();
  await noSeriousA11y(page);

  await page.reload();
  await page.getByRole("button", { name: new RegExp(`^Pregunta ${idx + 1},`) }).click();
  await expect(page.getByLabel("Tu respuesta")).toHaveValue(hook.answer.text);
  await expect(page.getByRole("button", { name: "Quitar marca" })).toBeVisible();

  await page.getByRole("button", { name: "Entregar examen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entregar examen" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  for (const k of ["A", "B", "C", "D"]) await expect(page.getByRole("rowheader", { name: new RegExp(`^${k} · `) })).toBeVisible();
  await page.getByRole("link", { name: "Ver todas las respuestas" }).click();
  await expect(page.getByRole("heading", { name: "Repaso", level: 1 })).toBeVisible();
  // the review shows what was typed and the real grade, not "—" and "Todavía no"
  const q = page.locator("article", { has: page.getByRole("heading", { name: `Pregunta ${idx + 1}`, exact: true }) });
  await expect(q).toContainText(hook.answer.text);
  await expect(q.locator(".pill")).toContainText("Bien");
  await expect(page.getByText(/Simulacro: .* de 10 puntos/)).toBeVisible();
});

test("an exam is not handed in while an answer is unsaved", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "exam flow on desktop");
  test.setTimeout(120_000);
  await login(page, "student");
  await page.goto("/challenges");
  await page.locator(".spread", { hasText: "Control de números decimales" }).getByRole("button", { name: "Empezar", exact: true }).click();
  await page.waitForURL("**/exams/**");
  const id = page.url().split("/exams/")[1]!;
  const v = await api(page, `/api/v1/sessions/${id}`);
  const idx = v.items.findIndex((it: { exercise: { interaction: string } }) => it.exercise.interaction === "number");
  const hook = await api(page, `/api/test/item?itemId=${v.items[idx].itemId}`);
  await page.route("**/answers", (r) => (r.request().method() === "PUT" ? r.abort() : r.continue()));
  await page.getByRole("button", { name: new RegExp(`^Pregunta ${idx + 1}(,|$)`) }).click();
  await page.getByLabel("Tu respuesta").fill(hook.answer.text);
  await page.getByRole("button", { name: "Entregar examen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entregar examen" }).click();
  await expect(page.getByText("todavía no se ha entregado")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resultado" })).toHaveCount(0);

  await page.unroute("**/answers");
  await page.getByRole("dialog").getByRole("button", { name: "Entregar examen" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  const rv = await api(page, `/api/v1/sessions/${id}/review`);
  expect(rv.items[idx]).toMatchObject({ input: { text: hook.answer.text }, correct: true });
});
