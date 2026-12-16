/**
 * 카카오톡 및 SNS(인스타그램·스레드·DM·유튜브·라인·네이버·틱톡) 인앱 브라우저 감지,
 * 외부 브라우저 전환 URL 생성 및 6자리 인증번호(OTP) 보조 유틸리티
 */

const PENDING_OTP_STORAGE_KEY = "dalto_pending_otp_v1";

export type InAppBrowserKind =
  | "kakaotalk"
  | "instagram"
  | "threads"
  | "facebook"
  | "line"
  | "naver"
  | "tiktok"
  | "youtube";

export type MobilePlatform = "android" | "ios" | "other";

export interface InAppBrowserInfo {
  kind: InAppBrowserKind;
  label: string;
  platform: MobilePlatform;
  canAutoRedirect: boolean;
}

export interface PendingOtpState {
  phone: string;
  phoneMasked?: string;
  channelLabel: string;
  expiresAtMs: number;
  cooldownUntilMs: number;
}

function detectMobilePlatform(ua: string): MobilePlatform {
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "other";
}

/**
 * User-Agent에서 카카오톡 및 주요 SNS 인앱 브라우저 여부를 판별합니다.
 */
export function detectInAppBrowser(
  userAgent?: string | null
): InAppBrowserInfo | null {
  const ua =
    typeof userAgent === "string"
      ? userAgent
      : typeof navigator !== "undefined"
        ? navigator.userAgent
        : "";
  if (!ua) return null;

  const platform = detectMobilePlatform(ua);

  if (/KAKAOTALK/i.test(ua)) {
    return {
      kind: "kakaotalk",
      label: "카카오톡",
      platform,
      canAutoRedirect: true,
    };
  }
  if (/Barcelona/i.test(ua)) {
    return {
      kind: "threads",
      label: "스레드",
      platform,
      canAutoRedirect: platform === "android",
    };
  }
  if (/Instagram/i.test(ua)) {
    return {
      kind: "instagram",
      label: "인스타그램",
      platform,
      canAutoRedirect: platform === "android",
    };
  }
  if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) {
    return {
      kind: "facebook",
      label: "페이스북·DM",
      platform,
      canAutoRedirect: platform === "android",
    };
  }
  if (/Line\//i.test(ua)) {
    return {
      kind: "line",
      label: "라인",
      platform,
      canAutoRedirect: true,
    };
  }
  if (/NAVER\(/i.test(ua) || /\bNAVER\b/i.test(ua)) {
    return {
      kind: "naver",
      label: "네이버 앱",
      platform,
      canAutoRedirect: platform === "android",
    };
  }
  if (/BytedanceWebview|musical_ly|TikTok|trill/i.test(ua)) {
    return {
      kind: "tiktok",
      label: "틱톡",
      platform,
      canAutoRedirect: platform === "android",
    };
  }
  if (/YouTube/i.test(ua)) {
    return {
      kind: "youtube",
      label: "유튜브",
      platform,
      canAutoRedirect: platform === "android",
    };
  }

  return null;
}

/**
 * User-Agent가 카카오톡 인앱 브라우저인지 판별합니다.
 */
export function isKakaoTalkInAppBrowser(userAgent?: string | null): boolean {
  return detectInAppBrowser(userAgent)?.kind === "kakaotalk";
}

/**
 * 카카오톡 공식 외부 브라우저 전환 스킴 URL을 생성합니다.
 * Android(삼성 인터넷·크롬) 및 iOS(사파리) 모두 지원합니다.
 */
export function buildKakaoExternalBrowserUrl(targetUrl: string): string | null {
  const trimmed = targetUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(trimmed)}`;
}

/**
 * 인앱 브라우저 종류·OS에 맞는 외부 브라우저 전환 URL을 생성합니다.
 * - 카카오톡 (Android/iOS): kakaotalk://web/openExternal?url=...
 * - 라인 (Android/iOS): ?openExternalBrowser=1
 * - 인스타·스레드·DM·유튜브·네이버·틱톡 (Android): intent://...#Intent;scheme=https;package=com.android.chrome;...
 * - 인스타·스레드·DM·유튜브 등 (iOS): OS 정책상 자동 강제 전환 불가 -> null 반환 (안내 배너 표시)
 */
export function buildExternalBrowserUrl(
  targetUrl: string,
  info: InAppBrowserInfo
): string | null {
  const trimmed = targetUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  if (info.kind === "kakaotalk") {
    return buildKakaoExternalBrowserUrl(trimmed);
  }

  if (info.kind === "line") {
    try {
      const parsed = new URL(trimmed);
      if (parsed.searchParams.get("openExternalBrowser") === "1") {
        return null;
      }
      parsed.searchParams.set("openExternalBrowser", "1");
      return parsed.toString();
    } catch {
      return null;
    }
  }

  if (info.platform === "android") {
    try {
      const parsed = new URL(trimmed);
      const scheme = parsed.protocol.replace(":", "");
      const hostAndPath = trimmed.replace(/^https?:\/\//i, "");
      return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(trimmed)};end`;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * 붙여넣기·클립보드·SMS 문자열에서 6자리 숫자 인증번호를 안전하게 추출합니다.
 * 예: "[달토사주] 인증번호 [482910] (3분 유효)" -> "482910"
 */
export function extractSixDigitOtp(raw: string): string {
  if (!raw) return "";
  // 1) 대괄호/공백/기호로 구분된 독립 6자리 숫자 우선 매칭 (전화번호 앞자리 등 오매칭 방지)
  const boundaryMatch = raw.match(/(?<!\d)(\d{6})(?!\d)/);
  if (boundaryMatch?.[1]) {
    return boundaryMatch[1];
  }
  // 2) 일반 입력(하이픈·공백 포함 등)은 숫자만 추출하여 최대 6자리 반환
  return raw.replace(/\D/g, "").slice(0, 6);
}

/**
 * 진행 중인 OTP 요청 상태(전화번호·만료시각·채널)만 localStorage에 임시 저장합니다.
 * 보안 원칙: 6자리 인증번호 원문은 절대 저장하지 않습니다.
 */
export function savePendingOtpState(state: PendingOtpState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_OTP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function loadPendingOtpState(nowMs = Date.now()): PendingOtpState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_OTP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingOtpState>;
    if (
      typeof parsed.phone !== "string" ||
      !parsed.phone ||
      typeof parsed.expiresAtMs !== "number" ||
      parsed.expiresAtMs <= nowMs
    ) {
      window.localStorage.removeItem(PENDING_OTP_STORAGE_KEY);
      return null;
    }
    return {
      phone: parsed.phone,
      phoneMasked:
        typeof parsed.phoneMasked === "string" ? parsed.phoneMasked : undefined,
      channelLabel:
        typeof parsed.channelLabel === "string" && parsed.channelLabel
          ? parsed.channelLabel
          : "카카오 알림톡/문자",
      expiresAtMs: parsed.expiresAtMs,
      cooldownUntilMs:
        typeof parsed.cooldownUntilMs === "number" ? parsed.cooldownUntilMs : 0,
    };
  } catch {
    return null;
  }
}

export function clearPendingOtpState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_OTP_STORAGE_KEY);
  } catch {
    // ignore
  }
}
