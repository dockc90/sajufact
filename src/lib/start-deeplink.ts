import type { ChatPersonaId, MenuCategory } from "@/lib/saju-types";

export const VALID_START_PERSONAS: ReadonlySet<ChatPersonaId> = new Set([
  "fact",
  "master",
  "warm",
  "strategist",
]);

export const START_MENU_ALIASES: Readonly<Record<string, MenuCategory>> = {
  today: "today",
  rank: "today",
  lifetime: "lifetime",
  "990": "lifetime",
  saju: "lifetime",
  newyear2027: "newyear2027",
  "2027": "newyear2027",
  newyear: "newyear2027",
  love: "love",
  destiny: "love",
  compat: "compatibility",
  compatibility: "compatibility",
  daeun: "daeun",
  yeonun: "yeonun",
  taekil: "taekil",
  exam: "exam",
  wealth: "wealth",
  career: "wealth",
  health: "health",
};

export type ResolvedStartDeepLink =
  | { kind: "mypage" }
  | { kind: "catcher" }
  | { kind: "chat" }
  | { kind: "tab"; homeTab: "today" | "reports" | "faq" }
  | {
      kind: "menu";
      menu: MenuCategory;
      homeTab: "today" | "reports";
    };

/**
 * ?start= 딥링크 파라미터를 홈 탭 및 실행 대상 액션으로 해석합니다.
 * - 유료 정밀 메뉴(lifetime, newyear2027, love 등) 진입 시에는 배경 탭도 항상 "reports"(정밀 사주)로 전환하여,
 *   사용자가 프로필 입력 모달을 잠시 닫고 둘러보더라도 무료 데일리 탭으로 튕기지 않고 30% 미리보기 카탈로그에 머물게 합니다.
 */
export function resolveStartDeepLink(
  rawStart?: string | null
): ResolvedStartDeepLink | null {
  const key = (rawStart || "").trim().toLowerCase();
  if (!key) return null;

  if (key === "mypage") return { kind: "mypage" };
  if (key === "catcher") return { kind: "catcher" };
  if (key === "chat") return { kind: "chat" };

  if (key === "reports" || key === "catalog" || key === "paid") {
    return { kind: "tab", homeTab: "reports" };
  }
  if (key === "faq") {
    return { kind: "tab", homeTab: "faq" };
  }

  if (key in START_MENU_ALIASES) {
    const menu = START_MENU_ALIASES[key];
    return {
      kind: "menu",
      menu,
      homeTab: menu === "today" ? "today" : "reports",
    };
  }

  return null;
}

const SHORT_BIO_REDIRECTS: Readonly<Record<string, string>> = {
  th: "/?start=lifetime&utm_source=threads&utm_medium=bio&utm_campaign=profile_990",
  ig: "/?start=lifetime&utm_source=ig&utm_medium=bio&utm_campaign=profile_990",
  yt: "/?start=lifetime&utm_source=youtube&utm_medium=bio&utm_campaign=profile_990",
  "990": "/?start=lifetime",
};

/**
 * SNS 프로필 상단 링크용 짧은 슬러그(/th, /ig, /yt, /990)를
 * UTM 추적 + 990원 정밀 사주 30% 무료 미리보기 직행 URL로 매핑합니다.
 */
export function resolveShortBioRedirect(slug?: string | null): string | null {
  const clean = (slug || "").trim().toLowerCase();
  return SHORT_BIO_REDIRECTS[clean] ?? null;
}

export function buildShortBioRedirectUrl(
  slug: string,
  requestUrl: string
): URL | null {
  const target = resolveShortBioRedirect(slug);
  if (!target) return null;
  const incoming = new URL(requestUrl);
  const dest = new URL(target, incoming.origin);
  incoming.searchParams.forEach((value, key) => {
    dest.searchParams.set(key, value);
  });
  return dest;
}

