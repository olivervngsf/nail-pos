import type { Metadata } from "next";
import { Suspense } from "react";
import TodayDesk from "./TodayDesk";

export const metadata: Metadata = { title: "Today · PolishOS" };

export default function Page() {
  return <Suspense fallback={<div className="app" aria-busy="true" />}><TodayDesk /></Suspense>;
}
