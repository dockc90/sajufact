export type CarrotPackId =
  | "pack_1"
  | "pack_3"
  | "pack_5"
  | "pack_10"
  | "pack_30";

export interface CarrotPackage {
  id: CarrotPackId;
  name: string;
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  price: number;
  priceText: string;
  unitPrice: number;
  savingsPct: number;
  savingsWon: number;
  bestFor: string;
  unlockSummary: string;
  badge?: string;
  desc: string;
  envKey: string;
}

export const CARROT_PACKAGES: CarrotPackage[] = [
  {
    id: "pack_1",
    name: "맛보기 달토",
    baseCoins: 1,
    bonusCoins: 0,
    totalCoins: 1,
    price: 990,
    priceText: "990원",
    unitPrice: 990,
    savingsPct: 0,
    savingsWon: 0,
    bestFor: "처음 1편 체험",
    unlockSummary: "정밀 사주 1편 또는 수다 9회",
    desc: "정밀 사주 1편 열람 또는 수다 9회 교환",
    envKey: "GROBLE_PAY_URL_PACK_1",
  },
  {
    id: "pack_3",
    name: "초보 달토",
    baseCoins: 3,
    bonusCoins: 0,
    totalCoins: 3,
    price: 2970,
    priceText: "2,970원",
    unitPrice: 990,
    savingsPct: 0,
    savingsWon: 0,
    bestFor: "입문 인기",
    unlockSummary: "정밀 사주 3편 또는 수다 27회",
    badge: "입문 인기",
    desc: "내 사주·신년운세·궁합을 가볍게 보는 3당근",
    envKey: "GROBLE_PAY_URL_PACK_3",
  },
  {
    id: "pack_5",
    name: "단골 달토",
    baseCoins: 5,
    bonusCoins: 0,
    totalCoins: 5,
    price: 4950,
    priceText: "4,950원",
    unitPrice: 990,
    savingsPct: 0,
    savingsWon: 0,
    bestFor: "신년·궁합 함께",
    unlockSummary: "정밀 사주 5편 또는 수다 45회",
    desc: "2027 신년운세·연애·궁합·수다까지 알차게",
    envKey: "GROBLE_PAY_URL_PACK_5",
  },
  {
    id: "pack_10",
    name: "애착 달토",
    baseCoins: 10,
    bonusCoins: 1,
    totalCoins: 11,
    price: 9900,
    priceText: "9,900원",
    unitPrice: 900,
    savingsPct: 9,
    savingsWon: 990,
    bestFor: "정밀 사주·수다 추천",
    unlockSummary: "정밀 사주 11편 또는 수다 99회 (1당근 무료)",
    badge: "추천 혜택",
    desc: "보너스 1당근 포함 총 11당근 · 개당 900원",
    envKey: "GROBLE_PAY_URL_PACK_10",
  },
  {
    id: "pack_30",
    name: "마스터 달토",
    baseCoins: 30,
    bonusCoins: 4,
    totalCoins: 34,
    price: 29700,
    priceText: "29,700원",
    unitPrice: 874,
    savingsPct: 12,
    savingsWon: 3960,
    bestFor: "가족·친구 궁합 대용량",
    unlockSummary: "정밀 사주 34편 또는 수다 306회 (4당근 무료)",
    badge: "최대 12% 절약",
    desc: "보너스 4당근 포함 총 34당근 · 개당 874원",
    envKey: "GROBLE_PAY_URL_PACK_30",
  },
];

export function getCarrotPackageById(packId?: string | null): CarrotPackage | null {
  if (!packId) return null;
  return CARROT_PACKAGES.find((p) => p.id === packId) ?? null;
}

export function getGroblePayUrlForPack(packId: CarrotPackId): string | null {
  const pkg = getCarrotPackageById(packId);
  if (!pkg) return null;
  const raw = process.env[pkg.envKey]?.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw;
}

export function buildGrobleCheckoutUrl(
  packId: CarrotPackId,
  refCode: string
): string | null {
  const baseUrl = getGroblePayUrlForPack(packId);
  if (!baseUrl) return null;
  try {
    const u = new URL(baseUrl);
    u.searchParams.set("ref", refCode);
    return u.toString();
  } catch {
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${sep}ref=${encodeURIComponent(refCode)}`;
  }
}

export function getGrobleConfiguredPackageCount(): number {
  return CARROT_PACKAGES.filter((p) => Boolean(getGroblePayUrlForPack(p.id))).length;
}

export interface RecommendCarrotPackOptions {
  requiredCoins?: number;
  currentCoins?: number;
  hasPurchaseHistory?: boolean;
}

/**
 * 필요 당근 수 및 기존 해금 이력에 맞춰 첫 결제 가격 충격을 없애는 최적 기본 패키지를 반환합니다.
 * - 부족 당근(requiredCoins - currentCoins)이 계산되는 해금·수다 진입: 1회 결제로 바로 열 수 있는 최소 패키지(pack_1 990원 등)
 * - 일반 충전소 진입: 첫 방문/미해금 유저는 진입 장벽이 가장 낮은 pack_1(990원), 해금 이력이 있는 재방문 유저는 모바일 첫 화면 중앙에 노출되는 입문 인기 패키지 pack_3(2,970원)
 */
export function recommendCarrotPackId(
  options?: RecommendCarrotPackOptions
): CarrotPackId {
  const current = Math.max(0, Math.trunc(Number(options?.currentCoins ?? 0)));
  const hasRequired =
    typeof options?.requiredCoins === "number" &&
    Number.isFinite(options.requiredCoins) &&
    options.requiredCoins > 0;

  if (hasRequired) {
    const deficit = Math.max(1, Math.trunc(options!.requiredCoins!) - current);
    for (const pkg of CARROT_PACKAGES) {
      if (pkg.totalCoins >= deficit) {
        return pkg.id;
      }
    }
    return "pack_30";
  }

  if (options?.hasPurchaseHistory) {
    return "pack_3";
  }

  return "pack_1";
}

