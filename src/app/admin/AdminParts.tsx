"use client";
// Founder Admin · shared pieces (Dec 17, Oliver: "make sure these are reused components"). Every admin page builds from
// these + kit ListCard / ListRow / StatusIcon, never a hand-made pill, tile or row.
// - AdminTile = one number tile (label · big number · grey line), a link when it opens a list. Home "Our money" + System.
// - StatusWord = StatusIcon + one word (never colour alone). Checks, webhooks, the top-bar summary.
import Link from "next/link";
import type { ReactNode } from "react";
import StatusIcon from "@/components/StatusIcon";
import type { Tone } from "@/lib/admin/signals";

export function AdminTile({ label, value, sub, tone, href, testId }: {
  label: string; value: ReactNode; sub?: ReactNode; tone?: "warn" | "bad"; href?: string; testId?: string;
}) {
  const body = (<><span className="cap">{label}</span><b className="num" data-count>{value}</b>{sub && <span className="cap">{sub}</span>}</>);
  const cls = `ad-mtile${tone ? ` ${tone}` : ""}`;
  return href
    ? <Link href={href} className={cls} data-testid={testId}>{body}</Link>
    : <div className={cls} data-testid={testId}>{body}</div>;
}

export function StatusWord({ tone, children, testId }: { tone: Tone; children: ReactNode; testId?: string }) {
  return <span className={`ad-sw is-${tone}`} data-testid={testId}><StatusIcon tone={tone} size={16} />{children}</span>;
}
