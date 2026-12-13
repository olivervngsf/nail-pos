// Server-only: the salon facts a shared booking link shows (name + address) for meta tags + the preview image.
// Uses the public book_page RPC with the publishable key (same as the page itself), 2.5 s cap; null = unknown salon.
export type SalonMeta = { name: string; address: string | null; slug: string };

export async function salonMeta(slug: string): Promise<SalonMeta | null> {
  if (slug === "demo") return { name: "Test Nails", address: "1234 Story Rd, San Jose, CA", slug };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/book_page`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: slug }), signal: AbortSignal.timeout(2500), next: { revalidate: 600 },
    });
    if (!r.ok) return null;
    const p = (await r.json()) as { salon?: { name?: string; address?: string | null } } | null;
    return p?.salon?.name ? { name: p.salon.name, address: p.salon.address ?? null, slug } : null;
  } catch { return null; }
}

/** Short address for a preview line: street + city, no ZIP/state clutter. */
export const shortAddress = (a: string | null) => (a ? a.split(",").slice(0, 2).join(",").trim() : "");
