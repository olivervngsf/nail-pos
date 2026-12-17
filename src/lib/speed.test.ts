import { describe, expect, it, beforeEach } from "vitest";
import { MAX_SAMPLES, giveBackSpeed, jobOf, pct, resetSpeed, secs, statusOf, takeSpeed, timeCall } from "./speed";

describe("speed", () => {
  beforeEach(() => resetSpeed());
  it("collects per call name and starts again", () => {
    timeCall("client_list", 120, true); timeCall("client_list", 300.4, false); timeCall("bad name!", 5, true);
    const t = takeSpeed()!;
    expect(t).toEqual([{ fn: "client_list", ms: [120, 300], errors: 1 }]);
    expect(takeSpeed()).toBeNull();
  });
  it("caps samples per call", () => {
    for (let i = 0; i < MAX_SAMPLES + 50; i++) timeCall("appt_list", i, true);
    expect(takeSpeed()![0].ms).toHaveLength(MAX_SAMPLES);
  });
  it("gives samples back when sending failed", () => {
    timeCall("save_ticket", 50, false);
    const t = takeSpeed()!; giveBackSpeed(t);
    expect(takeSpeed()).toEqual([{ fn: "save_ticket", ms: [50], errors: 1 }]);
  });
  it("percentiles by nearest rank", () => {
    const l = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(pct(l, 50)).toBe(50); expect(pct(l, 95)).toBe(95); expect(pct(l, 99)).toBe(99); expect(pct([], 95)).toBeNull();
  });
  it("jobs, status and words", () => {
    expect(jobOf("book_slots")?.key).toBe("booking"); expect(jobOf("nope")).toBeNull();
    expect(statusOf(400, 500)).toBe("ok"); expect(statusOf(900, 500)).toBe("watch"); expect(statusOf(1200, 500)).toBe("bad");
    expect(statusOf(100, 500, 0.06)).toBe("bad"); expect(statusOf(null, 500)).toBe("wait");
    expect(secs(370)).toBe("0.37 s"); expect(secs(2980)).toBe("3.0 s"); expect(secs(17000)).toBe("17 s"); expect(secs(40)).toBe("40 ms");
  });
});
