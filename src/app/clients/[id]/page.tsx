import type { Metadata } from "next";
import ClientPage from "./ClientPage";

export const metadata: Metadata = { title: "Client · PolishOS" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClientPage id={id} />;
}
