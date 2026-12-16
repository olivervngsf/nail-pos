"use client";
// A link that opens a detail page with the iPhone-style slide (src/lib/slideNav.ts). Cmd/Ctrl-click still opens a tab.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { slideGo } from "@/lib/slideNav";

export default function SlideLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  // Ask for the page as soon as a finger touches the row, so it's ready by the time the finger lifts.
  return <Link href={href} {...rest} onPointerDown={(e) => { rest.onPointerDown?.(e); router.prefetch(href); }} onClick={(e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    slideGo("in", () => router.push(href));
  }} />;
}
