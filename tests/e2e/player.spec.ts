import { expect, test } from "@playwright/test";
import { api, login, noHorizontalScroll, noSeriousA11y, ratText } from "./util";

test("misconception feedback with lesson, stable layout, keypad on phones", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "chromium", "desktop keyboard flow");
  await page.setViewportSize({ width: 1100, height: 900 });
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["FRA.add"] } });
  const hook = await api(page, `/api/test/item?itemId=${s.item.itemId}`);
  const sig = hook.signatures.find((x: { tag: string }) => x.tag === "CON_FRAC_ADD_DEN");
  await page.goto(`/session/${s.sessionId}`);
  const input = page.getByLabel("Tu respuesta");
  await expect(input).toBeFocused();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  const before = (await input.boundingBox())!.y;
  await page.keyboard.type(ratText(sig.candidate));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Todavía no")).toBeVisible();
  await expect(page.getByTestId("fraction-bars")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Las fracciones necesitan partes iguales" })).toBeVisible();
  expect((await input.boundingBox())!.y).toBe(before);
  const firstPrompt = await page.locator(".prompt-text").textContent();
  const firstMath = await page.locator(".prompt-math").textContent();
  await page.getByRole("button", { name: "Prueba otro parecido" }).click();
  await expect(page.getByText("Prueba otro parecido").first()).toBeVisible();
  expect(`${await page.locator(".prompt-text").textContent()}${await page.locator(".prompt-math").textContent()}`).not.toBe(`${firstPrompt}${firstMath}`);

  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, storageState: await page.context().storageState() });
  const p2 = await phone.newPage();
  await p2.goto(`/session/${s.sessionId}`);
  await expect(p2.getByRole("group", { name: "Teclado numérico" })).toBeVisible();
  for (const k of ["1", "Barra de fracción", "2"]) await p2.getByRole("button", { name: k, exact: true }).click();
  await expect(p2.getByLabel("Tu respuesta")).toHaveValue("1/2");
  // If the student taps the box, the phone's own keyboard must be the full one: a numeric pad has no "/", "-" or (in some locales) ",".
  await expect(p2.getByLabel("Tu respuesta")).toHaveAttribute("inputmode", "text");
  await noHorizontalScroll(p2);
  await phone.close();
});

test("iPad landscape shows the scratchpad column", async ({ page }, info) => {
  test.skip(info.project.name !== "ipad", "iPad layout");
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["DEC.add"] } });
  await page.goto(`/session/${s.sessionId}`);
  await expect(page.getByLabel("Borrador")).toBeVisible();
  const hook = await api(page, `/api/test/item?itemId=${s.item.itemId}`);
  for (const ch of hook.answer.text as string) await page.getByRole("button", { name: ch === "," ? "Coma decimal" : ch === "-" ? "Menos" : ch, exact: true }).click();
  await page.getByRole("button", { name: "Comprobar", exact: true }).first().click();
  await expect(page.getByText("¡Correcto!")).toBeVisible();
});

test("after a format message the student can fix the answer and check again", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "desktop keyboard flow");
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["DEC.add"] } });
  const hook = await api(page, `/api/test/item?itemId=${s.item.itemId}`);
  await page.goto(`/session/${s.sessionId}`);
  const input = page.getByLabel("Tu respuesta");
  await input.fill("3//4");
  await input.press("Enter");
  await expect(page.locator(".fb.info")).toBeVisible();
  await input.fill(hook.answer.text);
  await page.getByRole("button", { name: "Comprobar", exact: true }).click();
  await expect(page.getByText("¡Correcto!")).toBeVisible();
});

test("a second tab on an already answered item moves on instead of freezing", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "chromium", "desktop keyboard flow");
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["NAT.mul"] } });
  const hook = await api(page, `/api/test/item?itemId=${s.item.itemId}`);
  await page.goto(`/session/${s.sessionId}`);
  const other = await browser.newContext({ storageState: await page.context().storageState() });
  const p2 = await other.newPage();
  await p2.goto(`/session/${s.sessionId}`);
  await page.getByLabel("Tu respuesta").fill(hook.answer.text);
  await page.getByLabel("Tu respuesta").press("Enter");
  await expect(page.getByText("¡Correcto!")).toBeVisible();
  const before = `${await p2.locator(".prompt-text").textContent()}${await p2.locator(".prompt-math").textContent()}`;
  await p2.getByLabel("Tu respuesta").fill("1");
  await p2.getByLabel("Tu respuesta").press("Enter");
  // Either the stored result comes back (with Next) or already_answered moves straight on; never a dead Check.
  const prompt = async () => `${await p2.locator(".prompt-text").textContent()}${await p2.locator(".prompt-math").textContent()}`;
  await expect.poll(async () => (await p2.getByText("¡Correcto!").count()) > 0 || (await prompt()) !== before).toBe(true);
  if (await p2.getByText("¡Correcto!").count()) await p2.getByRole("button", { name: "Siguiente" }).click();
  await expect.poll(prompt).not.toBe(before);
  await other.close();
});

test("hint ladder: first hint free, then paid steps with the result masked", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "desktop flow");
  await login(page, "student");
  const s = await api(page, "/api/v1/sessions", { mode: "practice", scope: { skillIds: ["NAT.divide"] } });
  await page.goto(`/session/${s.sessionId}`);
  await expect(page.getByText("menos XP y sin crédito de dominio")).toHaveCount(0);
  await page.getByRole("button", { name: "Pista (gratis)" }).click();
  await expect(page.locator(".hint").first()).toContainText("Pista:");
  await page.getByRole("button", { name: "Siguiente paso (−3 XP)" }).click();
  await expect(page.locator(".hint")).toHaveCount(2);
  await expect(page.getByText("Con este paso, la pregunta cuenta como práctica")).toBeVisible();
  // a reload rebuilds the opened rungs and keeps the real cost
  await page.reload();
  await expect(page.locator(".hint")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Pista (gratis)" })).toHaveCount(0);
  await expect(page.getByText("Con este paso, la pregunta cuenta como práctica")).toBeVisible();
  await page.getByRole("button", { name: "Siguiente paso (−3 XP)" }).click();
  await expect(page.locator(".hint").nth(2)).toContainText("Paso 1 de 1:");
  await expect(page.locator(".hint").nth(2)).toContainText("= ?");
  await expect(page.getByRole("button", { name: /Siguiente paso|Pista/ })).toHaveCount(0);
  await noSeriousA11y(page);
});
