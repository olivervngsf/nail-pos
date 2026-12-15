// A tech's own most-used services, kept on their phone (Design laws: Pareto + recognition over recall).
// Every time a tech adds a menu service from the ticket slip page, its count goes up by one here.
// The slip page shows the top 5 first, so the usual add-ons are one tap, no search.

export type TopCounts = Record<string, { n: number; at: number }>;

const KEY = (salon: string, me: string) => `nailpos.techTop.${salon}.${me}`;

/** Add one use of a service (pure). */
export function bump(c: TopCounts, serviceId: string, now = Date.now()): TopCounts {
  const was = c[serviceId];
  return { ...c, [serviceId]: { n: (was?.n ?? 0) + 1, at: now } };
}

/** The top `max` service ids that still exist on the menu: most used first, then most recent, then menu order. */
export function topIds(c: TopCounts, menuIds: string[], max = 5): string[] {
  const order = new Map(menuIds.map((id, i) => [id, i]));
  return Object.entries(c)
    .filter(([id, v]) => order.has(id) && v.n > 0)
    .sort(([a, x], [b, y]) => y.n - x.n || y.at - x.at || order.get(a)! - order.get(b)!)
    .slice(0, max)
    .map(([id]) => id);
}

export function readTop(salon: string, me: string): TopCounts {
  try { return JSON.parse(localStorage.getItem(KEY(salon, me)) ?? "{}") as TopCounts; } catch { return {}; }
}

export function saveUse(salon: string, me: string, serviceId: string): TopCounts {
  const next = bump(readTop(salon, me), serviceId);
  try { localStorage.setItem(KEY(salon, me), JSON.stringify(next)); } catch { /* private mode: skip */ }
  return next;
}
