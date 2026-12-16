import type { Metadata } from "next";
import TechActivity from "./TechActivity";

export const metadata: Metadata = { title: "Activity · PolishOS" };

export default function Page() { return <TechActivity />; }
