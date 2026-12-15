import { connection, NextRequest, NextResponse } from "next/server";
import {
  DALTO_CARD_API_VERSION,
  VALID_DALTO_LUCKY_FRAMES,
  VALID_DALTO_SAJU_FRAMES,
  getDaltoCardApiRevision,
  hasPotentialDaltoCardPii,
  resolveDaltoCardApiPayload,
} from "@/lib/dalto-card-api-specs";
import { renderDaltoCardJpeg } from "@/lib/dalto-card-server-renderer";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";

export const maxDuration = 60;

const VALID_KINDS = new Set(["today_card", "saju_card", "lucky", "today", "saju"]);
const VALID_RATIOS = new Set(["4:5", "9:16"]);

export async function GET(req: NextRequest) {
  await connection();

  const ip = getClientIpFromRequest(req);
  const rateCheck = checkRateLimit(`cards_render_ip:${ip}`, {
    max: 90,
    windowMs: 60 * 1000,
  });
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "카드 이미지 생성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      {
        status: 429,
        headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
      }
    );
  }

  const sp = req.nextUrl.searchParams;
  const rawKind = sp.get("kind");
  const rawRatio = sp.get("ratio");
  const rawFrame = sp.get("frame");
  const rawHeadline = sp.get("headline");
  const rawDescription = sp.get("description");
  const rawRecipient = sp.get("recipientName");

  if (rawKind && !VALID_KINDS.has(rawKind.trim().toLowerCase())) {
    return NextResponse.json(
      { error: "지원하지 않는 kind 값입니다. today_card 또는 saju_card를 사용하세요." },
      { status: 400 }
    );
  }
  if (rawRatio && !VALID_RATIOS.has(rawRatio.trim())) {
    return NextResponse.json(
      { error: "지원하지 않는 ratio 값입니다. 4:5 또는 9:16만 지원합니다." },
      { status: 400 }
    );
  }
  if (
    rawFrame &&
    rawFrame.trim() !== "auto" &&
    !VALID_DALTO_LUCKY_FRAMES.has(rawFrame.trim()) &&
    !VALID_DALTO_SAJU_FRAMES.has(rawFrame.trim())
  ) {
    return NextResponse.json(
      {
        error:
          "지원하지 않는 frame 값입니다. aurora|letter|receipt|wishcore|personalColor|dreamCover|passport|opalHidden|auto 중 하나를 사용하세요.",
      },
      { status: 400 }
    );
  }

  if (hasPotentialDaltoCardPii([rawHeadline, rawDescription, rawRecipient])) {
    return NextResponse.json(
      { error: "보안 정책상 카드 이미지에 개인정보를 포함할 수 없습니다." },
      { status: 400 }
    );
  }

  const payload = resolveDaltoCardApiPayload({
    kind: rawKind,
    frame: rawFrame === "auto" ? null : rawFrame,
    ratio: rawRatio,
    rankKey: sp.get("rankKey"),
    rank: sp.get("rank"),
    score: sp.get("score"),
    stemKey: sp.get("stemKey"),
    variant: sp.get("variant"),
    dateKst: sp.get("dateKst"),
    assetPath: sp.get("assetPath"),
    headline: rawHeadline,
    description: rawDescription,
    recipientName: rawRecipient,
  });

  try {
    const jpegBuf = await renderDaltoCardJpeg(payload, {
      requestUrl: req.url,
      quality: 90,
    });

    const isDynamicToday = payload.kind === "today_card" && !sp.get("dateKst");
    const cacheControl = isDynamicToday
      ? "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400"
      : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

    const revision = getDaltoCardApiRevision();

    return new Response(new Uint8Array(jpegBuf), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpegBuf.byteLength),
        "Cache-Control": cacheControl,
        "Content-Disposition": `inline; filename="dalto-${payload.kind}-${payload.frame}-${payload.ratio.replace(":", "x")}.jpg"`,
        "X-Saju-Card-Version": DALTO_CARD_API_VERSION,
        "X-Saju-Card-Revision": revision,
        "X-Saju-Card-Kind": payload.kind,
        "X-Saju-Card-Frame": payload.frame,
        "X-Saju-Card-Ratio": payload.ratio,
      },
    });
  } catch (error) {
    console.error("[API /cards/render] render error:", error);
    return NextResponse.json(
      { error: "달토사주 카드 이미지를 생성하는 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
