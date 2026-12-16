"use client";
// New booking / moved / cancelled alerts on the tech phone, mounted ONCE for every /t page (Dec 16, Oliver: "the
// notification took a while, the info was up to date right away"). Before, each tab page mounted its own copy: the
// in-chair ticket page and the Book steps had none (the alert waited until the tech went back to a tab), and every
// page change closed the salon's live channel and opened a new one. Now it lives in the /t layout and stays put.
import { usePathname } from "next/navigation";
import TechNews from "./TechNews";
import { useTechMe } from "./tech";

function Alerts() {
  const { me } = useTechMe({ quiet: true });
  return me ? <TechNews me={me} /> : null;
}

export default function TechAlerts() {
  const path = usePathname();
  // PIN link + QR clock-in are opened by people who may not be signed in yet: no alerts there.
  if (path.startsWith("/t/pin") || path.startsWith("/t/clock")) return null;
  return <Alerts />;
}
