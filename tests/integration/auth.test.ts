import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/server/db";
import { createGuardian } from "@/server/bootstrap";
import { getActor } from "@/server/auth";
import { requireGuardian, requireGuardianOf, requireRecentAuth, requireStudent } from "@/server/access";
import { hashPassword, verifyPassword } from "@/server/passwords";
import * as Login from "@app/api/v1/auth/login/route";
import * as Logout from "@app/api/v1/auth/logout/route";
import * as Setup from "@app/api/v1/auth/setup/route";
import * as Me from "@app/api/v1/auth/me/route";
import * as Reauth from "@app/api/v1/auth/reauth/route";
import { call, mkReq, resetData, tokenFromCookie, tokenFromLink } from "./helpers";
import { family, PASSWORD } from "./factory";

beforeEach(resetData);
afterAll(closePool);

describe("passwords", () => {
  it("scrypt round trip, salted", async () => {
    const a = await hashPassword("hunter2hunter2"), b = await hashPassword("hunter2hunter2");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(await verifyPassword("hunter2hunter2", a)).toBe(true);
    expect(await verifyPassword("hunter2hunter3", a)).toBe(false);
  });
});

describe("setup links", () => {
  it("are single use, log the user in, and old links die", async () => {
    const g = await createGuardian("owner@example.test");
    const t = tokenFromLink(g.link);
    expect(g.link).toMatch(/^http:\/\/localhost:3000\/setup#[A-Za-z0-9_-]{43}$/);
    const peek = await call(Setup.PUT, "PUT", "/api/v1/auth/setup", { body: { token: t } });
    expect(peek.body).toMatchObject({ email: "owner@example.test", role: "guardian", purpose: "setup" });
    const short = await call(Setup.POST, "POST", "/api/v1/auth/setup", { body: { token: t, password: "short" } });
    expect(short.status).toBe(400);
    const ok = await call(Setup.POST, "POST", "/api/v1/auth/setup", { body: { token: t, password: PASSWORD } });
    expect(ok.status).toBe(200);
    expect(tokenFromCookie(ok.cookie)).toBeTruthy();
    const again = await call(Setup.POST, "POST", "/api/v1/auth/setup", { body: { token: t, password: PASSWORD } });
    expect(again.status).toBe(410);
    const [row] = await query<{ n: string }>("SELECT count(*) n FROM setup_tokens WHERE token_hash = $1", [t]);
    expect(row!.n).toBe("0"); // only the hash is stored
  });

  it("expire after 72 hours", async () => {
    const g = await createGuardian("late@example.test");
    await query("UPDATE setup_tokens SET expires_at = now() - interval '1 second'");
    const r = await call(Setup.POST, "POST", "/api/v1/auth/setup", { body: { token: tokenFromLink(g.link), password: PASSWORD } });
    expect(r.status).toBe(410);
  });
});

describe("login", () => {
  it("sets a hardened cookie and resolves the actor", async () => {
    const f = await family();
    const r = await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: f.studentEmail.toUpperCase(), password: PASSWORD } });
    expect(r.status).toBe(200);
    expect(r.cookie).toMatch(/^mq_session=[A-Za-z0-9_-]{43}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=15552000$/);
    const me = await call(Me.GET, "GET", "/api/v1/auth/me", { cookie: tokenFromCookie(r.cookie) });
    expect(me.body).toMatchObject({ role: "student", profile: { alias: expect.any(String) } });
  });

  it("wrong password and unknown email give the same generic 401", async () => {
    const f = await family();
    const a = await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: f.studentEmail, password: "nope-nope-nope" } });
    const b = await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: "ghost@example.test", password: "nope-nope-nope" } });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
    expect(a.body.message).toBe("El correo o la contraseña no son correctos.");
  });

  it("11th attempt for one email within 15 minutes is 429", async () => {
    const f = await family();
    for (let i = 0; i < 10; i++) expect((await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: f.studentEmail, password: "wrong-wrong" }, ip: `10.1.0.${i}` })).status).toBe(401);
    const r = await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: f.studentEmail, password: PASSWORD }, ip: "10.1.1.1" });
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("logout revokes the session", async () => {
    const f = await family();
    expect((await call(Logout.POST, "POST", "/api/v1/auth/logout", { cookie: f.studentCookie })).cookie).toMatch(/Max-Age=0/);
    expect((await call(Me.GET, "GET", "/api/v1/auth/me", { cookie: f.studentCookie })).status).toBe(401);
  });

  it("expired or slid sessions behave", async () => {
    const f = await family();
    await query("UPDATE auth_sessions SET last_seen_at = now() - interval '2 days'");
    const r = await call(Me.GET, "GET", "/api/v1/auth/me", { cookie: f.studentCookie });
    expect(r.status).toBe(200);
    expect(r.cookie).toMatch(/Max-Age=15552000/);
    await query("UPDATE auth_sessions SET expires_at = now() - interval '1 second'");
    expect((await call(Me.GET, "GET", "/api/v1/auth/me", { cookie: f.studentCookie })).status).toBe(401);
  });
});

