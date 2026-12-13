import { OG_SIZE, ogCard } from "@/lib/server/ogImage";
import { salonMeta, shortAddress } from "@/lib/server/salonMeta";

export const alt = "Book a visit";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ salon: string }> }) {
  const { salon } = await params;
  const m = await salonMeta(decodeURIComponent(salon).toLowerCase());
  return ogCard({ eyebrow: "Book online", title: m?.name ?? "Book a visit", line: shortAddress(m?.address ?? null) || undefined, pill: "Pick a time →" });
}
