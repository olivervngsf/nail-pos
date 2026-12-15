import { OG_SIZE, ogCard } from "@/lib/server/ogImage";

export const alt = "PolishOS: the POS for nail salons";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard({ eyebrow: "PolishOS", title: "The POS for nail salons", line: "Fair pay for techs. Simple checkout." });
}
