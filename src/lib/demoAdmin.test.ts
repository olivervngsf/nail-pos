import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ sendCode: vi.fn(), verifyCode: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/demoGate", () => ({ unlockDemo: vi.fn() }));
import { readWant } from "./demoAdmin";

const now = 1_800_000_000_000;
const w = (phone: string, code: string, at: number) => JSON.stringify({ phone, code, at });

describe("readWant", () => {
  it("keeps a demo number + code for 15 minutes", () => {
    expect(readWant(w("(555) 010-0001", "123456", now - 60_000), now)).toEqual({ phone: "(555) 010-0001", code: "123456", at: now - 60_000 });
    expect(readWant(w("(555) 010-0001", "123456", now - 16 * 60_000), now)).toBeNull();
  });
  it("ignores real numbers, bad codes, broken data and future times", () => {
    expect(readWant(w("(408) 555-0110", "123456", now), now)).toBeNull();
    expect(readWant(w("5550100001", "12345", now), now)).toBeNull();
    expect(readWant("{oops", now)).toBeNull();
    expect(readWant(null, now)).toBeNull();
    expect(readWant(w("5550100002", "123456", now + 60_000), now)).toBeNull();
  });
});
