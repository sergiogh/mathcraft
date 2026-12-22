import { describe, expect, it, vi } from "vitest";
import { log, redact } from "@/server/log";

describe("log redaction", () => {
  it("drops sensitive keys at any depth", () => {
    const out = redact({ path: "/api/v1/sessions/x/attempts", body: { answer: { text: "2,5" }, idempotencyKey: "k" }, password: "p", token: "t", cookie: "mq_session=abc", nested: [{ input: { ids: ["a"] }, email: "kid@example.test" }] });
    const s = JSON.stringify(out);
    for (const secret of ["2,5", "\"p\"", "\"t\"", "abc", "kid@example.test", "\"a\""]) expect(s).not.toContain(secret);
    expect(s).toContain("/api/v1/sessions/x/attempts");
  });

  it("masks token-like strings and setup links even under harmless keys", () => {
    const s = JSON.stringify(redact({ msg: "link http://x/setup#AbCdEfGhIjKlMnOpQrStUvWxYz012345 sent", note: "mq_session=zzzz" }));
    expect(s).not.toContain("AbCdEfGhIjKlMnOpQrStUvWxYz012345");
    expect(s).not.toContain("zzzz");
  });

  it("writes one JSON line through console", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log("error", "api_error", { route: "/api/v1/auth/login", password: "hunter2" });
    const line = spy.mock.calls[0]![0] as string;
    expect(JSON.parse(line)).toMatchObject({ level: "error", event: "api_error", route: "/api/v1/auth/login", password: "[redacted]" });
    spy.mockRestore();
  });
});
