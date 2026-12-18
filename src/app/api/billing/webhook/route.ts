// Stripe tells us about salon plans on OUR platform account (renewals, failed cards, cancels, portal changes)
// and text credit payments (payment_intent.succeeded / checkout.session.completed with metadata.kind = text_credit).
// Separate from the Connect webhook (/api/stripe/webhook): different Stripe endpoint + secret STRIPE_BILLING_WEBHOOK_SECRET.
// Each event saved once, then the salon's copy is refreshed from Stripe (so order of events never matters).
// Never 500 for a salon that isn't there (deleted, or an id from the other Stripe mode): saved without it, answered 200.
import type Stripe from "stripe";
import { verifyEvent } from "@/lib/server/webhooks";
import { asServer, getStripe, liveMode, testMode } from "@/lib/server/pay";
import { checkRefs, isGone, skipped } from "@/lib/stripe/webhookRefs";
import { salonOfCustomer, sync } from "@/lib/server/billing";
import { creditFromIntent } from "@/lib/server/textcredit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const st = getStripe(), db = asServer();
  if (!st || !db) return new Response("not configured", { status: 503 });
  // Signed with the Vercel env secret or the one Admin → System saved when it made this webhook.
  const ev = await verifyEvent(st, db, "billing", await req.text(), req.headers.get("stripe-signature") ?? "");
  if (!ev) return new Response("bad signature", { status: 400 });
  const obj = ev.data.object as { customer?: string | { id: string } | null; metadata?: Record<string, string> | null };
  const customer = typeof obj.customer === "string" ? obj.customer : obj.customer?.id;
  const named = obj.metadata?.salon_id ?? (await salonOfCustomer(db, customer));
  const refs = await checkRefs(db, named, null);
  if (refs.dbDown) return new Response("database busy", { status: 500 });
  const salonId = refs.salonId;
  const { error: dup } = await db.from("stripe_events").insert({ id: ev.id, salon_id: salonId, ticket_id: null, type: ev.type, payload: ev });
  if (dup && dup.code !== "23505") return new Response(dup.message, { status: 500 });
  if (ev.livemode !== liveMode()) return skipped(ev.livemode ? "live event, app in test mode" : "test event, app in live mode");
  if (refs.missing.length) return skipped("no salon for this event");
  try {
    // Text credit paid (one tap, auto add or Checkout): credit once, even if the owner closed the page.
    if (ev.type === "payment_intent.succeeded" && obj.metadata?.kind === "text_credit") {
      await creditFromIntent(db, st, ev.data.object as Stripe.PaymentIntent);
      return Response.json({ received: true });
    }
    if (ev.type === "checkout.session.completed" && obj.metadata?.kind === "text_credit") {
      const cs = ev.data.object as Stripe.Checkout.Session;
      if (cs.payment_status === "paid" && cs.payment_intent) await creditFromIntent(db, st, await st.paymentIntents.retrieve(typeof cs.payment_intent === "string" ? cs.payment_intent : cs.payment_intent.id));
      return Response.json({ received: true });
    }
    if (salonId && (ev.type.startsWith("customer.subscription.") || ev.type.startsWith("invoice.") || ev.type === "checkout.session.completed" || ev.type === "customer.updated" || ev.type === "payment_method.attached")) {
      await sync(db, st, salonId, testMode());
    }
  } catch (e) {
    if (isGone(e)) return skipped((e as Error).message);
    throw e;
  }
  return Response.json({ received: true });
}
