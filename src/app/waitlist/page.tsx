// Public waitlist one-pager (Dec 16, Oliver picked look 1+ "Clean · pain solved" from the review page
// https://claude.ai/artifact/B8NtgbvTXDDTnHv4XPSQZB). English only, no price, drawn cards only (no real app screens).
import type { Metadata } from "next";
import { Suspense } from "react";
import WaitlistPage from "./WaitlistPage";
import "./waitlist.css";

const description = "Fair turns, clear tips and a day that adds up. One app for the owner, the front desk and every tech. Join the waitlist.";
export const metadata: Metadata = {
  title: "PolishOS · The nail salon app, made by salon people",
  description,
  alternates: { canonical: "/waitlist" },
  openGraph: { title: "PolishOS · The nail salon app, made by salon people", description, url: "/waitlist" },
};

export default function Page() {
  return <Suspense><WaitlistPage /></Suspense>;
}
