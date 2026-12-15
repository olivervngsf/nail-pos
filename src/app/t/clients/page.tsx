import type { Metadata } from "next";
import { Suspense } from "react";
import TechClients from "./TechClients";

export const metadata: Metadata = { title: "My clients · PolishOS" };

export default function Page() { return <Suspense><TechClients /></Suspense>; }
