// One look for every link preview image (1200×630): soft surface, ink title, jade "Book online" pill.
// Inter is loaded from Google Fonts for just the letters used (Vietnamese accents too); falls back to the built-in font.
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

async function inter(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@600&text=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(2500) })).text();
    const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    return src ? await (await fetch(src, { signal: AbortSignal.timeout(2500) })).arrayBuffer() : null;
  } catch { return null; }
}

export async function ogCard({ eyebrow, title, line, pill }: { eyebrow: string; title: string; line?: string; pill?: string }) {
  const font = await inter(`${eyebrow}${title}${line ?? ""}${pill ?? ""}PolishOS`);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#F6F6F8", color: "#16161A", fontFamily: font ? "Inter" : undefined }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, color: "#5E5E66" }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#16161A", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>P</div>
          {eyebrow}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: title.length > 26 ? 76 : 92, lineHeight: 1.05, letterSpacing: -2 }}>{title}</div>
          {line ? <div style={{ fontSize: 36, color: "#5E5E66" }}>{line}</div> : null}
        </div>
        {pill ? <div style={{ display: "flex" }}><div style={{ display: "flex", padding: "16px 30px", borderRadius: 999, background: "#2F9E44", color: "#fff", fontSize: 32 }}>{pill}</div></div> : <div style={{ display: "flex" }} />}
      </div>
    ),
    { ...OG_SIZE, fonts: font ? [{ name: "Inter", data: font, weight: 600, style: "normal" }] : undefined },
  );
}
