import { describe, expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { backoffMs, flush, openOutbox, type Op } from "@/client/outbox";

const op = (key: string, createdAt: number): Op => ({ key, url: "/api/v1/sessions/s/attempts", body: { idempotencyKey: key }, createdAt });

describe("outbox", () => {
  it("put / pending (oldest first) / remove, isolated per user", async () => {
    const idb = new IDBFactory();
    const a = await openOutbox("u1", idb), b = await openOutbox("u2", idb);
    await a.put(op("k2", 2)); await a.put(op("k1", 1));
    expect((await a.pending()).map((o) => o.key)).toEqual(["k1", "k2"]);
    expect(await b.pending()).toEqual([]);
    await a.remove("k1");
    expect((await a.pending()).map((o) => o.key)).toEqual(["k2"]);
    await a.put(op("k2", 2));
    expect(await a.pending()).toHaveLength(1);
  });

  it("drafts survive and clear() wipes ops and drafts", async () => {
    const box = await openOutbox("u1", new IDBFactory());
    await box.saveDraft("item-1", { text: "2,5" });
    expect(await box.draft("item-1")).toEqual({ text: "2,5" });
    await box.put(op("k", 1));
    await box.clear();
    expect(await box.pending()).toEqual([]);
    expect(await box.draft("item-1")).toBeUndefined();
  });

  it("flush: 2xx and 4xx are terminal, 5xx stays, each op tried once per call", async () => {
    const box = await openOutbox("u1", new IDBFactory());
    await box.put(op("ok", 1)); await box.put(op("bad", 2)); await box.put(op("down", 3));
    const calls: string[] = [];
    const status: Record<string, number> = { ok: 200, bad: 409, down: 503 };
    const r = await flush(box, async (o) => { calls.push(o.key); return { status: status[o.key]! }; });
    expect(r).toEqual({ sent: 2, failed: 1 });
    expect(calls).toEqual(["ok", "bad", "down"]);
    const left = await box.pending();
    expect(left.map((o) => [o.key, o.tries])).toEqual([["down", 1]]);
  });

  it("flush stops at the first network error and keeps order", async () => {
    const box = await openOutbox("u1", new IDBFactory());
    await box.put(op("a", 1)); await box.put(op("b", 2));
    const calls: string[] = [];
    const r = await flush(box, async (o) => { calls.push(o.key); throw new TypeError("Failed to fetch"); });
    expect(r).toEqual({ sent: 0, failed: 1 });
    expect(calls).toEqual(["a"]);
    expect((await box.pending()).map((o) => o.key)).toEqual(["a", "b"]);
  });

  it("backoff doubles and caps at 60 s", () => {
    expect([1, 2, 3, 4, 10].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 60_000]);
  });
});
