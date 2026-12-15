/**
 * 한국어 받침 판별 및 자연스러운 조사/호격 연결 유틸
 * "을(를)", "이(가)" 같은 기계적 표기를 제거한다.
 */

function stripTrailingAnnotations(word: string): string {
  // '목(木)', '(숫자 4 · 9)', "'성과급'" 등 끝부분 괄호·따옴표를 제거해 실제 발음되는 끝 글자 판별
  return (word || "")
    .trim()
    .replace(/(?:\s*\([^()]*\))+$/g, "")
    .replace(/['"’”」』\])]+$/g, "")
    .trim();
}

export function hasBatchim(word: string): boolean {
  const cleaned = stripTrailingAnnotations(word) || (word || "").trim();
  if (!cleaned) return false;

  // 끝에서부터 한글 음절 또는 숫자/영문 탐색
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const ch = cleaned[i];
    const code = ch.charCodeAt(0);

    // 한글 완성형 음절 (가 ~ 힣)
    if (code >= 0xac00 && code <= 0xd7a3) {
      return (code - 0xac00) % 28 !== 0;
    }

    // 아라비아 숫자: 0(영), 1(일), 3(삼), 6(육), 7(칠), 8(팔)은 받침 있음
    if (code >= 0x30 && code <= 0x39) {
      return "013678".includes(ch);
    }

    // 영문 끝 글자 근사 처리
    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
      return "lmnrLMNR".includes(ch);
    }
  }

  return false;
}

export type ParticlePair =
  | "을/를"
  | "이/가"
  | "은/는"
  | "과/와"
  | "으로/로"
  | "아/야"
  | "이야/야";

function endsWithRieulBatchim(word: string): boolean {
  const cleaned = stripTrailingAnnotations(word) || (word || "").trim();
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const code = cleaned.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return (code - 0xac00) % 28 === 8; // ㄹ 받침
    }
    if (code >= 0x30 && code <= 0x39) {
      return cleaned[i] === "1" || cleaned[i] === "7" || cleaned[i] === "8";
    }
  }
  return false;
}

export function withParticle(word: string, pair: ParticlePair): string {
  const clean = (word || "").trim();
  if (!clean) return "";
  const [withB, withoutB] = pair.split("/") as [string, string];

  if (pair === "으로/로") {
    if (!hasBatchim(clean) || endsWithRieulBatchim(clean)) {
      return `${clean}로`;
    }
    return `${clean}으로`;
  }

  return `${clean}${hasBatchim(clean) ? withB : withoutB}`;
}

export function withVocative(name: string, fallback = "회원"): string {
  const clean = (name || "").trim() || fallback;
  return withParticle(clean, "아/야");
}
