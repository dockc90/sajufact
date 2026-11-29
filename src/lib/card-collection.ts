export type CardTierKey = "SSR" | "SR" | "S" | "A";

export interface CardVariant {
  id: string;
  tier: CardTierKey;
  code: string;
  title: string;
  image: string;
}

export interface CardSlotState {
  activeVariantId: string;
  collectedIds: string[];
  rollCount: number;
}

export const CARD_COLLECTION_STORAGE_KEY = "sajufact_card_collection_v1";

export const TIER_DROP_RATES: Record<CardTierKey, number> = {
  SSR: 10,
  SR: 20,
  S: 35,
  A: 35,
};

export const PITY_FEVER_DROP_RATES: Record<CardTierKey, number> = {
  SSR: 25,
  SR: 45,
  S: 30,
  A: 0,
};

export const CARD_VARIANTS: CardVariant[] = [
  // SSR (4종)
  {
    id: "ssr-1",
    tier: "SSR",
    code: "SSR-01",
    title: "황금 왕관 제왕 달토",
    image: "/cards/tier-ssr.jpg",
  },
  {
    id: "ssr-2",
    tier: "SSR",
    code: "SSR-02",
    title: "황금 초승달 왕좌 달토",
    image: "/cards/tier-ssr-2.jpg",
  },
  {
    id: "ssr-3",
    tier: "SSR",
    code: "SSR-03",
    title: "자금성 어좌 옥관 달토",
    image: "/cards/tier-ssr-3.jpg",
  },
  {
    id: "ssr-4",
    tier: "SSR",
    code: "SSR-04",
    title: "천상 황금 날개 달토",
    image: "/cards/tier-ssr-4.jpg",
  },

  // SR (4종)
  {
    id: "sr-1",
    tier: "SR",
    code: "SR-01",
    title: "별빛 티아라 달토",
    image: "/cards/tier-sr.jpg",
  },
  {
    id: "sr-2",
    tier: "SR",
    code: "SR-02",
    title: "아메시스트 마법 베레모 달토",
    image: "/cards/tier-sr-2.jpg",
  },
  {
    id: "sr-3",
    tier: "SR",
    code: "SR-03",
    title: "연보라 비단 한복 초롱 달토",
    image: "/cards/tier-sr-3.jpg",
  },
  {
    id: "sr-4",
    tier: "SR",
    code: "SR-04",
    title: "사파이어 오로라 달토",
    image: "/cards/tier-sr-4.jpg",
  },

  // S (4종)
  {
    id: "s-1",
    tier: "S",
    code: "S-01",
    title: "핑크 리본 진주 달토",
    image: "/cards/tier-s.jpg",
  },
  {
    id: "s-2",
    tier: "S",
    code: "S-02",
    title: "봄 벚꽃 화관 달토",
    image: "/cards/tier-s-2.jpg",
  },
  {
    id: "s-3",
    tier: "S",
    code: "S-03",
    title: "로즈 레이스 케이프 달토",
    image: "/cards/tier-s-3.jpg",
  },
  {
    id: "s-4",
    tier: "S",
    code: "S-04",
    title: "몽실 구름 진주달 달토",
    image: "/cards/tier-s-4.jpg",
  },

  // A (4종)
  {
    id: "a-1",
    tier: "A",
    code: "A-01",
    title: "순수 크림 당근 달토",
    image: "/cards/tier-a.jpg",
  },
  {
    id: "a-2",
    tier: "A",
    code: "A-02",
    title: "포근 목도리 달토",
    image: "/cards/tier-a-2.jpg",
  },
  {
    id: "a-3",
    tier: "A",
    code: "A-03",
    title: "네잎클로버 데이지 달토",
    image: "/cards/tier-a-3.jpg",
  },
  {
    id: "a-4",
    tier: "A",
    code: "A-04",
    title: "별빛 수면모자 달토",
    image: "/cards/tier-a-4.jpg",
  },
];

export function getVariantsByTier(tier: CardTierKey): CardVariant[] {
  return CARD_VARIANTS.filter((v) => v.tier === tier);
}

export function getVariantById(id: string): CardVariant | undefined {
  return CARD_VARIANTS.find((v) => v.id === id);
}

function hashSeedStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function readAllSlotStates(): Record<string, CardSlotState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CARD_COLLECTION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CardSlotState>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCardSlotState(slotKey: string, state: CardSlotState): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAllSlotStates();
    all[slotKey] = state;
    window.localStorage.setItem(CARD_COLLECTION_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCardSlotState(
  slotKey: string,
  defaultTier: CardTierKey,
  seedStr: string
): CardSlotState {
  const pool = getVariantsByTier(defaultTier);
  const fallbackVariant =
    pool[hashSeedStr(`${slotKey}|${seedStr}`) % pool.length] ?? CARD_VARIANTS[0];

  if (typeof window === "undefined") {
    return {
      activeVariantId: fallbackVariant.id,
      collectedIds: [fallbackVariant.id],
      rollCount: 0,
    };
  }

  const all = readAllSlotStates();
  const existing = all[slotKey];
  if (existing && getVariantById(existing.activeVariantId)) {
    const cleanCollected = Array.from(
      new Set(
        (existing.collectedIds || []).filter((id) => Boolean(getVariantById(id)))
      )
    );
    if (!cleanCollected.includes(existing.activeVariantId)) {
      cleanCollected.unshift(existing.activeVariantId);
    }
    return {
      activeVariantId: existing.activeVariantId,
      collectedIds: cleanCollected,
      rollCount: Math.max(0, Number(existing.rollCount ?? 0)),
    };
  }

  // 최초 생성 시 해당 티어 4종 일러스트 중 랜덤 선택 후 저장
  const initialVariant =
    pool[Math.floor(Math.random() * pool.length)] ?? fallbackVariant;
  const freshState: CardSlotState = {
    activeVariantId: initialVariant.id,
    collectedIds: [initialVariant.id],
    rollCount: 0,
  };
  saveCardSlotState(slotKey, freshState);
  return freshState;
}

export function getTotalCollectedVariantCount(): number {
  const all = readAllSlotStates();
  const unique = new Set<string>();
  for (const slot of Object.values(all)) {
    for (const id of slot.collectedIds ?? []) {
      if (getVariantById(id)) unique.add(id);
    }
  }
  return unique.size;
}

function pickWeightedTier(weights: Record<CardTierKey, number>): CardTierKey {
  const order: CardTierKey[] = ["SSR", "SR", "S", "A"];
  const total = order.reduce((s, k) => s + weights[k], 0);
  let r = Math.random() * total;
  for (const key of order) {
    r -= weights[key];
    if (r <= 0) return key;
  }
  return "S";
}

export function rollRedrawVariant(
  currentVariantId: string,
  rollCount: number,
  _baseTier: CardTierKey
): { variant: CardVariant; isPityBoost: boolean } {
  const nextRoll = rollCount + 1;
  const isPityBoost = nextRoll % 5 === 0;
  const weights = isPityBoost ? PITY_FEVER_DROP_RATES : TIER_DROP_RATES;
  const rolledTier = pickWeightedTier(weights);

  const tierPool = getVariantsByTier(rolledTier).filter(
    (v) => v.id !== currentVariantId
  );
  const fallbackPool = CARD_VARIANTS.filter((v) => v.id !== currentVariantId);
  const candidates = tierPool.length > 0 ? tierPool : fallbackPool;
  const variant =
    candidates[Math.floor(Math.random() * candidates.length)] ?? CARD_VARIANTS[0];

  return { variant, isPityBoost };
}