describe("csrf and access", () => {
  it("mutation from a foreign or missing Origin is 403", async () => {
    const f = await family();
    const evil = await call(Logout.POST, "POST", "/api/v1/auth/logout", { cookie: f.studentCookie, origin: "https://evil.example" });
    expect(evil.status).toBe(403);
    expect((await call(Logout.POST, "POST", "/api/v1/auth/logout", { cookie: f.studentCookie, origin: null })).status).toBe(403);
    expect((await call(Me.GET, "GET", "/api/v1/auth/me", { cookie: f.studentCookie })).status).toBe(200);
  });

  it("roles and family boundaries", async () => {
    const a = await family("a"), b = await family("b");
    await expect(requireGuardian(mkReq("GET", "/", { cookie: a.studentCookie }))).rejects.toMatchObject({ status: 403 });
    await expect(requireStudent(mkReq("GET", "/", { cookie: a.guardianCookie }))).rejects.toMatchObject({ status: 403 });
    await expect(requireStudent(mkReq("GET", "/"))).rejects.toMatchObject({ status: 401 });
    await expect(requireGuardianOf(mkReq("GET", "/", { cookie: a.guardianCookie }), a.profileId)).resolves.toMatchObject({ familyId: a.familyId });
    await expect(requireGuardianOf(mkReq("GET", "/", { cookie: a.guardianCookie }), b.profileId)).rejects.toMatchObject({ status: 404 });
    await expect(requireGuardianOf(mkReq("GET", "/", { cookie: a.guardianCookie }), "not-a-uuid")).rejects.toMatchObject({ status: 404 });
  });

  it("destructive actions need a password within 10 minutes", async () => {
    const f = await family();
    await query("UPDATE auth_sessions SET reauth_at = now() - interval '11 minutes'");
    const actor = (await getActor(mkReq("GET", "/", { cookie: f.guardianCookie })))!;
    expect(() => requireRecentAuth(actor)).toThrow(expect.objectContaining({ code: "reauth_required" }));
    expect((await call(Reauth.POST, "POST", "/api/v1/auth/reauth", { cookie: f.guardianCookie, body: { password: "wrong-wrong" } })).status).toBe(401);
    expect((await call(Reauth.POST, "POST", "/api/v1/auth/reauth", { cookie: f.guardianCookie, body: { password: PASSWORD } })).status).toBe(200);
    const fresh = (await getActor(mkReq("GET", "/", { cookie: f.guardianCookie })))!;
    expect(() => requireRecentAuth(fresh)).not.toThrow();
  });

  it("oversized and malformed bodies are rejected", async () => {
    expect((await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: "a@b.c", password: "x".repeat(40_000) } })).status).toBe(413);
    expect((await call(Login.POST, "POST", "/api/v1/auth/login", { body: { email: 5 } })).status).toBe(400);
  });
});

describe("hardening", () => {
  it("reauth is limited per user, whatever the IP", async () => {
    const f = await family();
    for (let i = 0; i < 10; i++) await call(Reauth.POST, "POST", "/api/v1/auth/reauth", { cookie: f.guardianCookie, body: { password: "wrong-wrong" }, ip: `10.9.0.${i}` });
    expect((await call(Reauth.POST, "POST", "/api/v1/auth/reauth", { cookie: f.guardianCookie, body: { password: PASSWORD }, ip: "10.9.9.9" })).status).toBe(429);
  });

  it("streamed body over 32 KB without content-length is 413", async () => {
    const big = new TextEncoder().encode(JSON.stringify({ email: "a@b.c", password: "x".repeat(40_000) }));
    const body = new ReadableStream({ start(c) { c.enqueue(big.slice(0, 20_000)); c.enqueue(big.slice(20_000)); c.close(); } });
    const req = new Request("http://localhost:3000/api/v1/auth/login", { method: "POST", body, headers: { origin: "http://localhost:3000", host: "localhost:3000" }, duplex: "half" } as RequestInit);
    expect((await Login.POST(req, { params: Promise.resolve({}) })).status).toBe(413);
  });
});
