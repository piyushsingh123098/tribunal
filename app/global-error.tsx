"use client";

/** When the layout itself breaks. None of the site's styles reach this page. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: "20vh 24px",
          minHeight: "60vh",
          background: "#070b17",
          color: "#f4f6fb",
          font: "20px/1.5 system-ui, sans-serif",
        }}
      >
        <title>Something went wrong, Tribunal</title>
        <h1 style={{ fontWeight: 500, letterSpacing: "-0.03em" }}>
          The court had to adjourn
        </h1>
        <p>Something went wrong while this page was being put together.</p>
        <button
          type="button"
          onClick={retry}
          style={{
            font: "inherit",
            padding: "12px 24px",
            border: 0,
            borderRadius: 999,
            background: "#fff",
            color: "#070b17",
            cursor: "pointer",
          }}
        >
          Try again
        </button>
        <p style={{ marginTop: "20vh", fontSize: 14, color: "#bccbea" }}>
          Educational research tool, not investment advice.
        </p>
      </body>
    </html>
  );
}
