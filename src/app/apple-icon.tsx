import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for the iPhone. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#b45309", color: "#fff7ed", fontSize: 72, fontWeight: 800, letterSpacing: -4 }}>
        INV
      </div>
    ),
    size,
  );
}
