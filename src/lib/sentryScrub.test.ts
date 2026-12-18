import { describe, expect, it } from "vitest";
import { scrubEvent, scrubText, scrubUrl } from "./sentryScrub";

describe("sentry scrub", () => {
  it("blanks phones, emails and keys in text", () => {
    expect(scrubText("call (408) 555-0101 or +1 775 535 8984")).toBe("call [phone] or [phone]");
    expect(scrubText("mail mai@example.com")).toBe("mail [email]");
    expect(scrubText("key sk_live_abcdefgh1234")).toBe("key [key]");
    expect(scrubText("ticket #5359 $208.00")).toBe("ticket #5359 $208.00");
  });
  it("blanks secret query values but keeps the path", () => {
    expect(scrubUrl("https://polishosapp.com/t/pin?c=ABCD1234&s=lotus")).toBe("https://polishosapp.com/t/pin?c=[x]&s=lotus");
    expect(scrubUrl("/waitlist?confirm=tok123#x")).toBe("/waitlist?confirm=[x]#x");
    expect(scrubUrl("/checkout/abc")).toBe("/checkout/abc");
  });
  it("cleans a whole event", () => {
    const ev = scrubEvent({
      message: "failed for 4085550101",
      user: { id: "u1", email: "a@b.co" },
      request: { url: "https://x.com/go?c=QQ", cookies: { a: "1" }, data: "{}", headers: { cookie: "x", Authorization: "Bearer abc", "user-agent": "ok" } },
      exception: { values: [{ value: "no client a@b.co", stacktrace: { frames: [{ vars: { phone: "1" } }] } }] },
      breadcrumbs: [{ message: "GET /api/x?token=zz", data: { url: "/api/x?token=zz", status: 200 } }],
    });
    expect(ev.message).toBe("failed for [phone]");
    expect(ev).not.toHaveProperty("user");
    expect(ev.request).toEqual({ url: "https://x.com/go?c=[x]", headers: { "user-agent": "ok" } });
    expect(ev.exception.values[0].value).toBe("no client [email]");
    expect(ev.exception.values[0].stacktrace.frames[0]).toEqual({});
    expect(ev.breadcrumbs[0].data).toEqual({ url: "/api/x?token=[x]", status: 200 });
  });
});
