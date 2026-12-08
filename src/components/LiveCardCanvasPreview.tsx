"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LockClockOverlay, type CardPreviewRatio } from "@/components/CardFramePreviews";
import type { CardVariant } from "@/lib/card-collection";
import type { LuckyFrameId, SajuFrameId } from "@/lib/card-frames";
import type { SajuReport, TodayFortuneReport } from "@/lib/saju-types";

export interface LiveCardCanvasPreviewProps {
  kind: "today" | "saju";
  ratio: CardPreviewRatio;
  variant: CardVariant;
  report: SajuReport;
  liveToday: TodayFortuneReport;
  luckyFrame: LuckyFrameId;
  sajuFrame: SajuFrameId;
  variantId: number;
  imageSrc: string;
  showLockClock?: boolean;
  todayDateShort: string;
  altLabel: string;
  fallback: ReactNode;
}

function resolveClockOverlayStyle(
  kind: "today" | "saju",
  luckyFrame: LuckyFrameId,
  sajuFrame: SajuFrameId
): { topClass: string; tone: "light" | "dark" } {
  if (kind === "today") {
    switch (luckyFrame) {
      case "letter":
        return { topClass: "top-[56px]", tone: "dark" };
      case "receipt":
        return { topClass: "top-[68px]", tone: "dark" };
      case "wishcore":
        return { topClass: "top-[48px]", tone: "dark" };
      default:
        return { topClass: "top-[44px]", tone: "light" };
    }
  }
  switch (sajuFrame) {
    case "dreamCover":
      return { topClass: "top-[44px]", tone: "light" };
    case "passport":
      return { topClass: "top-[62px]", tone: "dark" };
    case "opalHidden":
      return { topClass: "top-[48px]", tone: "dark" };
    default:
      return { topClass: "top-[58px]", tone: "dark" };
  }
}

/**
 * Renders the exact 1080x1920 / 1080x1350 Dalto card canvas directly in the studio preview
 * so the on-screen preview and the saved PNG are guaranteed 100% pixel-for-pixel identical.
 */
export function LiveCardCanvasPreview({
  kind,
  ratio,
  variant,
  report,
  liveToday,
  luckyFrame,
  sajuFrame,
  variantId,
  imageSrc,
  showLockClock = false,
  todayDateShort,
  altLabel,
  fallback,
}: LiveCardCanvasPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderSeqRef = useRef(0);
  const [renderedRatio, setRenderedRatio] = useState<CardPreviewRatio | null>(
    null
  );
  const canvasReady = renderedRatio === ratio;

  const is916 = ratio === "9:16";
  const shellSize = is916
    ? "w-full max-w-[300px] aspect-[9/16]"
    : "w-full max-w-[340px] aspect-[4/5]";

  const clockStyle = resolveClockOverlayStyle(kind, luckyFrame, sajuFrame);

  useEffect(() => {
    let cancelled = false;
    const seq = ++renderSeqRef.current;

    const paint = async () => {
      try {
        const { renderDaltoCardToCanvas } = await import(
          "@/lib/card-canvas-renderer"
        );
        if (cancelled || seq !== renderSeqRef.current) return;

        // Draw onto an offscreen canvas first so rapid switches never flash blank
        const offscreen = document.createElement("canvas");
        await renderDaltoCardToCanvas(offscreen, {
          kind,
          ratio,
          variant,
          report,
          liveToday,
          imageSrc,
          isStemScene: true,
          luckyFrame,
          sajuFrame,
          variantId,
        });

        if (cancelled || seq !== renderSeqRef.current) return;
        const target = canvasRef.current;
        if (!target) return;

        if (target.width !== offscreen.width) target.width = offscreen.width;
        if (target.height !== offscreen.height) target.height = offscreen.height;
        const tctx = target.getContext("2d");
        if (!tctx) return;
        tctx.clearRect(0, 0, target.width, target.height);
        tctx.drawImage(offscreen, 0, 0);
        setRenderedRatio(ratio);
      } catch {
        // Keep fallback DOM preview visible if canvas rendering fails
      }
    };

    void paint();
    return () => {
      cancelled = true;
    };
  }, [kind, ratio, variant, report, liveToday, luckyFrame, sajuFrame, variantId, imageSrc]);

  return (
    <div
      className={`${shellSize} relative select-none transition-all duration-300`}
      data-wysiwyg-card-preview="canvas"
      data-wysiwyg-ready={canvasReady ? "true" : "false"}
    >
      {!canvasReady && (
        <div className="w-full h-full">{fallback}</div>
      )}

      <canvas
        ref={canvasRef}
        role="img"
        aria-label={altLabel}
        className={`w-full h-full block pointer-events-none select-none drop-shadow-[0_20px_38px_rgba(78,58,143,0.22)] transition-opacity duration-200 ${
          canvasReady
            ? "opacity-100 relative z-10"
            : "opacity-0 absolute inset-0 pointer-events-none"
        }`}
      />

      {is916 && showLockClock && (
        <LockClockOverlay
          dateText={todayDateShort}
          topClass={clockStyle.topClass}
          tone={clockStyle.tone}
        />
      )}
    </div>
  );
}
