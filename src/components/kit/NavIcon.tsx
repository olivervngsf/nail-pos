import type { ReactNode } from "react";

/** Menu icons with two looks (Oliver, Dec 15): outline when resting, FILLED for the page you are on.
 *  Both layers sit on top of each other; `.on` on the link crossfades outline → filled (kit.css `.ni`),
 *  so the change itself is the animation: one meaning = "you are here". Used by the desk left menu /
 *  phone bottom bar (kit `LeftMenu`) and the tech phone tabs (`TechTabs`), one set for every role.
 *  Fill layer: shapes in ink; small details are "cut out" in paper (`.ni-cut`). */
export type NavIconName = "today" | "calendar" | "checkout" | "clients" | "numbers" | "closeday" | "me" | "more" | "activity";

const P = "var(--paper)";
const ICONS: Record<NavIconName, { line: ReactNode; fill: ReactNode; sw?: number }> = {
  today: {
    line: <path d="M3 11l9-7 9 7v9H3z" />,
    fill: <><path d="M3 11l9-7 9 7v9H3z" fill="currentColor" /><rect className="ni-cut" x="10" y="14.25" width="4" height="5.75" rx=".6" fill={P} stroke="none" /></>,
  },
  calendar: {
    line: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    fill: <><rect x="3" y="5" width="18" height="16" rx="2" fill="currentColor" /><path d="M8 3v4M16 3v4" />
      <g className="ni-cut" fill={P} stroke="none"><rect x="6.5" y="12" width="3" height="2.6" rx=".6" /><rect x="10.5" y="12" width="3" height="2.6" rx=".6" /><rect x="14.5" y="12" width="3" height="2.6" rx=".6" /><rect x="6.5" y="16" width="3" height="2.6" rx=".6" /><rect x="10.5" y="16" width="3" height="2.6" rx=".6" /></g></>,
  },
  checkout: {
    line: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>,
    fill: <><rect x="2" y="6" width="20" height="12" rx="2" fill="currentColor" />
      <g className="ni-cut" fill={P} stroke="none"><circle cx="12" cy="12" r="2.6" /><circle cx="6" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></g></>,
  },
  clients: {
    line: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 010 7" /></>,
    fill: <><circle cx="9" cy="8" r="3.5" fill="currentColor" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5z" fill="currentColor" /><path d="M16 4.5a3.5 3.5 0 010 7M18 14.8c1.9.7 3 2.4 3.5 5.2" /></>,
  },
  numbers: {
    line: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
    fill: <><g fill="currentColor"><rect x="2.75" y="9.5" width="2.5" height="10.5" rx=".8" /><rect x="8.75" y="3.5" width="2.5" height="16.5" rx=".8" /><rect x="14.75" y="12.5" width="2.5" height="7.5" rx=".8" /></g><path d="M21 20H3" /></>,
  },
  closeday: {
    line: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
    fill: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" fill="currentColor" /><path className="ni-cut" d="M9 8h6M9 12h6" stroke={P} /></>,
  },
  me: {
    line: <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6" />,
    fill: <><circle cx="12" cy="8" r="4" fill="currentColor" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6z" fill="currentColor" /></>,
  },
  activity: {
    line: <><path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15z" /><path d="M10 21h4" /></>,
    fill: <><path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15z" fill="currentColor" /><path d="M10 21h4" /></>,
  },
  more: {
    line: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
    fill: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.25" />,
    sw: 2.5,
  },
};

export function NavIcon({ name, size = 22 }: { name: NavIconName; size?: number }) {
  const i = ICONS[name];
  const svg = (layer: "l" | "f") => (
    <svg className={`ni-${layer}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={i.sw ?? 1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{layer === "l" ? i.line : i.fill}</svg>
  );
  return <span className="ni" aria-hidden="true">{svg("l")}{svg("f")}</span>;
}
