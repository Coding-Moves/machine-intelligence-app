"use client";

import { useState } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const [retrying, setRetrying] = useState(false);
  const digest =
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <html lang="en">
      <body
        style={{
          minHeight: "100vh",
          margin: 0,
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#f9f7f1",
          color: "#18352e",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <style>{`
          .mi-global-error-button {
            box-shadow: 0 3px 0 #245b47;
            transition:
              transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1),
              box-shadow 150ms ease;
          }
          .mi-global-error-button:hover:not(:disabled) {
            transform: translateY(-1px);
            box-shadow: 0 4px 0 #245b47, 0 8px 16px rgb(24 53 46 / 12%);
          }
          .mi-global-error-button:active:not(:disabled) {
            transform: translateY(2px);
            box-shadow: 0 1px 0 #245b47;
          }
          .mi-global-error-button:focus-visible {
            outline: 3px solid #f2c46e;
            outline-offset: 3px;
          }
          @media (prefers-reduced-motion: reduce) {
            .mi-global-error-button,
            .mi-global-error-button:hover,
            .mi-global-error-button:active {
              transform: none;
              transition-duration: 0.01ms;
            }
            .mi-global-error-button:hover:not(:disabled) {
              box-shadow: 0 4px 0 #245b47, 0 8px 16px rgb(24 53 46 / 12%);
            }
            .mi-global-error-button:active:not(:disabled) {
              box-shadow: 0 1px 0 #245b47;
            }
          }
        `}</style>
        <main
          role="alert"
          style={{
            maxWidth: "620px",
            padding: "36px",
            border: "1px solid #dbe1d6",
            borderRadius: "16px",
            background: "white",
          }}
        >
          <p
            style={{
              color: "#347763",
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            Temporary error
          </p>
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: "42px" }}>
            The magazine couldn’t open.
          </h1>
          <p style={{ lineHeight: 1.7 }}>
            A temporary problem interrupted the page. Try again, or return to
            the magazine home page.
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "24px",
            }}
          >
            <button
              className="mi-global-error-button"
              style={{
                minHeight: "44px",
                border: 0,
                borderRadius: "999px",
                padding: "0 20px",
                background: "#347763",
                color: "white",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "9px",
              }}
              disabled={retrying}
              aria-busy={retrying}
              onClick={() => {
                setRetrying(true);
                retry();
                window.setTimeout(() => setRetrying(false), 1500);
              }}
            >
              <span aria-live="polite">
                {retrying ? "Trying again…" : "Try again"}
              </span>
            </button>
            <Link
              href="/"
              style={{
                display: "inline-flex",
                minHeight: "44px",
                alignItems: "center",
                border: "1px solid #dbe1d6",
                borderRadius: "999px",
                padding: "0 20px",
                color: "#18352e",
                fontSize: "14px",
                fontWeight: 600,
              }}
            >
              Return to magazine
            </Link>
          </div>
          {digest ? (
            <p
              style={{
                marginTop: "24px",
                borderTop: "1px solid #dbe1d6",
                paddingTop: "16px",
                fontSize: "12px",
                color: "#587067",
              }}
            >
              Reference code: <code>{digest}</code>
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
