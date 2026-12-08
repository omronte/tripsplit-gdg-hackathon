"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui",
          background: "#fff6e9",
          color: "#111",
          display: "grid",
          placeItems: "center",
          minHeight: "100vh",
          margin: 0,
        }}
      >
        <div style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ fontWeight: 600 }}>Your trip data is safe. Please try again.</p>
          <button
            onClick={reset}
            style={{
              marginTop: 12,
              padding: "10px 20px",
              borderRadius: 999,
              border: "2px solid #111",
              background: "#ff7a1a",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
