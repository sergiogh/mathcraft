import fs from "node:fs";
import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export const state = () => JSON.parse(fs.readFileSync("tests/e2e/.state.json", "utf8")) as { password: string; guardian: string; student: string; rival: string; profileId: string };

export async function login(page: Page, who: "student" | "guardian" | "rival") {
  const s = state();
  await page.request.get("/api/test/reset-limits");
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(s[who]);
  await page.getByLabel("Contraseña").fill(s.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL(who === "guardian" ? "**/guardian" : "**/today");
}

export async function noSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
}

export async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

export async function api(page: Page, path: string, body?: unknown) {
  const base = page.url().match(/^https?:\/\/[^/]+/)![0];
  const r = body === undefined ? await page.request.get(base + path) : await page.request.post(base + path, { data: body, headers: { origin: base } });
  return r.json();
}

/** Text answer for a candidate rational {numerator, denominator}. */
export const ratText = (c: { numerator: string; denominator: string }) => (c.denominator === "1" ? c.numerator : `${c.numerator}/${c.denominator}`);
