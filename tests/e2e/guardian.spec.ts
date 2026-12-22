import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { api, login, noSeriousA11y, state } from "./util";

test("guardian creates a student, sees answers, exports, deletes with re-auth", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "chromium", "guardian console on desktop");
  test.setTimeout(120_000);
  const email = `nova.${Date.now()}@e2e.test`;
  await login(page, "guardian");
  await page.getByLabel("Nombre que se muestra en la app").fill("Nova");
  await page.getByLabel("Correo de acceso (se usa como usuario; nunca se le escribe)").fill(email);
  await page.getByRole("button", { name: "Crear y obtener enlace" }).click();
  const link = await page.getByLabel("Enlace de acceso").inputValue();
  expect(link).toMatch(/\/setup#[A-Za-z0-9_-]{20,}$/);
  await expect(page.getByText("De un solo uso, válido durante 72 horas", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nova" })).toBeVisible();
  await noSeriousA11y(page);

  // The student opens the link on their own device.
  const kid = await browser.newContext();
  const k = await kid.newPage();
  await k.goto(link.replace(/^https?:\/\/[^/]+/, info.project.use.baseURL ?? "http://localhost:3100"));
  await k.getByLabel("Contraseña nueva (mínimo 8 caracteres)").fill("nova-password-1");
  await k.getByLabel("Repite la contraseña").fill("nova-password-1");
  await k.getByRole("button", { name: "Guardar y empezar" }).click();
  await k.waitForURL("**/today");
  const s = await api(k, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["DEC.add"] } });
  const hook = await api(k, `/api/test/item?itemId=${s.item.itemId}`);
  const base = k.url().match(/^https?:\/\/[^/]+/)![0];
  await k.request.post(`${base}/api/v1/sessions/${s.sessionId}/attempts`, { data: { itemId: s.item.itemId, idempotencyKey: randomUUID(), answer: hook.answer, activeMs: 3000 }, headers: { origin: base } });

  // The guardian sees the answer in the report.
  await page.getByRole("link", { name: "Abrir informe" }).last().click();
  await expect(page.getByRole("heading", { name: "Nova", level: 1 })).toBeVisible();
  await expect(page.locator(".item-row").first()).toContainText("Correcta");
  await page.locator(".item-row summary").first().click();
  await expect(page.getByText("Solución paso a paso")).toBeVisible();
  await noSeriousA11y(page);

  // Export CSV.
  await page.getByRole("link", { name: "Ajustes y datos" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar CSV" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.csv$/);
  const csv = fs.readFileSync((await dl.path())!, "utf8");
  expect(csv.split("\n").length).toBeGreaterThan(1);
  await noSeriousA11y(page);

  // Delete: wrong alias is refused, then alias + password removes everything.
  await page.getByText("Eliminar a Nova y todos sus datos").click();
  await page.getByLabel("Escribe Nova para confirmar").fill("nova");
  await page.getByLabel("Tu contraseña").fill(state().password);
  await page.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(page.locator("p.error[role=alert]")).toContainText("Escribe el nombre exactamente igual");
  await page.getByLabel("Escribe Nova para confirmar").fill("Nova");
  await page.getByLabel("Tu contraseña").fill("not-my-password");
  await page.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(page.locator("p.error[role=alert]")).toContainText("La contraseña no es correcta.");
  await expect(page).toHaveURL(/settings/);
  await page.getByLabel("Tu contraseña").fill(state().password);
  await page.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await page.waitForURL(/\/guardian$/);
  await expect(page.getByRole("heading", { name: "Nova" })).toHaveCount(0);

  // The student's session died with the account.
  await k.goto("/today");
  await k.waitForURL("**/login");
  await kid.close();
});
