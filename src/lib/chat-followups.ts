/**
 * 달토 1:1 상담 안전 가드레일(위기 감지) + 꼬리질문 정규화·중복 제거 파이프라인
 */

const CRISIS_USER_PATTERNS = [
  /자살|극단적\s*선택|죽고\s*싶|죽어버리|삶을\s*끝내|살고\s*싶지\s*않/,
  /자해|손목.*긋|뛰어내리|목숨.*끊|유서/,
];

const CRISIS_REPLY_MARKERS = ["109", "1577-0199", "자살예방", "정신건강상담전화"];

export function isCrisisUserMessage(message: string): boolean {
  const clean = (message || "").trim();
  if (!clean) return false;
  return CRISIS_USER_PATTERNS.some((re) => re.test(clean));
}

export function isCrisisSupportReply(reply: string): boolean {
  const clean = (reply || "").trim();
  if (!clean) return false;
  return CRISIS_REPLY_MARKERS.some((marker) => clean.includes(marker));
}

export function buildCrisisSupportReply(userName: string): {
  reply: string;
  suggestions: string[];
} {
  const cleanName = (userName || "회원").trim();
  return {
    reply: `${cleanName}님, 지금 얼마나 무겁고 힘드신 마음으로 이 이야기를 꺼내셨을지 생각하면 달토도 마음이 많이 쓰여요.

지금처럼 마음이 견디기 어려울 때는 사주나 운세로 답을 찾기보다, ${cleanName}님의 안전과 마음을 직접 돌봐줄 수 있는 분과 연결되는 것이 무엇보다 중요합니다. 혼자 버티지 않으셔도 괜찮아요.

지금 바로 무료로 비밀이 보장되는 전문 상담 기관에 연락해 보세요.

• **자살예방상담전화: 109** (24시간 무료 상담 · 문자·전화 가능)
• **정신건강상담전화: 1577-0199** (24시간 전문가 상담)
• **청소년 전화: 1388** (만 24세 이하 24시간)
• **긴급 상황 시: 112 / 119**

가까운 가족이나 믿을 수 있는 지인, 혹은 위 상담 전화에 지금 마음을 그대로 들려주셔도 괜찮아요. ${cleanName}님이 안전하게 오늘 밤을 넘기시기를 진심으로 바랍니다.`,
    suggestions: [],
  };
}

function normalizeForDedup(q: string): string {
  return q
    .toLowerCase()
    .replace(/[\s?!.,~'"()[\]·•\-]/g, "")
    .trim();
}

function isSimilarQuestion(a: string, b: string): boolean {
  const na = normalizeForDedup(a);
  const nb = normalizeForDedup(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 6 && nb.includes(na)) return true;
  if (nb.length >= 6 && na.includes(nb)) return true;

  // 2-gram Jaccard 유사도 0.65 이상이면 중복 간주
  if (na.length < 4 || nb.length < 4) return false;
  const setA = new Set<string>();
  const setB = new Set<string>();
  for (let i = 0; i < na.length - 1; i++) setA.add(na.slice(i, i + 2));
  for (let i = 0; i < nb.length - 1; i++) setB.add(nb.slice(i, i + 2));
  let inter = 0;
  for (const g of setA) {
    if (setB.has(g)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 && inter / union >= 0.65;
}

export function sanitizeFollowUpQuestions(
  rawList: unknown,
  askedQuestions: string[] = []
): string[] {
  if (!Array.isArray(rawList)) return [];
  const cleaned: string[] = [];

  for (const item of rawList) {
    if (typeof item !== "string") continue;
    let q = item
      .replace(/^[\d.\-*•\s]+/, "")
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (q.length < 5) continue;
    if (q.length > 36) q = `${q.slice(0, 34).trim()}?`;
    if (!/[?요까나지]$/.test(q)) q = `${q}?`;

    // 외국어 누수 방지
    if (/[\u3040-\u30ff\u0400-\u04ff]/.test(q)) continue;
    if (/[\u4e00-\u9fff]{5,}/.test(q)) continue;

    // 이미 물어본 질문 / 기존 채택 질문과 중복 차단
    if (askedQuestions.some((asked) => isSimilarQuestion(asked, q))) continue;
    if (cleaned.some((prev) => isSimilarQuestion(prev, q))) continue;

    cleaned.push(q);
    if (cleaned.length >= 3) break;
  }

  return cleaned;
}

export function buildFallbackFollowUpQuestions(params: {
  bestMonthLabel: string;
  worstMonthLabel: string;
  missingElementKo: string;
}): string[] {
  return [
    `${params.bestMonthLabel}에 가장 유리한 행동은?`,
    `${params.worstMonthLabel}에 꼭 피해야 할 선택은?`,
    `부족한 ${params.missingElementKo} 기운 채우는 루틴은?`,
    "내 사주로 돈이 가장 잘 붙는 길은?",
    "나와 잘 맞는 귀인의 특징은?",
  ];
}

export function mergeFollowUpQuestions(params: {
  reply: string;
  modelSuggestions: unknown;
  askedQuestions: string[];
  fallbackCandidates: string[];
}): string[] {
  // 위기 안전 응답에는 꼬리질문(사주 유도 질문)을 붙이지 않는다.
  if (isCrisisSupportReply(params.reply)) {
    return [];
  }

  const primary = sanitizeFollowUpQuestions(
    params.modelSuggestions,
    params.askedQuestions
  );
  if (primary.length >= 3) return primary.slice(0, 3);

  const merged = [...primary];
  const fallbackClean = sanitizeFollowUpQuestions(params.fallbackCandidates, [
    ...params.askedQuestions,
    ...merged,
  ]);
  for (const q of fallbackClean) {
    if (merged.length >= 3) break;
    merged.push(q);
  }
  return merged.slice(0, 3);
}
