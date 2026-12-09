"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background:
            "linear-gradient(180deg, #fdf7f2 0%, #f8f1fb 50%, #fff9f3 100%)",
          color: "#261e3c",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            background: "rgba(255, 252, 249, 0.92)",
            border: "1px solid #e9dff2",
            borderRadius: "28px",
            padding: "32px 24px",
            textAlign: "center",
            boxShadow: "0 24px 60px rgba(42, 29, 79, 0.14)",
          }}
        >
          <div style={{ fontSize: "36px", marginBottom: "12px" }}>🐇</div>
          <h1
            style={{
              fontSize: "20px",
              fontWeight: 900,
              margin: "0 0 10px 0",
              color: "#261e3c",
            }}
          >
            잠시 연결이 흔들렸어요
          </h1>
          <p
            style={{
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#4c435e",
              margin: "0 0 22px 0",
              wordBreak: "keep-all",
            }}
          >
            일시적인 오류가 발생했습니다. 보유 당근과 결제 내역은 안전하게
            보관되어 있으니 아래 버튼으로 다시 접속해 주세요.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                width: "100%",
                padding: "14px 18px",
                borderRadius: "16px",
                border: "none",
                background:
                  "linear-gradient(90deg, #4e3a8f 0%, #6d42c7 50%, #b54872 100%)",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              다시 시도하기
            </button>
            <Link
              href="/"
              style={{
                display: "block",
                width: "100%",
                boxSizing: "border-box",
                padding: "12px 16px",
                borderRadius: "14px",
                border: "1px solid #e9dff2",
                background: "#ffffff",
                color: "#4e3a8f",
                fontSize: "13px",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              달토사주 홈으로 이동
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
