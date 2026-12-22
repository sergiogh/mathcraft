"use client";
/** IndexedDB outbox, one database per signed-in user: pending submissions (with idempotency keys) and drafts. */
export type Op = { key: string; url: string; method?: string; body: unknown; createdAt: number; tries?: number };
export interface Outbox {
  put(op: Op): Promise<void>;
  pending(): Promise<Op[]>;
  remove(key: string): Promise<void>;
  saveDraft(itemId: string, value: unknown): Promise<void>;
  draft(itemId: string): Promise<unknown>;
  clear(): Promise<void>;
}

const PREFIX = "mq_outbox_";

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export async function openOutbox(userId: string, idb: IDBFactory = indexedDB): Promise<Outbox> {
  const open = idb.open(PREFIX + userId, 1);
  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("ops")) db.createObjectStore("ops", { keyPath: "key" });
    if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts");
  };
  const db = await req(open);
  const store = (name: "ops" | "drafts", mode: IDBTransactionMode = "readonly") => db.transaction(name, mode).objectStore(name);
  return {
    put: async (op) => { await req(store("ops", "readwrite").put(op)); },
    pending: async () => ((await req(store("ops").getAll())) as Op[]).sort((a, b) => a.createdAt - b.createdAt),
    remove: async (key) => { await req(store("ops", "readwrite").delete(key)); },
    saveDraft: async (id, v) => { await req(store("drafts", "readwrite").put(v, id)); },
    draft: async (id) => req(store("drafts").get(id)),
    clear: async () => { await req(store("ops", "readwrite").clear()); await req(store("drafts", "readwrite").clear()); },
  };
}

export type Fetcher = (op: Op) => Promise<{ status: number }>;

export const defaultFetcher: Fetcher = async (op) => {
  const r = await fetch(op.url, { method: op.method ?? "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(op.body), credentials: "same-origin" });
  return { status: r.status };
};

/** Send pending ops in order. 2xx and 4xx are terminal (removed); network errors and 5xx stay for the next flush. */
export async function flush(box: Outbox, fetcher: Fetcher = defaultFetcher): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  for (const op of await box.pending()) {
    try {
      const { status } = await fetcher(op);
      if (status < 500 && status !== 429) { await box.remove(op.key); sent++; }
      else { failed++; await box.put({ ...op, tries: (op.tries ?? 0) + 1 }); }
    } catch {
      failed++;
      await box.put({ ...op, tries: (op.tries ?? 0) + 1 });
      break; // offline: stop, keep order
    }
  }
  return { sent, failed };
}

/** Backoff delay for automatic retries: 1 s, 2 s, 4 s … capped at 60 s. */
export const backoffMs = (tries: number) => Math.min(60_000, 1000 * 2 ** Math.max(0, tries - 1));

export async function clearAllOutboxes(idb: IDBFactory = indexedDB): Promise<void> {
  const list = "databases" in idb ? await idb.databases() : [];
  await Promise.all(list.filter((d) => d.name?.startsWith(PREFIX)).map((d) => req(idb.deleteDatabase(d.name!)).catch(() => {})));
  const uid = localStorage.getItem("mq_user");
  if (uid) await req(idb.deleteDatabase(PREFIX + uid)).catch(() => {});
}
