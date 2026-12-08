import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 40,
          backgroundColor: "#455b43",
          color: "#fffaf2",
          fontFamily: "Arial, sans-serif",
          fontSize: 61,
          fontWeight: 800,
          letterSpacing: -6,
        }}
      >
        <span>SVAR</span>
      </div>
    ),
    size,
  );
}
