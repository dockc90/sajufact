export const FUNNEL_PATH_PREFIX = "/__funnel/";

export type FunnelEventName =
  | "preview_view"
  | "charge_modal_open"
  | "charge_consent_check";

export const VALID_FUNNEL_EVENTS: ReadonlySet<FunnelEventName> = new Set([
  "preview_view",
  "charge_modal_open",
  "charge_consent_check",
]);

export function isValidFunnelEventName(val: unknown): val is FunnelEventName {
  return typeof val === "string" && VALID_FUNNEL_EVENTS.has(val as FunnelEventName);
}

export function buildFunnelEventPathname(event: FunnelEventName): string {
  return `${FUNNEL_PATH_PREFIX}${event}`;
}

export function isFunnelEventPathname(pathname?: string | null): boolean {
  return typeof pathname === "string" && pathname.startsWith(FUNNEL_PATH_PREFIX);
}

export function parseFunnelEventFromPathname(
  pathname?: string | null
): FunnelEventName | null {
  if (!isFunnelEventPathname(pathname)) return null;
  const raw = pathname!.slice(FUNNEL_PATH_PREFIX.length).trim();
  return isValidFunnelEventName(raw) ? raw : null;
}

export interface SiteVisitLikeRow {
  visitor_id?: string | null;
  pathname?: string | null;
  start_param?: string | null;
  device_type?: string | null;
  created_at: string;
}

export interface ConversionFunnelSummary {
  visitors: number;
  previewVisitors: number;
  previewEvents: number;
  chargeModalVisitors: number;
  chargeModalEvents: number;
  consentVisitors: number;
  consentEvents: number;
  chargeIntents: number;
  paidOrders: number;
  previewRatePct: number;
  modalOpenRatePct: number;
  consentRatePct: number;
  intentRatePct: number;
  paidRatePct: number;
  modalByPack: Record<string, number>;
}

export interface AggregatedVisitsAndFunnelResult<T extends SiteVisitLikeRow> {
  pageVisits: T[];
  funnelVisits: T[];
  totalPageviews: number;
  uniqueVisitors: number;
  funnel: ConversionFunnelSummary;
}

function pct(num: number, den: number): number {
  if (den <= 0 || num <= 0) return 0;
  return Number(Math.min(100, (num / den) * 100).toFixed(1));
}

/**
 * site_visits 테이블에서 일반 페이지 조회(PV/UV)와 경량 퍼널 이벤트(/__funnel/*)를 분리 집계합니다.
 * - 별도 DB 마이그레이션 없이 기존 site_visits 스키마 위에서 동작하며 PV 부풀림을 원천 방지합니다.
 */
export function aggregateSiteVisitsAndFunnel<T extends SiteVisitLikeRow>(params: {
  visits: T[];
  chargeIntentCount: number;
  paidOrderCount: number;
}): AggregatedVisitsAndFunnelResult<T> {
  const pageVisits: T[] = [];
  const funnelVisits: T[] = [];

  const pageVisitors = new Set<string>();
  const previewVisitors = new Set<string>();
  const chargeModalVisitors = new Set<string>();
  const consentVisitors = new Set<string>();
  const modalByPack: Record<string, number> = {};

  let previewEvents = 0;
  let chargeModalEvents = 0;
  let consentEvents = 0;

  for (const row of params.visits) {
    const evt = parseFunnelEventFromPathname(row.pathname);
    const vid = (row.visitor_id || "").trim();
    if (evt) {
      funnelVisits.push(row);
      if (evt === "preview_view") {
        previewEvents += 1;
        if (vid) previewVisitors.add(vid);
      } else if (evt === "charge_modal_open") {
        chargeModalEvents += 1;
        if (vid) chargeModalVisitors.add(vid);
        const packKey = (row.start_param || "").trim();
        if (packKey) {
          modalByPack[packKey] = (modalByPack[packKey] || 0) + 1;
        }
      } else if (evt === "charge_consent_check") {
        consentEvents += 1;
        if (vid) consentVisitors.add(vid);
      }
      continue;
    }

    if (isFunnelEventPathname(row.pathname)) {
      continue;
    }

    pageVisits.push(row);
    if (vid) pageVisitors.add(vid);
  }

  // 페이지 방문 비콘 직전에 퍼널 이벤트만 수집된 엣지 케이스에서도 분모(visitors) 누락 방지
  const allKnownVisitors = new Set<string>([
    ...pageVisitors,
    ...previewVisitors,
    ...chargeModalVisitors,
    ...consentVisitors,
  ]);
  const visitors = pageVisitors.size > 0 ? pageVisitors.size : allKnownVisitors.size;

  return {
    pageVisits,
    funnelVisits,
    totalPageviews: pageVisits.length,
    uniqueVisitors: pageVisitors.size,
    funnel: {
      visitors,
      previewVisitors: previewVisitors.size,
      previewEvents,
      chargeModalVisitors: chargeModalVisitors.size,
      chargeModalEvents,
      consentVisitors: consentVisitors.size,
      consentEvents,
      chargeIntents: Math.max(0, params.chargeIntentCount),
      paidOrders: Math.max(0, params.paidOrderCount),
      previewRatePct: pct(previewVisitors.size, visitors),
      modalOpenRatePct: pct(
        chargeModalVisitors.size,
        Math.max(previewVisitors.size, visitors)
      ),
      consentRatePct: pct(consentVisitors.size, chargeModalVisitors.size),
      intentRatePct: pct(
        params.chargeIntentCount,
        Math.max(consentEvents, chargeModalEvents)
      ),
      paidRatePct: pct(params.paidOrderCount, params.chargeIntentCount),
      modalByPack,
    },
  };
}
