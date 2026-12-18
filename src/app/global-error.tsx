"use client";
// Last-resort screen when the whole app crashes. Sends the error to Sentry (if on), then offers one way back.
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "Inter, system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100svh", margin: 0, padding: 24, textAlign: "center", lineHeight: 1.5 }}>
        <main>
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#6b6b6b", margin: "0 0 20px" }}>We were told. Your saved work is still on this device.</p>
          <button type="button" onClick={() => location.reload()} style={{ minHeight: 44, padding: "0 20px", borderRadius: 10, border: 0, background: "#1d1d1f", color: "#fff", fontSize: 16, fontWeight: 600 }}>Reload</button>
        </main>
      </body>
    </html>
  );
}
