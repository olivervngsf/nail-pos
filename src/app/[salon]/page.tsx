import type { Metadata } from "next";
import { Suspense } from "react";
import BookPage from "./BookPage";
import { salonMeta, shortAddress } from "@/lib/server/salonMeta";

// The booking link gets shared by text + social: the preview card shows the salon's name, not a bare URL.
export async function generateMetadata({ params }: { params: Promise<{ salon: string }> }): Promise<Metadata> {
  const slug = decodeURIComponent((await params).salon).toLowerCase();
  const m = await salonMeta(slug);
  if (!m) return { title: "Book a visit · PolishOS" };
  const title = `Book at ${m.name}`;
  const description = `${shortAddress(m.address) ? `${shortAddress(m.address)} · ` : ""}Pick a service, a nail tech and a time. Takes a minute.`;
  return { title, description, alternates: { canonical: `/${m.slug}` }, openGraph: { title, description, url: `/${m.slug}`, siteName: "PolishOS", type: "website" }, twitter: { card: "summary_large_image", title, description } };
}

export default async function Page({ params }: { params: Promise<{ salon: string }> }) {
  const { salon } = await params;
  return <Suspense fallback={<div className="bw" aria-busy="true" />}><BookPage slug={decodeURIComponent(salon).toLowerCase()} /></Suspense>;
}
