import type { Metadata } from "next";
import AdminWaitlist from "./AdminWaitlist";

export const metadata: Metadata = { title: "Waitlist · Admin · PolishOS" };

export default function Page() { return <AdminWaitlist />; }
