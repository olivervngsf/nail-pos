import type { Metadata } from "next";
import { Suspense } from "react";
import TodayDesk from "../today/TodayDesk";

export const metadata: Metadata = { title: "Front desk · PolishOS" };

export default function Page() {
  return <Suspense fallback={<div className="app" aria-busy="true" />}><TodayDesk /></Suspense>;
}
