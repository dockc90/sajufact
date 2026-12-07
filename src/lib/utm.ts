import type { NextRequest } from "next/server";

export const UTM_STORAGE_KEY = "daltosaju_utm_attribution_v1";
export const UTM_COOKIE_NAME = "dalto_utm";
export const UTM_TTL_DAYS = 7;
export const UTM_TTL_MS = UTM_TTL_DAYS * 24 * 60 * 60 * 1000;
export const UTM_TTL_SECONDS = UTM_TTL_DAYS * 24 * 60 * 60;

export interface UtmAttribution {
  utm_source: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  landing_path?: string;
  referrer?: string;
  captured_at: string;
  expires_at: string;
}

export interface UtmDbFields {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
}

/**
 * 달토사주 표준 7대 오가닉 콘텐츠 필라(Content Pillar) 한글 매핑
 * - Project Postflow 및 /admin UTM 성과 대시보드 단일 진실 원천(SSOT)
 */
export const DALTO_PILLAR_META: Record<
  string,
  { dayKo: string; label: string; defaultStart: string }
> = {
  mon_990_unboxing: {
    dayKo: "월",
    label: "월 · 990원 가성비 언박싱 & 2027 전환점",
    defaultStart: "newyear2027",
  },
  tue_10stems_card: {
    dayKo: "화",
    label: "화 · 10천간 자연물상 & 9:16 잠금화면",
    defaultStart: "lifetime",
  },
  wed_joseon_rank: {
    dayKo: "수",
    label: "수 · 오늘 일진 & 조선 20계급 신분 뽑기",
    defaultStart: "today",
  },
  thu_4persona_vs: {
    dayKo: "목",
    label: "목 · 4인 4색 달토 상담실 비교 & 무료 수다권",
    defaultStart: "chat",
  },
  fri_compat_destiny: {
    dayKo: "금",
    label: "금 · 불금 오행 궁합 & 운명의 상대 몽타주",
    defaultStart: "compat",
  },
  sat_hidden_collection: {
    dayKo: "토",
    label: "토 · 360종 히든 카드 도감 & 택일·시험운",
    defaultStart: "exam",
  },
  sun_23kst_healer: {
    dayKo: "일",
    label: "일 · 밤 11시 자시 리셋 & 힐러 달토 위로",
    defaultStart: "today",
  },
};

export function getDaltoPillarLabel(campaign?: string | null): string {
  if (!campaign) return "(미분류)";
  return DALTO_PILLAR_META[campaign]?.label ?? campaign;
}

function cleanStr(
  val: unknown,
  maxLen: number,
  lowercase = false
): string | undefined {
  if (typeof val !== "string") return undefined;
  const cleaned = val
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
  if (!cleaned) return undefined;
  return lowercase ? cleaned.toLowerCase() : cleaned;
}

export function sanitizeUtmPayload(
  raw: unknown
): UtmAttribution | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const utm_source = cleanStr(obj.utm_source ?? obj.utmSource, 80, true);
  const utm_medium = cleanStr(obj.utm_medium ?? obj.utmMedium, 80, true);
  const utm_campaign = cleanStr(obj.utm_campaign ?? obj.utmCampaign, 120, false);
  const utm_content = cleanStr(obj.utm_content ?? obj.utmContent, 120, false);
  const utm_term = cleanStr(obj.utm_term ?? obj.utmTerm, 120, false);

  if (!utm_source && !utm_medium && !utm_campaign && !utm_content) {
    return null;
  }

  const now = Date.now();
  const capturedAtRaw = cleanStr(obj.captured_at ?? obj.capturedAt, 40);
  const expiresAtRaw = cleanStr(obj.expires_at ?? obj.expiresAt, 40);

  if (expiresAtRaw) {
    const expMs = Date.parse(expiresAtRaw);
    if (Number.isFinite(expMs) && expMs < now) {
      return null;
    }
  }

  const captured_at =
    capturedAtRaw && Number.isFinite(Date.parse(capturedAtRaw))
      ? capturedAtRaw
      : new Date(now).toISOString();
  const expires_at =
    expiresAtRaw && Number.isFinite(Date.parse(expiresAtRaw))
      ? expiresAtRaw
      : new Date(now + UTM_TTL_MS).toISOString();

  return {
    utm_source: utm_source || "direct",
    ...(utm_medium ? { utm_medium } : {}),
    ...(utm_campaign ? { utm_campaign } : {}),
    ...(utm_content ? { utm_content } : {}),
    ...(utm_term ? { utm_term } : {}),
    ...(cleanStr(obj.landing_path ?? obj.landingPath, 200)
      ? { landing_path: cleanStr(obj.landing_path ?? obj.landingPath, 200) }
      : {}),
    ...(cleanStr(obj.referrer, 300)
      ? { referrer: cleanStr(obj.referrer, 300) }
      : {}),
    captured_at,
    expires_at,
  };
}

export function toUtmDbFields(utm: UtmAttribution | null): UtmDbFields {
  return {
    utm_source: utm?.utm_source ?? null,
    utm_medium: utm?.utm_medium ?? null,
    utm_campaign: utm?.utm_campaign ?? null,
    utm_content: utm?.utm_content ?? null,
    utm_term: utm?.utm_term ?? null,
  };
}

function readCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const pairs = document.cookie ? document.cookie.split("; ") : [];
  const prefix = `${name}=`;
  for (const pair of pairs) {
    if (pair.startsWith(prefix)) {
      return pair.slice(prefix.length);
    }
  }
  return null;
}

