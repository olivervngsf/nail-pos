import { describe, expect, it } from "vitest";
import { logLine, statusOf, newSignupEmail, notifyTo, NOTIFY_TO_DEFAULT, cleanEmail, cleanRole, cleanSrc, cleanTechs, confirmEmail, waitlistCsv } from "./waitlist";

describe("waitlist rules", () => {
  it("keeps real emails, lower case + trimmed", () => {
    expect(cleanEmail("  Lan@Lotus-Nails.com ")).toBe("lan@lotus-nails.com");
    expect(cleanEmail("lan@salon")).toBeNull();
    expect(cleanEmail("not an email")).toBeNull();
    expect(cleanEmail("a@b.c")).toBeNull();
    expect(cleanEmail(42)).toBeNull();
  });
  it("falls back to owner for a made-up role, drops a made-up tech count", () => {
    expect(cleanRole("tech")).toBe("tech");
    expect(cleanRole("boss")).toBe("owner");
    expect(cleanTechs("5-10")).toBe("5-10");
    expect(cleanTechs("lots")).toBeNull();
  });
  it("keeps a short safe source tag", () => {
    expect(cleanSrc("Instagram")).toBe("instagram");
    expect(cleanSrc("<script>")).toBe("script");
    expect(cleanSrc("")).toBeNull();
    expect(cleanSrc("x".repeat(60))?.length).toBe(40);
  });
  it("confirm email carries the link", () => {
    const m = confirmEmail("https://polishosapp.com/waitlist?confirm=abc");
    expect(m.text).toContain("https://polishosapp.com/waitlist?confirm=abc");
    expect(m.html).toContain('href="https://polishosapp.com/waitlist?confirm=abc"');
  });
  it("CSV quotes commas and says yes/no for confirmed", () => {
    const csv = waitlistCsv([{ email: "a@b.co", role: "desk", techs: "5-10", src: "ig,story", confirmed_at: null, created_at: "2026-12-16T18:00:00Z" }]);
    expect(csv.split("\n")[1]).toBe('a@b.co,Front desk,5-10,"ig,story",no,2026-12-16,New,');
    const two = waitlistCsv([{ email: "a@b.co", role: "owner", techs: null, src: null, status: "demo", note: "Visit Fri, 2 PM", confirmed_at: "x", created_at: "2026-12-16T18:00:00Z" }]);
    expect(two.split("\n")[1]).toBe('a@b.co,Owner,,,yes,2026-12-16,Demo booked,"Visit Fri, 2 PM"');
  });
});

describe("new signup note", () => {
  it("goes to oliver@ by default, env can change or turn it off", () => {
    expect(notifyTo(undefined)).toBe(NOTIFY_TO_DEFAULT);
    expect(notifyTo("off")).toBeNull();
    expect(notifyTo("Team@PolishOSapp.com")).toBe("team@polishosapp.com");
  });
  it("names the email, role, source and escapes html", () => {
    const m = newSignupEmail({ email: "a<b>@x.com", role: "owner", src: "ig", adminLink: "https://polishosapp.com/admin/waitlist" });
    expect(m.subject).toContain("a<b>@x.com");
    expect(m.html).toContain("a&lt;b&gt;@x.com");
    expect(m.text).toContain("from ig");
  });
});

describe("status", () => {
  it("unknown or empty = New", () => {
    expect(statusOf(undefined).label).toBe("New");
    expect(statusOf("demo").label).toBe("Demo booked");
  });
});

describe("history lines", () => {
  it("says what changed in plain words", () => {
    expect(logLine({ kind: "status", value: "demo" })).toBe("Status → Demo booked");
    expect(logLine({ kind: "note", value: "Visit Friday" })).toBe("Visit Friday");
    expect(logLine({ kind: "removed", value: null })).toBe("Removed from the list");
  });
});
