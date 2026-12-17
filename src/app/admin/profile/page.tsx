import type { Metadata } from "next";
import AdminProfile from "./AdminProfile";

export const metadata: Metadata = { title: "Profile · Admin · PolishOS" };

export default function Page() { return <AdminProfile />; }
