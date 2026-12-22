import { expect, test } from "@playwright/test";
import { api, login, noHorizontalScroll, noSeriousA11y } from "./util";

test("login → today, accessible, keyboard nav, no horizontal scroll at 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await noSeriousA11y(page);
  await noHorizontalScroll(page);
  await login(page, "student");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Robin");
  await expect(page.getByRole("button", { name: "Empezar misión" })).toBeVisible();
  await noHorizontalScroll(page);
  await noSeriousA11y(page);
  const nav = page.getByRole("navigation", { name: "Principal" });
  await nav.getByRole("link", { name: "Hoy", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Entrenar", exact: true })).toBeFocused();
  await page.goto("/profile");
  await page.getByRole("radio", { name: "XL" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-text", "xl");
  await page.getByRole("radio", { name: "M" }).click();
});

test("guardian reaches student pages only through private practice", async ({ page }) => {
  await login(page, "guardian");
  // The shared e2e guardian may already have opened Practice in an earlier spec.
  const me = await api(page, "/api/v1/auth/me");
  await page.goto("/today");
  if (me.sandbox) await expect(page.getByRole("note")).toContainText("Práctica del tutor");
  else await expect(page).toHaveURL(/\/guardian/);
});

test("signed out users land on login", async ({ page }) => {
  await page.goto("/progress");
  await expect(page).toHaveURL(/\/login/);
});

test("security headers and robots", async ({ page }) => {
  const r = await page.request.get("/login");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["permissions-policy"]).toContain("camera=()");
  expect(h["x-powered-by"]).toBeUndefined();
  expect(await (await page.request.get("/robots.txt")).text()).toContain("Disallow: /");
  expect((await page.request.get("/api/v1/auth/me")).headers()["cache-control"]).toContain("no-store");
});
