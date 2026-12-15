import { describe, expect, it } from "vitest";
import { computeUnconfirmedInquiryCounts } from "@/lib/admin-tab-badges";
import { sanitizeInquiryLabels } from "@/lib/paywall-policy";
import {
  SNS_EVENT_BANNER_CTA,
  SNS_EVENT_BANNER_TEXT,
  SNS_EVENT_DISPLAY_URL,
  SNS_EVENT_PAID_STATUS,
  SNS_EVENT_REWARD_COINS,
  SNS_EVENT_TYPE_LABEL,
  appendSnsRewardPaidLabel,
  buildSnsRewardAutoReply,
  encodeSnsPhoneLabel,
  encodeSnsRewardPaidLabel,
  extractPhoneDigitsForSnsReward,
  extractSnsRewardPaidRecord,
  extractValidKoreanMobileDigits,
  isSnsEventInquiryPaid,
  isSnsEventInquiryRow,
  isValidKoreanMobileDigits,
  stripSnsControlLabels,
} from "@/lib/sns-event";

describe("SNS 스토리 인증 이벤트 헬퍼 및 보안", () => {
  it("배너 카피 및 기본 상수가 정책과 일치한다", () => {
    expect(SNS_EVENT_BANNER_TEXT).toBe(
      "🥕 인스타 스토리 인증하면 당근 1개 무료 지급!"
    );
    expect(SNS_EVENT_BANNER_CTA).toBe("참여하기 →");
    expect(SNS_EVENT_DISPLAY_URL).toBe("daltosaju.com");
    expect(SNS_EVENT_REWARD_COINS).toBe(1);
  });

  it("한국 휴대폰 번호 검증 및 추출이 정확히 동작한다", () => {
    expect(isValidKoreanMobileDigits("010-1234-5678")).toBe(true);
    expect(isValidKoreanMobileDigits("01012345678")).toBe(true);
    expect(isValidKoreanMobileDigits("02-123-4567")).toBe(false);
    expect(isValidKoreanMobileDigits("quick_user")).toBe(false);

    expect(
      extractValidKoreanMobileDigits("연락처: 010-9876-5432 (wp_01098765432)")
    ).toBe("01098765432");
    expect(
      extractPhoneDigitsForSnsReward({
        contact: "010-5555-6666 (wp_01055556666)",
      })
    ).toBe("01055556666");
    expect(
      extractPhoneDigitsForSnsReward({
        contact: null,
        userEmail: "달토회원 (wp_01022223333)",
      })
    ).toBe("01022223333");
    expect(
      extractPhoneDigitsForSnsReward({
        contact: null,
        selectedReportLabels: [encodeSnsPhoneLabel("010-7777-8888")],
      })
    ).toBe("01077778888");
  });

  it("지급 증빙 라벨 인코딩·디코딩 및 지급 완료 판정이 정확하다", () => {
    const record = {
      coins: 1,
      walletId: "wp_01012345678",
      phoneDigits: "01012345678",
      paidAtIso: "2026-12-16T00:10:00.000Z",
    };
    const encoded = encodeSnsRewardPaidLabel(record);
    const parsed = extractSnsRewardPaidRecord([encoded]);
    expect(parsed).toEqual(record);

    const nextLabels = appendSnsRewardPaidLabel(["일반태그"], record);
    expect(nextLabels).toContain("일반태그");
    expect(extractSnsRewardPaidRecord(nextLabels)).toEqual(record);
    expect(
      isSnsEventInquiryPaid({
        status: "접수 완료",
        selected_report_labels: nextLabels,
      })
    ).toBe(true);
    expect(
      isSnsEventInquiryPaid({
        status: SNS_EVENT_PAID_STATUS,
        selected_report_labels: null,
      })
    ).toBe(true);
    expect(
      isSnsEventInquiryPaid({
        status: "접수 완료",
        selected_report_labels: ["일반태그"],
      })
    ).toBe(false);
  });

  it("클라이언트 입력에서 내부 SNS 제어 라벨(sns_event:v1, sns_reward_paid:*, sns_phone:*) 스푸핑을 차단한다", () => {
    const spoofed = sanitizeInquiryLabels([
      "연애·궁합",
      SNS_EVENT_TYPE_LABEL,
      "sns_reward_paid:1:wp_01012345678:01012345678:2026-12-16T00:00:00.000Z",
      "sns_phone:01012345678",
      "refund_step:approved",
    ]);
    expect(spoofed).toEqual(["연애·궁합"]);
    expect(stripSnsControlLabels([SNS_EVENT_TYPE_LABEL, "sns_phone:01012345678"])).toBeNull();
  });

  it("레거시 DB 폴백(type=feedback + sns_event:v1 라벨)도 sns_event로 정확히 인식하고 지급 후에도 유지한다", () => {
    expect(
      isSnsEventInquiryRow({
        type: "feedback",
        selected_report_labels: [SNS_EVENT_TYPE_LABEL, "sns_phone:01012345678"],
      })
    ).toBe(true);
    expect(
      isSnsEventInquiryRow({
        type: "feedback",
        selected_report_labels: ["일반피드백"],
      })
    ).toBe(false);

    const afterPaid = appendSnsRewardPaidLabel(
      [SNS_EVENT_TYPE_LABEL, "sns_phone:01012345678"],
      {
        coins: 1,
        walletId: "wp_01012345678",
        phoneDigits: "01012345678",
        paidAtIso: "2026-12-16T00:30:00.000Z",
      }
    );
    expect(afterPaid).toContain(SNS_EVENT_TYPE_LABEL);
    expect(
      isSnsEventInquiryRow({
        type: "feedback",
        selected_report_labels: afterPaid,
      })
    ).toBe(true);
  });

  it("어드민 미확인 배지 카운트에 미지급 SNS 인증 건수가 정확히 포함된다", () => {
    const counts = computeUnconfirmedInquiryCounts([
      { type: "sns_event", status: "접수 완료" },
      { type: "sns_event", status: "지급 완료" },
      { type: "feedback", status: "등록완료" },
      { type: "feedback", status: "지급 완료" },
      { type: "error", status: "접수 완료" },
    ]);
    expect(counts.unconfirmedSnsEvent).toBe(1);
    expect(counts.unconfirmedFeedback).toBe(1);
    expect(counts.unresolvedError).toBe(1);
    expect(counts.unresolvedAll).toBe(3);
  });

  it("자동 답변 문구에 포맷된 휴대폰 번호와 무상 당근 안내가 포함된다", () => {
    const reply = buildSnsRewardAutoReply("01012345678");
    expect(reply).toContain("010-1234-5678");
    expect(reply).toContain("당근 1개");
    expect(reply).toContain("계정당 1회");
  });
});
