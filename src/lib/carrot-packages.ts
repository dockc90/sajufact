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
    badge: "BEST!",
    desc: "정밀 사주·수다 교환용 인기 패키지",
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
    desc: "정밀 사주·수다 교환용 5당근 패키지",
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
    badge: "인기혜택",
    desc: "보너스 1당근 포함 총 11당근 지급",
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
    badge: "최고혜택",
    desc: "보너스 4당근 포함 총 34당근 지급",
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