function writeUtmCookie(utm: UtmAttribution): void {
  if (typeof document === "undefined") return;
  try {
    const compact = {
      utm_source: utm.utm_source,
      ...(utm.utm_medium ? { utm_medium: utm.utm_medium } : {}),
      ...(utm.utm_campaign ? { utm_campaign: utm.utm_campaign } : {}),
      ...(utm.utm_content ? { utm_content: utm.utm_content } : {}),
      ...(utm.utm_term ? { utm_term: utm.utm_term } : {}),
      captured_at: utm.captured_at,
      expires_at: utm.expires_at,
    };
    const encoded = encodeURIComponent(JSON.stringify(compact));
    const secure =
      typeof window !== "undefined" && window.location.protocol === "https:"
        ? "; Secure"
        : "";
    document.cookie = `${UTM_COOKIE_NAME}=${encoded}; Max-Age=${UTM_TTL_SECONDS}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie write errors
  }
}

export function getStoredUtm(): UtmAttribution | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(UTM_STORAGE_KEY);
    if (raw) {
      const parsed = sanitizeUtmPayload(JSON.parse(raw));
      if (parsed) return parsed;
      window.localStorage.removeItem(UTM_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }

  try {
    const cookieRaw = readCookieValue(UTM_COOKIE_NAME);
    if (cookieRaw) {
      const parsed = sanitizeUtmPayload(JSON.parse(decodeURIComponent(cookieRaw)));
      if (parsed) return parsed;
    }
  } catch {
    // ignore cookie parse errors
  }

  return null;
}

/**
 * URL 쿼리스트링의 UTM 파라미터를 7일간 localStorage + Cookie(dalto_utm)에 보존합니다.
 * - URL에 새 UTM 파라미터가 있으면 Last-Touch 기준으로 갱신
 * - URL에 UTM 파라미터가 없으면 기존 7일 유효 UTM을 그대로 유지
 */
export function captureUtmFromCurrentUrl(): UtmAttribution | null {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(window.location.search);
  const utm_source = cleanStr(params.get("utm_source"), 80, true);
  const utm_medium = cleanStr(params.get("utm_medium"), 80, true);
  const utm_campaign = cleanStr(params.get("utm_campaign"), 120, false);
  const utm_content = cleanStr(params.get("utm_content"), 120, false);
  const utm_term = cleanStr(params.get("utm_term"), 120, false);

  const hasAnyUtm = Boolean(
    utm_source || utm_medium || utm_campaign || utm_content || utm_term
  );

  if (!hasAnyUtm) {
    const existing = getStoredUtm();
    if (existing) {
      // localStorage에만 있고 쿠키가 비어있다면 쿠키 동기화
      if (!readCookieValue(UTM_COOKIE_NAME)) {
        writeUtmCookie(existing);
      }
    }
    return existing;
  }

  const now = Date.now();
  let referrerHost: string | undefined;
  if (typeof document !== "undefined" && document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      if (refUrl.host !== window.location.host) {
        referrerHost = cleanStr(`${refUrl.host}${refUrl.pathname}`, 300);
      }
    } catch {
      // ignore invalid referrer
    }
  }

  const startParam = cleanStr(params.get("start"), 40, true);
  const landing_path = cleanStr(
    startParam
      ? `${window.location.pathname}?start=${startParam}`
      : window.location.pathname,
    200
  );

  const attribution: UtmAttribution = {
    utm_source: utm_source || "direct",
    ...(utm_medium ? { utm_medium } : {}),
    ...(utm_campaign ? { utm_campaign } : {}),
    ...(utm_content ? { utm_content } : {}),
    ...(utm_term ? { utm_term } : {}),
    ...(landing_path ? { landing_path } : {}),
    ...(referrerHost ? { referrer: referrerHost } : {}),
    captured_at: new Date(now).toISOString(),
    expires_at: new Date(now + UTM_TTL_MS).toISOString(),
  };

  try {
    window.localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(attribution));
  } catch {
    // ignore storage errors
  }
  writeUtmCookie(attribution);

  return attribution;
}

/**
 * 서버 API 라우트에서 요청 본문(bodyUtm) 또는 dalto_utm 쿠키로부터 UTM을 안전하게 추출합니다.
 */
export function extractUtmFromRequest(
  req: NextRequest,
  bodyUtm?: unknown
): UtmAttribution | null {
  const fromBody = sanitizeUtmPayload(bodyUtm);
  if (fromBody) return fromBody;

  const cookieVal = req.cookies.get(UTM_COOKIE_NAME)?.value;
  if (!cookieVal) return null;

  try {
    return sanitizeUtmPayload(JSON.parse(decodeURIComponent(cookieVal)));
  } catch {
    try {
      return sanitizeUtmPayload(JSON.parse(cookieVal));
    } catch {
      return null;
    }
  }
}

export function buildStandardUtmUrl(params: {
  baseUrl?: string;
  start?: string;
  persona?: string;
  source: string;
  medium?: string;
  campaign: string;
  content: string;
}): string {
  const base = (params.baseUrl || "https://daltosaju.com").replace(/\/+$/, "");
  const u = new URL(`${base}/`);
  if (params.start) u.searchParams.set("start", params.start);
  if (params.persona) u.searchParams.set("persona", params.persona);
  u.searchParams.set("utm_source", params.source.trim().toLowerCase().slice(0, 80));
  u.searchParams.set(
    "utm_medium",
    (params.medium || "organic").trim().toLowerCase().slice(0, 80)
  );
  u.searchParams.set("utm_campaign", params.campaign.trim().slice(0, 120));
  u.searchParams.set("utm_content", params.content.trim().slice(0, 120));
  return u.toString();
}
