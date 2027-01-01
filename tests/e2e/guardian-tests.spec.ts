import { expect, test, type Page } from "@playwright/test";
import { api, login, noSeriousA11y } from "./util";

async function submitExam(page: Page) {
  await page.getByRole("button", { name: "Entregar examen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entregar examen" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
}

test("guardian writes a question, builds and previews a paper, assigns it timed; the student takes it", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "chromium", "guardian console on desktop");
  test.setTimeout(150_000);
  const paperName = `E2E paper ${Date.now() % 100000}`;
  await login(page, "guardian");

  // Own question, checked with the real grader before saving.
  await page.getByRole("navigation", { name: "Consola del tutor" }).getByRole("link", { name: "Exámenes", exact: true }).click();
  await noSeriousA11y(page);
  await page.getByRole("link", { name: "Tus preguntas" }).click();
  await page.getByLabel("Enunciado de la pregunta").fill("Se corta una pizza en 4 trozos iguales. Te comes 3. ¿Qué parte te has comido, en decimal?");
  await page.getByLabel("Respuesta correcta (por ejemplo 2,5 o 3/4)").fill("0,75");
  await page.getByLabel("Prueba la respuesta: escribe lo que podría escribir un estudiante").fill("3/4");
  await page.getByRole("button", { name: "Comprobar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aceptada." })).toBeVisible();
  await page.getByLabel("Solución paso a paso (opcional, un paso por línea)").fill("3 out of 4 is 3/4\n3 ÷ 4 = 0,75");
  await page.getByRole("button", { name: "Añadir pregunta" }).click();
  await expect(page.getByText("Pregunta añadida", { exact: false })).toBeVisible();
  await expect(page.locator(".skill-row", { hasText: "Se corta una pizza" })).toBeVisible();
  await noSeriousA11y(page);

  // Paper: a bank block plus the own question.
  await page.goto("/guardian/papers/new");
  await page.getByLabel("Nombre", { exact: true }).fill(paperName);
  await page.getByLabel("Tiempo disponible (minutos, 5–90)").fill("15");
  await page.getByLabel("Habilidad", { exact: true }).selectOption({ label: "Tablas del 2 al 12" });
  await page.getByRole("button", { name: "Añadir bloque" }).click();
  await page.getByRole("button", { name: "Añadir pregunta" }).click();
  await expect(page.getByText("3 preguntas", { exact: false })).toBeVisible();
  await noSeriousA11y(page);
  await page.getByRole("button", { name: "Guardar examen" }).click();

  // Preview shows answers and the worked solution.
  await expect(page.getByRole("heading", { name: paperName, level: 1 })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText("3 ÷ 4 = 0,75")).toBeVisible();
  await expect(page.getByRole("article").last().getByRole("definition")).toHaveText("0,75");
  await noSeriousA11y(page);

  // Assign it, timed.
  await page.getByRole("link", { name: "Asignar", exact: true }).click();
  await expect(page.getByLabel("Examen", { exact: true })).toHaveValue(/^custom:/);
  await page.getByRole("button", { name: "Asignar", exact: true }).click();
  await expect(page.getByText("Asignada.", { exact: false })).toBeVisible();
  await expect(page.locator(".skill-row", { hasText: paperName })).toContainText("con tiempo");

  // The student starts it from Today; the timer is on whatever they choose.
  const kid = await browser.newContext();
  const k = await kid.newPage();
  await login(k, "student");
  // While assigned, the paper is not offered for free practice (its fixed questions would leak through the review).
  await k.goto("/challenges");
  await expect(k.getByText(paperName)).toHaveCount(0);
  await k.goto("/today");
  const row = k.locator(".spread", { hasText: paperName });
  await expect(row).toContainText("15 min");
  await row.getByRole("button", { name: "Empezar simulacro" }).click();
  await k.waitForURL("**/exams/**");
  const id = k.url().split("/exams/")[1]!;
  const v = await api(k, `/api/v1/sessions/${id}`);
  expect(v.deadlineAt).not.toBeNull();
  expect(v.items).toHaveLength(3);
  const base = k.url().match(/^https?:\/\/[^/]+/)![0];
  for (const it of v.items) {
    const hook = await api(k, `/api/test/item?itemId=${it.itemId}`);
    const r = await k.request.put(`${base}/api/v1/sessions/${id}/answers`, { data: { itemId: it.itemId, partId: "main", input: hook.answer, revision: 1 }, headers: { origin: base } });
    expect(r.status()).toBe(200);
  }
  await k.reload();
  await expect(k.getByRole("heading", { name: paperName })).toBeVisible();
  await submitExam(k);
  await expect(k.getByText(/^A 8( · [BCD] 8)*$/)).toBeVisible();
  await expect(k.getByText("8 · Excelente").first()).toBeVisible();
  await k.goto("/today");
  await expect(k.locator(".spread", { hasText: paperName })).toHaveCount(0);
  await kid.close();

  await page.reload();
  await expect(page.locator(".skill-row", { hasText: paperName }).first()).toContainText("hecha");
});

test("guardian practises a built-in paper privately; the family views never show it", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "guardian console on desktop");
  test.setTimeout(120_000);
  await login(page, "guardian");
  await page.getByRole("button", { name: "Practicar", exact: true }).click();
  await page.waitForURL("**/today");
  await expect(page.getByRole("note")).toContainText("Práctica del tutor");
  await noSeriousA11y(page);

  await page.goto("/guardian/papers");
  await page.locator(".skill-row", { hasText: "Control de números decimales" }).getByRole("button", { name: "Hacerlo tú" }).click();
  await page.waitForURL("**/exams/**");
  await submitExam(page);

  await page.goto("/challenges");
  await expect(page.getByRole("link", { name: /Control de números decimales #\d/ }).first()).toBeVisible();

  await page.goto("/guardian");
  await expect(page.getByText("Práctica del tutor")).toHaveCount(0);
  await page.goto("/guardian/assignments");
  await expect(page.getByRole("option", { name: "Práctica del tutor" })).toHaveCount(0);
});

test("an open exam stays reachable from Today even after newer sessions", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "desktop");
  await login(page, "student");
  const e = await api(page, "/api/v1/sessions", { mode: "exam", scope: { blueprintId: "unit_FRA" }, timed: false });
  await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["NAT.tables"] } });
  await page.goto("/today");
  const card = page.locator("section", { hasText: "Simulacro en curso" });
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: "Reanudar simulacro" }).click();
  await page.waitForURL(`**/exams/${e.sessionId}`);
  await page.getByRole("button", { name: "Entregar examen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Entregar examen" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
});
