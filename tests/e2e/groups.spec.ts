import { expect, test } from "@playwright/test";
import { login, noHorizontalScroll, noSeriousA11y } from "./util";

test("a toque: one student challenges a groupmate, who accepts from Today and sees the race", async ({ page, browser }) => {
  await login(page, "student");
  await page.getByRole("link", { name: "Grupo" }).click();
  await expect(page.getByRole("heading", { name: "Mi grupo", level: 1 })).toBeVisible();
  // Racing needs the student's consent to appear in the group ranking.
  await page.getByRole("button", { name: "Compartir mis puntuaciones" }).click();
  await page.getByRole("button", { name: "Dar un toque a Sam" }).click();
  await expect(page.getByText("Toque enviado a Sam")).toBeVisible();
  await expect(page.getByText("Esperando a")).toBeVisible();
  await expect(page.getByText("2 toques hoy")).toBeVisible();
  await noSeriousA11y(page);

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await login(p2, "rival");
  await expect(p2.getByText("te ha dado un toque")).toBeVisible();
  await p2.getByRole("link", { name: "Responder" }).click();
  await p2.getByRole("button", { name: "¡Acepto la carrera!" }).click();
  const race = p2.getByRole("region", { name: "Carrera contra Robin" });
  await expect(race).toBeVisible();
  await expect(race.getByText(/Quedan (23|24) h/)).toBeVisible();
  await expect(race.getByRole("progressbar", { name: "Tus XP en la carrera" })).toBeVisible();
  await noSeriousA11y(p2);
  await noHorizontalScroll(p2);
  await other.close();

  await page.reload();
  await expect(page.getByRole("region", { name: "Carrera contra Sam" })).toBeVisible();
  await page.getByRole("link", { name: "Hoy" }).click();
  await expect(page.getByText(/Contra Sam: \d+–\d+/)).toBeVisible();
});

test("the super admin creates a group with its tutor and sees every group", async ({ page }) => {
  await login(page, "guardian");
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Grupos y tutores", level: 1 })).toBeVisible();
  await page.getByLabel("Nombre del grupo").fill("3º B");
  await page.getByLabel("Correo del tutor (será su usuario; nunca se le escribe)").fill("tutor.3b@e2e.test");
  await page.getByRole("button", { name: "Crear grupo y obtener enlace" }).click();
  await expect(page.getByLabel("Enlace de acceso")).toHaveValue(/\/setup#/);
  await expect(page.getByText("Entrégaselo directamente al tutor", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "3º B" })).toBeVisible();
  await expect(page.getByText("tutor.3b@e2e.test")).toBeVisible();
  await expect(page.getByText("Tu grupo", { exact: true })).toBeVisible();
  await noSeriousA11y(page);
  await noHorizontalScroll(page);
});

test("a student cannot open the admin console", async ({ page }) => {
  await login(page, "student");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/today$/);
});
