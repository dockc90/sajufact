import { formatPhoneNumber, normalizePhoneDigits } from "@/lib/order-security";

export const SNS_EVENT_REWARD_COINS = 2;
export const SNS_EVENT_SITE_URL = "https://daltosaju.com";
export const SNS_EVENT_DISPLAY_URL = "daltosaju.com";
export const SNS_EVENT_BANNER_TEXT = `🥕 인스타 스토리 인증하면 당근 ${SNS_EVENT_REWARD_COINS}개 무료 지급!`;
export const SNS_EVENT_BANNER_CTA = "참여하기 →";
export const SNS_EVENT_PAID_STATUS = "지급 완료";
export const SNS_EVENT_TYPE_LABEL = "sns_event:v1";
export const SNS_EVENT_REWARD_LABEL_PREFIX = "sns_reward_paid:";
export const SNS_EVENT_PHONE_LABEL_PREFIX = "sns_phone:";

export interface SnsRewardPaidRecord {
  coins: number;
  walletId: string;
  phoneDigits: string;
  paidAtIso: string;
}

export function isValidKoreanMobileDigits(raw?: string | null): boolean {
  const digits = normalizePhoneDigits(raw || "");
  return /^01[016789]\d{7,8}$/.test(digits);
}

export function extractValidKoreanMobileDigits(
  text?: string | null
): string | null {
  if (!text) return null;
  const direct = normalizePhoneDigits(text);
  if (/^01[016789]\d{7,8}$/.test(direct)) {
    return direct;
  }
  const match = text.match(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/);
  if (!match) return null;
  const cleaned = normalizePhoneDigits(match[0]);
  return /^01[016789]\d{7,8}$/.test(cleaned) ? cleaned : null;
}

export function encodeSnsRewardPaidLabel(record: SnsRewardPaidRecord): string {
  const safeCoins = Math.max(1, Math.trunc(record.coins || SNS_EVENT_REWARD_COINS));
  const safeWallet = record.walletId.trim();
  const safePhone = normalizePhoneDigits(record.phoneDigits);
  const safeAt = record.paidAtIso.trim() || new Date().toISOString();
  return `${SNS_EVENT_REWARD_LABEL_PREFIX}${safeCoins}:${safeWallet}:${safePhone}:${safeAt}`;
}

export function encodeSnsPhoneLabel(phoneDigits: string): string {
  return `${SNS_EVENT_PHONE_LABEL_PREFIX}${normalizePhoneDigits(phoneDigits)}`;
}

export function extractSnsRewardPaidRecord(
  labels?: string[] | null
): SnsRewardPaidRecord | null {
  if (!Array.isArray(labels)) return null;
  for (const label of labels) {
    if (
      typeof label !== "string" ||
      !label.startsWith(SNS_EVENT_REWARD_LABEL_PREFIX)
    ) {
      continue;
    }
    const rest = label.slice(SNS_EVENT_REWARD_LABEL_PREFIX.length);
    const firstColon = rest.indexOf(":");
    if (firstColon <= 0) continue;
    const coins = Math.max(1, Math.trunc(Number(rest.slice(0, firstColon)) || 1));
    const afterCoins = rest.slice(firstColon + 1);
    const secondColon = afterCoins.indexOf(":");
    if (secondColon <= 0) continue;
    const walletId = afterCoins.slice(0, secondColon);
    const afterWallet = afterCoins.slice(secondColon + 1);
    const thirdColon = afterWallet.indexOf(":");
    if (thirdColon <= 0) continue;
    const phoneDigits = normalizePhoneDigits(afterWallet.slice(0, thirdColon));
    const paidAtIso = afterWallet.slice(thirdColon + 1);
    if (!walletId || !isValidKoreanMobileDigits(phoneDigits)) continue;
    return {
      coins,
      walletId,
      phoneDigits,
      paidAtIso,
    };
  }
  return null;
}

export function stripSnsControlLabels(
  labels?: string[] | null
): string[] | null {
  if (!Array.isArray(labels)) return null;
  const cleaned = labels.filter(
    (label) =>
      typeof label === "string" &&
      label !== SNS_EVENT_TYPE_LABEL &&
      !label.startsWith(SNS_EVENT_REWARD_LABEL_PREFIX) &&
      !label.startsWith(SNS_EVENT_PHONE_LABEL_PREFIX)
  );
  return cleaned.length > 0 ? cleaned : null;
}

export function isSnsEventInquiryRow(row: {
  type?: string | null;
  selected_report_labels?: unknown;
}): boolean {
  if (row.type === "sns_event") return true;
  if (Array.isArray(row.selected_report_labels)) {
    return row.selected_report_labels.includes(SNS_EVENT_TYPE_LABEL);
  }
  return false;
}

export function appendSnsRewardPaidLabel(
  existingLabels: string[] | null | undefined,
  record: SnsRewardPaidRecord
): string[] {
  const hasSnsEventTypeMarker =
    Array.isArray(existingLabels) &&
    existingLabels.includes(SNS_EVENT_TYPE_LABEL);
  const base = Array.isArray(existingLabels)
    ? existingLabels.filter(
        (label) =>
          typeof label === "string" &&
          label !== SNS_EVENT_TYPE_LABEL &&
          !label.startsWith(SNS_EVENT_REWARD_LABEL_PREFIX) &&
          !label.startsWith(SNS_EVENT_PHONE_LABEL_PREFIX)
      )
    : [];
  const next = [
    ...base,
    ...(hasSnsEventTypeMarker ? [SNS_EVENT_TYPE_LABEL] : []),
    encodeSnsPhoneLabel(record.phoneDigits),
    encodeSnsRewardPaidLabel(record),
  ];
  return next;
}

export function isSnsEventInquiryPaid(inquiry: {
  status?: string | null;
  selected_report_labels?: string[] | null;
}): boolean {
  if (inquiry.status === SNS_EVENT_PAID_STATUS) return true;
  return Boolean(extractSnsRewardPaidRecord(inquiry.selected_report_labels));
}

export function extractPhoneDigitsForSnsReward(params: {
  contact?: string | null;
  content?: string | null;
  userEmail?: string | null;
  selectedReportLabels?: string[] | null;
}): string | null {
  const paidRecord = extractSnsRewardPaidRecord(params.selectedReportLabels);
  if (paidRecord?.phoneDigits) return paidRecord.phoneDigits;

  if (Array.isArray(params.selectedReportLabels)) {
    for (const label of params.selectedReportLabels) {
      if (
        typeof label === "string" &&
        label.startsWith(SNS_EVENT_PHONE_LABEL_PREFIX)
      ) {
        const digits = normalizePhoneDigits(
          label.slice(SNS_EVENT_PHONE_LABEL_PREFIX.length)
        );
        if (isValidKoreanMobileDigits(digits)) return digits;
      }
    }
  }

  for (const candidate of [params.contact, params.userEmail, params.content]) {
    if (!candidate) continue;
    const wpMatch = candidate.match(/\bwp_(01[016789]\d{7,8})\b/);
    if (wpMatch && isValidKoreanMobileDigits(wpMatch[1])) {
      return normalizePhoneDigits(wpMatch[1]);
    }
    const found = extractValidKoreanMobileDigits(candidate);
    if (found) return found;
  }

  return null;
}

export function buildSnsRewardAutoReply(phoneDigits: string): string {
  const formatted = formatPhoneNumber(phoneDigits);
  return `인스타 스토리 인증이 확인되어 ${formatted} 지갑으로 무상 당근 ${SNS_EVENT_REWARD_COINS}개가 지급되었어요! 🥕 (계정당 1회 한정 · 환불 제외 프로모션 당근)`;
}
