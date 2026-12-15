import type { Metadata } from "next";
import TicketScreen from "./TicketScreen";

export const metadata: Metadata = { title: "Ticket · PolishOS" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pay?: string; from?: string; d?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  // ?pay=1 = "Charge" tapped on the Checkout list: open straight on How to pay.
  // ?from= = the page that opened this ticket (F3: Back goes where I came from).
  const from = new URLSearchParams();
  if (sp.from) from.set("from", sp.from);
  if (sp.d) from.set("d", sp.d);
  return <TicketScreen id={id} pay={sp.pay !== undefined} from={from.toString()} />;
}
