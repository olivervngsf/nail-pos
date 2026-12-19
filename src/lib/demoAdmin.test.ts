import { describe, expect, it } from "vitest";
import { readWant } from "./demoAdmin";

const now = 1_800_000_000_000;
const w = (phone: string, at: number) => JSON.stringify({ phone, at });

describe("readWant", () => {
  it("keeps a demo number for 15 minutes", () => {
    expect(readWant(w("(555) 010-0001", now - 60_000), now)).toEqual({ phone: "(555) 010-0001", at: now - 60_000 });
    expect(readWant(w("(555) 010-0001", now - 16 * 60_000), now)).toBeNull();
  });
  it("ignores real numbers, broken data and future times", () => {
    expect(readWant(w("(408) 555-0110", now), now)).toBeNull();
    expect(readWant("{oops", now)).toBeNull();
    expect(readWant(null, now)).toBeNull();
    expect(readWant(w("5550100002", now + 60_000), now)).toBeNull();
  });
});
