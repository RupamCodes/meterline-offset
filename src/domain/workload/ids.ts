/**
 * SSR-safe workload line IDs.
 *
 * `crypto.randomUUID()` is the primary generator. Next.js prerenders the
 * static page with the drafts array empty, so no ID is generated during the
 * prerender pass — IDs are only created in browser effects and event
 * handlers, where `crypto` is always available.
 *
 * The fallback path (getRandomValues / Math.random) is reached only in
 * non-browser test environments that lack `crypto.randomUUID`.
 */

function fallbackBytes(out: Uint8Array): void {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(out);
    return;
  }
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
}

/** RFC 4122 version-4 UUID. */
export function uuidv4(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") {
    return c.randomUUID();
  }
  const b = new Uint8Array(16);
  fallbackBytes(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidV4(id: string): boolean {
  return UUID_V4_RE.test(id);
}

/**
 * Generate a line ID guaranteed not to collide with `existing`.
 * v4 has 122 random bits so a collision is not expected in practice; the
 * re-roll makes the no-collision guarantee explicit and testable.
 */
export function generateLineId(existing: ReadonlySet<string> = new Set()): string {
  let id = uuidv4();
  let guard = 0;
  while (existing.has(id) && guard < 1000) {
    id = uuidv4();
    guard += 1;
  }
  if (existing.has(id)) {
    throw new Error("Failed to generate a unique line ID");
  }
  return id;
}
