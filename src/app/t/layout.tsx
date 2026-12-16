import type { ReactNode } from "react";
import TechAlerts from "./TechAlerts";
import { TechDock } from "./tech";

/** The tab bar lives here, not in each page, so switching tabs never rebuilds it (Dec 16). */
export default function TechLayout({ children }: { children: ReactNode }) {
  return <>{children}<TechDock /><TechAlerts /></>;
}
