import type { ReactNode } from "react";
import TechAlerts from "./TechAlerts";

export default function TechLayout({ children }: { children: ReactNode }) {
  return <>{children}<TechAlerts /></>;
}
