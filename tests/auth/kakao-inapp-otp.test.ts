import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  buildExternalBrowserUrl,
  buildKakaoExternalBrowserUrl,
  clearPendingOtpState,
  detectInAppBrowser,
  extractSixDigitOtp,
  isKakaoTalkInAppBrowser,
  loadPendingOtpState,
  savePendingOtpState,
} from "@/lib/in-app-browser";

describe("KakaoTalk & SNS in-app browser & OTP helpers", () => {
  it("detects KakaoTalk in-app browser user agents on Android and iOS", () => {
    const galaxyKakao =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.6478.134 Mobile Safari/537.36 KAKAOTALK 11.1.0";
    const iphoneKakao =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.1.0";
    const samsungInternet =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36";
    const iosSafari =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

    expect(isKakaoTalkInAppBrowser(galaxyKakao)).toBe(true);
    expect(isKakaoTalkInAppBrowser(iphoneKakao)).toBe(true);
    expect(isKakaoTalkInAppBrowser(samsungInternet)).toBe(false);
    expect(isKakaoTalkInAppBrowser(iosSafari)).toBe(false);
    expect(isKakaoTalkInAppBrowser("")).toBe(false);
    expect(detectInAppBrowser(samsungInternet)).toBeNull();
    expect(detectInAppBrowser(iosSafari)).toBeNull();
  });

  it("detects Instagram, Threads, Facebook DM, YouTube, Line, Naver, TikTok on Android and iOS", () => {
    const androidInstagram =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 Mobile Safari/537.36 Instagram 330.0.0.40.92 Android";
    const iosInstagram =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 330.0.0.21.92";
    const androidThreads =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 Mobile Safari/537.36 Barcelona 330.0.0.40.92 Android";
    const iosThreads =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Barcelona 330.0.0.21.92";
    const androidFbDm =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 [FBAN/MessengerForAndroid;FBAV/460.0.0.0.100;]";
    const androidYoutube =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 YouTube/19.20.34";
    const iosLine =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/14.7.0";
    const androidNaver =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 NAVER(inapp; search; 2000; 12.6.0)";
    const androidTiktok =
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 BytedanceWebview/d8a21c6";

    expect(detectInAppBrowser(androidInstagram)).toEqual({
      kind: "instagram",
      label: "인스타그램",
      platform: "android",
      canAutoRedirect: true,
    });
    expect(detectInAppBrowser(iosInstagram)).toEqual({
      kind: "instagram",
      label: "인스타그램",
      platform: "ios",
      canAutoRedirect: false,
    });
    expect(detectInAppBrowser(androidThreads)).toEqual({
      kind: "threads",
      label: "스레드",
      platform: "android",
      canAutoRedirect: true,
    });
    expect(detectInAppBrowser(iosThreads)).toEqual({
      kind: "threads",
      label: "스레드",
      platform: "ios",
      canAutoRedirect: false,
    });
    expect(detectInAppBrowser(androidFbDm)?.kind).toBe("facebook");
    expect(detectInAppBrowser(androidFbDm)?.canAutoRedirect).toBe(true);
    expect(detectInAppBrowser(androidYoutube)?.kind).toBe("youtube");
    expect(detectInAppBrowser(androidYoutube)?.canAutoRedirect).toBe(true);
    expect(detectInAppBrowser(iosLine)?.kind).toBe("line");
    expect(detectInAppBrowser(iosLine)?.canAutoRedirect).toBe(true);
    expect(detectInAppBrowser(androidNaver)?.kind).toBe("naver");
    expect(detectInAppBrowser(androidTiktok)?.kind).toBe("tiktok");
  });

  it("builds valid external browser URLs per platform and rejects unsafe schemes", () => {
    const url = "https://daltosaju.com/result/ABC123?utm_source=ig&foo=bar";
    expect(buildKakaoExternalBrowserUrl(url)).toBe(
      `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
    );
    expect(buildKakaoExternalBrowserUrl("javascript:alert(1)")).toBeNull();
    expect(buildKakaoExternalBrowserUrl("kakaotalk://web/openExternal")).toBeNull();

    // Android Instagram -> Chrome intent with fallback
    const androidIg = detectInAppBrowser(
      "Mozilla/5.0 (Linux; Android 14; SM-S928N) Instagram 330.0"
    )!;
    expect(buildExternalBrowserUrl(url, androidIg)).toBe(
      `intent://daltosaju.com/result/ABC123?utm_source=ig&foo=bar#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
    );

    // iOS Instagram -> null (shows Safari guidance banner instead)
    const iosIg = detectInAppBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Instagram 330.0"
    )!;
    expect(buildExternalBrowserUrl(url, iosIg)).toBeNull();

    // Line -> appends openExternalBrowser=1 once
    const iosLine = detectInAppBrowser(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Line/14.7.0"
    )!;
    const lineExt = buildExternalBrowserUrl(url, iosLine);
    expect(lineExt).toBe(`${url}&openExternalBrowser=1`);
    expect(buildExternalBrowserUrl(lineExt!, iosLine)).toBeNull();
  });

  it("extracts 6-digit OTP cleanly from Alimtalk/SMS messages", () => {
    expect(
      extractSixDigitOtp("[달토사주] 본인확인 인증번호 [482910]를 입력해 주세요. (3분 이내 유효)")
    ).toBe("482910");
    expect(
      extractSixDigitOtp("[달토사주] 인증번호 [123456] (3분 유효)\n@daltosaju.com #123456")
    ).toBe("123456");
    expect(
      extractSixDigitOtp("문의 01012345678 / 인증번호 908172 입니다")
    ).toBe("908172");
    expect(extractSixDigitOtp("12 34 56")).toBe("123456");
    expect(extractSixDigitOtp("abc")).toBe("");
  });

  describe("pending OTP localStorage persistence", () => {
    const store = new Map<string, string>();

    beforeEach(() => {
      store.clear();
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => {
            store.set(key, val);
          },
          removeItem: (key: string) => {
            store.delete(key);
          },
        },
      });
    });

    it("saves and restores unexpired pending OTP state without storing any OTP code", () => {
      const now = 1_700_000_000_000;
      savePendingOtpState({
        phone: "010-1234-5678",
        phoneMasked: "010-****-5678",
        channelLabel: "카카오 알림톡/문자",
        expiresAtMs: now + 180_000,
        cooldownUntilMs: now + 60_000,
      });

      const restored = loadPendingOtpState(now + 10_000);
      expect(restored).toEqual({
        phone: "010-1234-5678",
        phoneMasked: "010-****-5678",
        channelLabel: "카카오 알림톡/문자",
        expiresAtMs: now + 180_000,
        cooldownUntilMs: now + 60_000,
      });

      // Expired state returns null and clears storage
      expect(loadPendingOtpState(now + 181_000)).toBeNull();
      expect(store.size).toBe(0);
    });

    it("clears pending OTP state explicitly", () => {
      const now = 1_700_000_000_000;
      savePendingOtpState({
        phone: "010-1234-5678",
        channelLabel: "문자(SMS)",
        expiresAtMs: now + 180_000,
        cooldownUntilMs: now + 60_000,
      });
      clearPendingOtpState();
      expect(loadPendingOtpState(now + 1_000)).toBeNull();
    });
  });
});
