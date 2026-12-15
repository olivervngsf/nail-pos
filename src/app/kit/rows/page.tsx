import type { Metadata } from "next";
import RowsBoard from "./RowsBoard";

export const metadata: Metadata = { title: "List rows · Design kit · PolishOS" };

export default function Page() {
  return <RowsBoard />;
}
