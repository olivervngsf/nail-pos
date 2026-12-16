import { describe, expect, it } from "vitest";
import { cancelReady, isCancelReason, mmss, undoLeft } from "./cancel";

describe("cancel a ticket", () => {
  it("needs a known reason, and a note for other", () => {
    expect(cancelReady("client_left", "")).toBe(true);
    expect(cancelReady("other", " ")).toBe(false);
    expect(cancelReady("other", "Fire alarm")).toBe(true);
    expect(cancelReady("nope", "x")).toBe(false);
    expect(isCancelReason("duplicate")).toBe(true);
  });
  it("tech undo of a wrong Start: 5 minutes, own start, nothing added", () => {
    const at = "2026-12-15T10:00:00Z", t0 = new Date(at).getTime();
    const base = { createdAt: at, startedByMe: true, added: false, open: true };
    expect(undoLeft(base, t0 + 60_000)).toBe(240);
    expect(undoLeft(base, t0 + 5 * 60_000)).toBe(0);
    expect(undoLeft({ ...base, added: true }, t0)).toBe(0);
    expect(undoLeft({ ...base, startedByMe: false }, t0)).toBe(0);
    expect(undoLeft({ ...base, open: false }, t0)).toBe(0);
    expect(mmss(245)).toBe("4:05");
  });
});
