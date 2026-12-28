"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  Clover,
  FolderOpen,
  HeartHandshake,
  HelpCircle,
  Home,
  Mail,
  Menu,
  Plus,
  Sparkles,
  Ticket,
  UserRound,
  X,
} from "lucide-react";
import { withAssetVersion } from "@/lib/asset-version";
import {
  recommendCarrotPackId,
  type CarrotPackId,
} from "@/lib/carrot-packages";
import { trackFunnelEvent } from "@/lib/funnel-client";
import {
  LOCKED_PREVIEW_NOTICE,
  getMenuCarrotCost,
} from "@/lib/paywall-policy";
import {
  VALID_START_PERSONAS,
  resolveStartDeepLink,
} from "@/lib/start-deeplink";
import {
  BIRTH_HOUR_OPTIONS,
  getKst23ResetCycleKey,
} from "@/lib/saju-constants";
import {
  SAJU_CATALOG_ITEMS,
  applyCatalogMenuOrder,
} from "@/lib/saju-catalog";
import { BUSINESS_INFO } from "@/lib/legal";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  SNS_EVENT_BANNER_CTA,
  SNS_EVENT_BANNER_TEXT,
} from "@/lib/sns-event";
import type { SupportInitialView } from "@/components/SupportCenterModal";
import { HomeReviewMarquee } from "@/components/HomeReviewMarquee";
import { HorizontalScrollStrip } from "@/components/HorizontalScrollStrip";
import { SiteFooter } from "@/components/SiteFooter";
import type {
  CalendarType,
  ChatPersonaId,
  MenuCategory,
  PaymentPlan,
  SajuInput,
  SajuReport,
  SavedSajuProfile,
  WalletProfile,
  WalletState,
} from "@/lib/saju-types";
import { captureUtmFromCurrentUrl, getStoredUtm } from "@/lib/utm";
import { AuraBackground } from "@/components/AuraBackground";
import {
  HeroLuckyPreviewCard,
  HeroSajuPreviewCard,
} from "@/components/HeroPreviewCards";
import {
  LUCKY_RANK_VARIANT_META,
  getLuckyRankByScore,
  getLuckyRankImage,
} from "@/lib/luckyRanks";
import {
  STEM_BG_VARIANT_META,
  getStemBgImage,
  resolveStemVisual,
} from "@/lib/elementVisuals";
import {
  DEFAULT_HERO_PREVIEW,
  pickAndRememberHeroPreview,
  type HeroPreviewSelection,
} from "@/lib/hero-preview";
import { preventKoreanWidow } from "@/lib/text-balance";
import {
  PAYMENT_HISTORY_STORAGE_KEY,
  REDEEMED_COUPONS_STORAGE_KEY,
  WALLET_STORAGE_KEY,
  appendPaymentHistory,
  clearDeviceArchive,
  clearPaymentHistory,
  createProfileId,
  loadLocalArchive,
  upsertLocalArchive,
} from "@/lib/client-storage";
import {
  clearDeviceOrderCaches,
  saveOrderAccessToken,
  upsertRecentOrderBookmark,
} from "@/lib/order-client";
import type { SanitizedOrder } from "@/lib/order-db";
import type { SanitizedWallet } from "@/lib/wallet-db";
import {
  buildWalletAuthHeaders,
  clearWalletSession,
  loadWalletSession,
} from "@/lib/wallet-client";
import type { ChatConsumptionReceipt } from "@/components/SajuChatDrawer";

function isRedactedReport(r: SajuReport | null | undefined): boolean {
  if (!r) return false;
  return (
    r.criticalMistake2027?.detail === LOCKED_PREVIEW_NOTICE ||
    r.compatibility?.dynamicRole === LOCKED_PREVIEW_NOTICE ||
    r.daeunReport?.headline === LOCKED_PREVIEW_NOTICE ||
    r.examReport?.headline === LOCKED_PREVIEW_NOTICE ||
    r.taekilReport?.avoidDatesNote === LOCKED_PREVIEW_NOTICE
  );
}

function isValidPartnerBirthDate(
  dateStr: string,
  calendarType: CalendarType = "solar"
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (y < 1900 || y > 2030 || m < 1 || m > 12 || d < 1) return false;
  if (calendarType === "lunar") return d <= 30;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function normalizePrefillBirthQuery(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  let iso = "";
  if (digits.length === 8) {
    iso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  } else if (digits.length === 6) {
    const yy = Number(digits.slice(0, 2));
    const yyyy = yy <= 26 ? 2000 + yy : 1900 + yy;
    iso = `${yyyy}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`;
  } else {
    return null;
  }
  return isValidPartnerBirthDate(iso, "solar") ? iso : null;
}

const ArchiveModal = dynamic(
  () => import("@/components/ArchiveModal").then((m) => m.ArchiveModal),
  { ssr: false }
);
const ProfileManagerModal = dynamic(
  () =>
    import("@/components/ProfileManagerModal").then(
      (m) => m.ProfileManagerModal
    ),
  { ssr: false }
);
const MyPageDrawer = dynamic(
  () => import("@/components/MyPageDrawer").then((m) => m.MyPageDrawer),
  { ssr: false }
);
const AnalyzingView = dynamic(
  () => import("@/components/AnalyzingView").then((m) => m.AnalyzingView),
  { ssr: false }
);
const ResultView = dynamic(
  () => import("@/components/ResultView").then((m) => m.ResultView),
  { ssr: false }
);
const SajuChatDrawer = dynamic(
  () => import("@/components/SajuChatDrawer").then((m) => m.SajuChatDrawer),
  { ssr: false }
);
const SupportCenterModal = dynamic(
  () =>
    import("@/components/SupportCenterModal").then(
      (m) => m.SupportCenterModal
    ),
  { ssr: false }
);
const ReviewBoardSection = dynamic(
  () =>
    import("@/components/ReviewBoardSection").then(
      (m) => m.ReviewBoardSection
    ),
  { ssr: false }
);
const WalletChargeModal = dynamic(
  () =>
    import("@/components/WalletChargeModal").then((m) => m.WalletChargeModal),
  { ssr: false }
);

type ScreenPhase = "home" | "analyzing" | "result";

const PAYWALL_SCHEMA_VERSION = 2;
const PROFILES_STORAGE_KEY = "sajufact_saved_profiles_v1";
const ACTIVE_PROFILE_STORAGE_KEY = "sajufact_active_profile_id_v1";

const HOME_FAQ_ITEMS = [
  {
    q: "달토사주는 어떤 서비스인가요?",
    a: "달토사주는 생년월일시를 바탕으로 타고난 오행과 자연 물상(큰 소나무·태양·보석 등)을 쉽고 다정하게 풀어드리는 AI 명리 서비스예요. 딱딱한 한자 풀이 대신 현실 맞춤 조언과 부족한 오행을 채워주는 행운 컬러·숫자·사물을 알려드리고, 9:16·4:5 달토 사주 카드와 오늘의 행운카드로 소장할 수 있습니다.",
  },
  {
    q: "달토사주는 로그인·회원가입이 필요한가요? 기기를 바꾸면 당근과 결과지는 어떻게 되나요?",
    a: `회원가입이나 사전 로그인 없이 무료 운세·사주 미리보기는 물론 당근 충전까지 바로 진행할 수 있어요! 결제창에서 본인인증하신 휴대폰 번호로 당근 지갑이 자동 생성·보관되며, 결제 직후 이 기기에서 최대 180일간 로그인 상태가 자동 유지됩니다. 캐시가 지워지거나 다른 기기에서 접속하셨을 때만 같은 번호로 '휴대폰 6자리 문자 인증' 한 번이면 보유 당근·결제한 결과지·1:1 상담 내역이 100% 그대로 복구됩니다. 휴대폰 번호가 변경된 경우 고객센터 이메일(${BUSINESS_INFO.email})로 문의해 주세요.`,
  },
  {
    q: "990원 사주, 정말 990원인가요?",
    a: "네, 정말 990원이에요! 내 사주 카드 기본 #1(9:16·4:5 저장)은 무료로 먼저 받아볼 수 있고, 당근 1개(990원)만 사용하면 990원 사주(내 사주 원국 풀이) 전체 리포트가 한 번에 열리며 내 보관함에서 결제일로부터 최대 1년간 다시 열람할 수 있습니다.",
  },
  {
    q: "사주 해설은 무엇을 근거로 만들어지나요?",
    a: "입력하신 생년월일시(양력·음력·절기 기준)를 전통 만세력 알고리즘으로 계산해 년주·월주·일주·시주 4기둥 8글자와 목·화·토·금·수 오행 비율, 대운·세운 흐름을 산출해요. 이를 방대한 명리 해석 데이터와 AI 분석에 결합해 누구나 이해하기 쉬운 스토리텔링과 현실 조언으로 구성합니다.",
  },
  {
    q: "태어난 시간을 몰라도 사주를 볼 수 있나요?",
    a: "네, 가능합니다. '시간 모름(삼주 분석)'을 선택해도 년주·월주·일주 6글자를 기준으로 오행 분포, 자연 물상, 2027 정미년 세운, 달토 사주 카드 및 오늘의 행운카드를 정밀하게 생성해 드려요. 태어난 시간을 알고 계시다면 입력 시 시주까지 반영되어 더욱 세밀한 풀이를 볼 수 있습니다.",
  },
  {
    q: "무료로 볼 수 있는 건 무엇인가요?",
    a: "오늘의 일진(오늘 운세 총평·오행 흐름)과 오늘의 행운카드 #1(9:16·4:5 사진 저장)을 완전 무료로 이용할 수 있어요! 내 사주 카드 #1은 990원 정밀사주(당근 1개) 결제 시 자동 해금되며, 나머지 #2~#12 스페셜·히든 달토끼 카드는 당근 1개로 중복 없이 다시 뽑아 소장할 수 있습니다. 모든 정밀 사주 리포트 앞부분 30% 미리보기와 매일 밤 11시 무료 수다권 1장(수다 3회)도 제공됩니다.",
  },
  {
    q: "달토 1:1 상담실 수다권과 당근 차감은 어떻게 되나요?",
    a: "매일 밤 11시마다 무료 수다권 1장(수다 3회)이 자동 충전돼요. 무료 수다권을 다 쓰면 수다 채팅에서 당근 1개(990원)를 수다 9회로 교환해 이용할 수 있고, 네트워크 오류로 답변 생성에 실패하면 차감된 수다권·당근은 즉시 자동 반환됩니다.",
  },
  {
    q: "환불 규정은 어떻게 되나요?",
    a: `사용하지 않은 미사용 유료 당근은 결제일로부터 7일 이내 우측 상단 문의하기(?)의 '환불 요청' 메뉴 또는 고객센터 이메일(${BUSINESS_INFO.email})로 접수해 주시면 전액 환불됩니다. 7일 이내 일부 사용한 경우에는 유료 당근 우선 차감·무상 보너스 제외 기준에 따라 잔여 유료 당근만 부분 환불되며, 결제일로부터 7일이 경과한 결제건과 이미 열람·생성한 디지털 사주 리포트는 전자상거래법 제17조에 따라 청약철회가 제한됩니다.`,
  },
  {
    q: "사주를 보면 미래를 알 수 있나요?",
    a: "사주는 정해진 미래를 100% 예언하는 도구가 아니라, 전통 명리 이론과 방대한 사주·운세 빅데이터 패턴을 기반으로 타고난 성향과 시기별 흐름을 참고할 수 있도록 정리해 드리는 콘텐츠예요. 달토사주의 모든 해설은 자기 이해와 가벼운 재미로 즐겨 주시고, 투자·의료·법률 등 중요한 결정은 반드시 본인의 판단과 전문가의 조언을 우선해 주세요.",
  },
];

function buildWalletId(profile: WalletProfile): string {
  const cleanName = (profile.name || "guest").trim().toLowerCase();
  return `w_${cleanName}_${profile.birthDate}_${profile.birthHour}`;
}

function isPhoneBackedWalletId(walletId?: string | null): boolean {
  return Boolean(walletId && walletId.startsWith("wp_"));
}

function readStoredWallet(): WalletState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    if (!parsed?.profile) return null;
    return parsed as WalletState;
  } catch {
    return null;
  }
}

function getTodayKstDateKey(): string {
  const kst = new Date(Date.now() + 9 * 3600000);
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(kst.getUTCDate()).padStart(2, "0")}`;
}

type PendingAction =
  | { type: "menu"; menu: MenuCategory; scrollToSajuCard?: boolean }
  | { type: "chat"; context?: string; personaId?: ChatPersonaId }
  | null;

export default function HomePage() {
  const router = useRouter();
  const [phase, setPhase] = useState<ScreenPhase>("home");

  // 180일 HttpOnly 휴대폰 OTP 인증 세션 상태
  const [authenticatedPhoneMasked, setAuthenticatedPhoneMasked] = useState("");
  const [sessionChecked, setSessionChecked] = useState(false);
  const authPhoneRef = useRef("");
  const lastSessionSyncAtRef = useRef(0);

  // 저장된 다중 사주 프로필 (기기 로컬 보관)
  const [savedProfiles, setSavedProfiles] = useState<SavedSajuProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // 궁합 스캔 상대방 정보
  const [compatSheetOpen, setCompatSheetOpen] = useState(false);
  useBodyScrollLock(compatSheetOpen);
  const [analyzingMenu, setAnalyzingMenu] = useState<MenuCategory | null>(null);
  const [partnerName, setPartnerName] = useState("");
  const [partnerBirthDate, setPartnerBirthDate] = useState("");
  const [partnerCalendarType, setPartnerCalendarType] =
    useState<CalendarType>("solar");
  const [partnerBirthHour, setPartnerBirthHour] = useState("unknown");
  const [partnerRelation, setPartnerRelation] = useState<string>("연인");
  const [compatError, setCompatError] = useState<string | null>(null);
  const [compatErrorSeq, setCompatErrorSeq] = useState(0);
  const [pageNotice, setPageNotice] = useState<string | null>(null);
  const pageNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showPageNotice = useCallback((msg: string) => {
    setPageNotice(msg);
    if (pageNoticeTimerRef.current) clearTimeout(pageNoticeTimerRef.current);
    pageNoticeTimerRef.current = setTimeout(() => {
      setPageNotice(null);
      pageNoticeTimerRef.current = null;
    }, 3400);
  }, []);
  useEffect(() => {
    return () => {
      if (pageNoticeTimerRef.current) clearTimeout(pageNoticeTimerRef.current);
    };
  }, []);
  const [inviterBanner, setInviterBanner] = useState<{
    name: string;
    birth: string;
  } | null>(null);

  // 지갑 상태 (무료 수다권 1일 1장 + 당근 코인)
  const [wallet, setWallet] = useState<WalletState>({
    walletId: "w_guest_1996-05-14_unknown",
    profile: {
      name: "",
      gender: "female",
      birthDate: "1996-05-14",
      calendarType: "solar",
      birthHour: "unknown",
    },
    coins: 0,
    freeChatTickets: 1,
    chatFollowUpCredits: 0,
    lastFreeResetKey: "",
    unlockedReportIds: [],
    paywallVersion: PAYWALL_SCHEMA_VERSION,
  });
  const walletRef = useRef<WalletState>(wallet);
  const lastSyncedServerProfileKeyRef = useRef<string>("");
  const serverProfileIsPlaceholderRef = useRef<boolean>(false);
  const [homeTab, setHomeTab] = useState<"today" | "reports" | "faq">("reports");
  const [homeReviewBoardOpen, setHomeReviewBoardOpen] = useState(false);
  const [reviewMarqueeVersion, setReviewMarqueeVersion] = useState(0);
  const bottomReviewSectionRef = useRef<HTMLDivElement | null>(null);
  const [heroPreview, setHeroPreview] = useState<HeroPreviewSelection | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setHeroPreview(pickAndRememberHeroPreview());
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeHeroPreview = heroPreview ?? DEFAULT_HERO_PREVIEW;
  const previewReady = heroPreview !== null;
  const previewLuckyScore = activeHeroPreview.luckyScore;
  const previewLuckyVariant = activeHeroPreview.luckyVariant;
  const previewLuckyFrame = activeHeroPreview.luckyFrame;
  const previewStemTheme = activeHeroPreview.stemTheme;
  const previewStemVariant = activeHeroPreview.stemVariant;
  const previewSajuFrame = activeHeroPreview.sajuFrame;
  const previewFallbackGender = activeHeroPreview.fallbackGender;

  const previewLuckyRank = getLuckyRankByScore(previewLuckyScore);
  const previewLuckyVariantMeta = LUCKY_RANK_VARIANT_META[previewLuckyVariant];
  const previewStemVariantMeta = STEM_BG_VARIANT_META[previewStemVariant];
  const selectHomeTab = (tab: "today" | "reports" | "faq") => {
    setHomeTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openAndScrollToBottomReviews = () => {
    setHomeReviewBoardOpen(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        bottomReviewSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    });
  };
  const [catalogFilter, setCatalogFilter] = useState<
    "all" | "basic" | "love" | "timing"
  >("all");
  const [catalogMenuOrder, setCatalogMenuOrder] = useState<
    MenuCategory[] | null
  >(null);
  const [catalogOrderLoaded, setCatalogOrderLoaded] = useState(false);
  const orderedCatalogItems = useMemo(
    () =>
      applyCatalogMenuOrder(SAJU_CATALOG_ITEMS, catalogMenuOrder, {
        markPopular: catalogOrderLoaded,
      }),
    [catalogMenuOrder, catalogOrderLoaded]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/catalog/order");
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          orderedMenuIds?: MenuCategory[];
        };
        if (
          active &&
          data.ok &&
          Array.isArray(data.orderedMenuIds) &&
          data.orderedMenuIds.length > 0
        ) {
          setCatalogMenuOrder(data.orderedMenuIds);
        }
      } catch {
        // silent fallback to default catalog order
      } finally {
        if (active) setCatalogOrderLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const [report, setReport] = useState<SajuReport | null>(null);
  const [paidPlan, setPaidPlan] = useState<PaymentPlan | null>(null);
  const [resultInitialTab, setResultInitialTab] = useState<
    "deep" | "today" | "core" | "card" | "flow" | undefined
  >(undefined);
  const [resultScrollToSajuCard, setResultScrollToSajuCard] = useState(false);
  const [keeperPhone, setKeeperPhone] = useState<string>("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargeInitialTab, setChargeInitialTab] = useState<"charge" | "coupon">("charge");
  const [chargeInitialPackId, setChargeInitialPackId] =
    useState<CarrotPackId>("pack_1");
  const [chargeRequiredCoins, setChargeRequiredCoins] = useState<
    number | undefined
  >(undefined);
  const [chargeContextLabel, setChargeContextLabel] = useState<
    string | undefined
  >(undefined);

  const openChargeWithPack = (packId?: CarrotPackId) => {
    const cur = walletRef.current;
    setChargeInitialTab("charge");
    setChargeRequiredCoins(undefined);
    setChargeContextLabel(undefined);
    setChargeInitialPackId(
      packId ??
        recommendCarrotPackId({
          currentCoins: cur.coins,
          hasPurchaseHistory: cur.unlockedReportIds.length > 0,
        })
    );
    setChargeOpen(true);
  };

  const openCouponModal = () => {
    setChargeInitialTab("coupon");
    setChargeRequiredCoins(undefined);
    setChargeContextLabel(undefined);
    setChargeOpen(true);
  };

  const openChargeForNeed = (
    requiredCoins: number,
    contextLabel?: string
  ) => {
    const cur = walletRef.current;
    setChargeInitialTab("charge");
    setChargeRequiredCoins(requiredCoins);
    setChargeContextLabel(contextLabel);
    setChargeInitialPackId(
      recommendCarrotPackId({
        requiredCoins,
        currentCoins: cur.coins,
        hasPurchaseHistory: cur.unlockedReportIds.length > 0,
      })
    );
    setChargeOpen(true);
  };
  const [chatOpen, setChatOpen] = useState(false);
  const [chatContext, setChatContext] = useState<string | undefined>(undefined);
  const [chatInitialPersonaId, setChatInitialPersonaId] = useState<
    ChatPersonaId | undefined
  >(undefined);
  const [autoRunDeepLink, setAutoRunDeepLink] = useState<{
    menu: MenuCategory;
    profile: SavedSajuProfile;
  } | null>(null);
  const [isRestoringUrl, setIsRestoringUrl] = useState(false);
  const [profileInitialForm, setProfileInitialForm] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportInitialView, setSupportInitialView] =
    useState<SupportInitialView>("hub");
  const openSupportModal = (view: SupportInitialView = "hub") => {
    setSupportInitialView(view);
    setSupportOpen(true);
  };
  const [menuOpen, setMenuOpen] = useState(false);

  const uiDepth =
    (phase !== "home" ? 1 : 0) +
    (supportOpen ? 1 : 0) +
    (menuOpen ? 1 : 0) +
    (chargeOpen ? 1 : 0) +
    (archiveOpen ? 1 : 0) +
    (profileModalOpen ? 1 : 0) +
    (chatOpen ? 1 : 0) +
    (compatSheetOpen ? 1 : 0);

  const pushedDepthRef = useRef(0);
  const ignorePopCountRef = useRef(0);
  const isHandlingPopRef = useRef(false);
  const isRouteNavigatingRef = useRef(false);
  const markRouteNavigating = () => {
    isRouteNavigatingRef.current = true;
  };
  const navStateRef = useRef({
    phase,
    supportOpen,
    menuOpen,
    chargeOpen,
    archiveOpen,
    profileModalOpen,
    chatOpen,
    compatSheetOpen,
  });

  useEffect(() => {
    navStateRef.current = {
      phase,
      supportOpen,
      menuOpen,
      chargeOpen,
      archiveOpen,
      profileModalOpen,
      chatOpen,
      compatSheetOpen,
    };
  });

  useEffect(() => {
    const handlePopState = () => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      pushedDepthRef.current = Math.max(0, pushedDepthRef.current - 1);
      isHandlingPopRef.current = true;

      const cur = navStateRef.current;
      if (cur.supportOpen) {
        setSupportOpen(false);
      } else if (cur.menuOpen) {
        setMenuOpen(false);
      } else if (cur.chargeOpen) {
        setChargeOpen(false);
      } else if (cur.archiveOpen) {
        setArchiveOpen(false);
      } else if (cur.profileModalOpen) {
        setProfileModalOpen(false);
        setProfileInitialForm(false);
        setPendingAction(null);
      } else if (cur.chatOpen) {
        setChatOpen(false);
      } else if (cur.compatSheetOpen) {
        setCompatSheetOpen(false);
      } else if (cur.phase !== "home") {
        setPhase("home");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };

    const handlePageShow = () => {
      isRouteNavigatingRef.current = false;
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || isRouteNavigatingRef.current) return;

    const hasPersistedOrderId = Boolean(
      phase === "result" && report?.id && /^DT-/i.test(report.id)
    );

    if (isHandlingPopRef.current) {
      isHandlingPopRef.current = false;
      if (
        uiDepth === 0 &&
        phase === "home" &&
        window.location.search.includes("saved=")
      ) {
        try {
          window.history.replaceState(window.history.state, "", "/");
        } catch {}
      }
      return;
    }

    if (uiDepth > pushedDepthRef.current) {
      const nextUrl =
        hasPersistedOrderId && report?.id
          ? `/?saved=${encodeURIComponent(report.id)}`
          : window.location.search.includes("saved=")
            ? "/"
            : `${window.location.pathname}${window.location.search}`;
      for (let d = pushedDepthRef.current + 1; d <= uiDepth; d += 1) {
        try {
          window.history.pushState({ daltoNav: true, depth: d }, "", nextUrl);
        } catch {}
      }
      pushedDepthRef.current = uiDepth;
    } else if (uiDepth < pushedDepthRef.current) {
      const diff = pushedDepthRef.current - uiDepth;
      pushedDepthRef.current = uiDepth;
      ignorePopCountRef.current += 1;
      window.history.go(-diff);
    } else if (hasPersistedOrderId && report?.id) {
      try {
        window.history.replaceState(
          window.history.state,
          "",
          `/?saved=${encodeURIComponent(report.id)}`
        );
      } catch {}
    } else if (window.location.search.includes("saved=")) {
      try {
        window.history.replaceState(window.history.state, "", "/");
      } catch {}
    }
  }, [uiDepth, phase, report?.id]);

  const activeProfile =
    savedProfiles.find((p) => p.id === activeProfileId) ??
    savedProfiles[0] ??
    null;

  const previewGender = activeProfile?.gender ?? previewFallbackGender;

  const previewLuckyImage = getLuckyRankImage(
    previewLuckyRank,
    previewLuckyVariant,
    previewGender
  );

  const previewStemImage = previewGender
    ? getStemBgImage(
        previewStemTheme.themeKey,
        previewGender,
        previewStemVariant
      )
    : resolveStemVisual(
        previewStemTheme.stemHanja,
        undefined,
        previewStemVariant
      ).bgImage;

  const isPlaceholderClientProfile = useCallback(
    (p?: { name?: string; birthDate?: string } | null): boolean => {
      const name = (p?.name || "").trim();
      const birth = (p?.birthDate || "").trim();
      if (
        !name ||
        name === "달토회원" ||
        name === "회원" ||
        name === "고객" ||
        name === "익명" ||
        name === "사용자" ||
        name === "달토" ||
        name === "이름 미입력"
      ) {
        return true;
      }
      return !/^\d{4}-\d{2}-\d{2}$/.test(birth);
    },
    []
  );

  const syncPhoneWalletProfile = useCallback(
    (prof: WalletProfile, walletIdOverride?: string) => {
      if (isPlaceholderClientProfile(prof)) return;
      const effectiveWalletId = walletIdOverride || walletRef.current.walletId;
      const isAuthed =
        Boolean(authPhoneRef.current) ||
        Boolean(loadWalletSession()) ||
        isPhoneBackedWalletId(effectiveWalletId);
      if (!isAuthed) return;

      const syncKey = `${effectiveWalletId}|${prof.name.trim()}|${prof.birthDate}|${prof.gender}|${prof.calendarType}|${prof.birthHour}`;
      if (lastSyncedServerProfileKeyRef.current === syncKey) return;
      lastSyncedServerProfileKeyRef.current = syncKey;

      void fetch("/api/wallet/me", {
        method: "PATCH",
        headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ profile: prof }),
      })
        .then(async (res) => {
          if (!res.ok) {
            lastSyncedServerProfileKeyRef.current = "";
            return;
          }
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            wallet?: SanitizedWallet;
          };
          if (data.ok && data.wallet) {
            serverProfileIsPlaceholderRef.current = isPlaceholderClientProfile(
              data.wallet.profile
            );
          }
        })
        .catch(() => {
          lastSyncedServerProfileKeyRef.current = "";
        });
    },
    [isPlaceholderClientProfile]
  );

  const applyServerWallet = useCallback(
    (serverWallet: SanitizedWallet): WalletState => {
      const prev = walletRef.current;
      const isSameWallet = prev.walletId === serverWallet.walletId;
      const serverIsPlaceholder = isPlaceholderClientProfile(
        serverWallet.profile
      );
      serverProfileIsPlaceholderRef.current = serverIsPlaceholder;

      const resolvedProfile: WalletProfile = !serverIsPlaceholder
        ? isPlaceholderClientProfile(prev.profile) || !isSameWallet
          ? serverWallet.profile
          : prev.profile
        : prev.profile;

      const next: WalletState = {
        ...prev,
        walletId: serverWallet.walletId,
        profile: resolvedProfile,
        coins: serverWallet.coins,
        freeChatTickets: serverWallet.freeChatTickets,
        chatFollowUpCredits: serverWallet.chatFollowUpCredits,
        lastFreeResetKey: serverWallet.lastFreeResetKey,
        // 다른 계정(또는 비로그인 캐시)에서 전환 시 이전 계정의 해금 기록이 섞이지 않도록 서버 원장 기준으로 교체
        unlockedReportIds: isSameWallet
          ? Array.from(
              new Set([
                ...prev.unlockedReportIds,
                ...serverWallet.unlockedReportIds,
              ])
            )
          : [...serverWallet.unlockedReportIds],
        paywallVersion: PAYWALL_SCHEMA_VERSION,
      };
      walletRef.current = next;
      setWallet(next);
      try {
        localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }

      // 서버 지갑이 임시 기본값("달토회원" / 1996-05-14)이면 로컬에 저장된 실제 본인 프로필로 자동 동기화
      if (serverIsPlaceholder && typeof window !== "undefined") {
        let candidate: WalletProfile | null = null;
        try {
          const rawProfiles = localStorage.getItem(PROFILES_STORAGE_KEY);
          if (rawProfiles) {
            const parsed = JSON.parse(rawProfiles) as SavedSajuProfile[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              const preferred =
                parsed.find((p) => p.relation === "본인") ?? parsed[0];
              if (preferred && !isPlaceholderClientProfile(preferred)) {
                candidate = {
                  name: preferred.name,
                  gender: preferred.gender,
                  birthDate: preferred.birthDate,
                  calendarType: preferred.calendarType,
                  birthHour: preferred.birthHour,
                };
              }
            }
          }
        } catch {
          // ignore storage parse error
        }
        if (!candidate && !isPlaceholderClientProfile(prev.profile)) {
          candidate = prev.profile;
        }
        if (candidate) {
          syncPhoneWalletProfile(candidate, serverWallet.walletId);
        }
      }

      return next;
    },
    [isPlaceholderClientProfile, syncPhoneWalletProfile]
  );

  const clearUnauthenticatedWalletCoins = useCallback(() => {
    authPhoneRef.current = "";
    setAuthenticatedPhoneMasked("");
    const cur = walletRef.current;
    const needsWalletIdReset = isPhoneBackedWalletId(cur.walletId);
    const needsCoinReset = cur.coins !== 0;
    if (!needsWalletIdReset && !needsCoinReset) return;
    const next: WalletState = {
      ...cur,
      walletId: needsWalletIdReset ? buildWalletId(cur.profile) : cur.walletId,
      coins: 0,
    };
    walletRef.current = next;
    setWallet(next);
    try {
      localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  }, []);

  const syncServerWalletSpend = async (payload: {
    action:
      | "unlock_report"
      | "unlock_today_card"
      | "unlock_compat"
      | "redraw_card"
      | "exchange_chat"
      | "spend_chat";
    cost?: number;
    unlockKey?: string;
    exchangeQty?: number;
    input?: SajuInput;
    report?: SajuReport;
  }): Promise<{
    ok: boolean;
    status: number;
    wallet?: SanitizedWallet;
    report?: SajuReport;
    compatibility?: SajuReport["compatibility"];
    order?: {
      orderCode: string;
      accessToken: string;
      order: SanitizedOrder;
    };
    error?: string;
  }> => {
    try {
      // HttpOnly 쿠키 세션을 우선 신뢰해 로그인 직후·보관함 로그인 등 모든 경로에서 서버 주문/차감 동기화 보장
      const res = await fetch("/api/wallet/spend", {
        method: "POST",
        headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          ...payload,
          utm: getStoredUtm(),
        }),
      });
      if (res.status === 401) {
        clearWalletSession();
        clearUnauthenticatedWalletCoins();
        return { ok: false, status: 401 };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        coins?: number;
        wallet?: SanitizedWallet;
        report?: SajuReport;
        compatibility?: SajuReport["compatibility"];
        error?: string;
        order?: {
          orderCode: string;
          accessToken: string;
          order: SanitizedOrder;
        };
      };
      if (res.status === 402 && typeof data.coins === "number") {
        const next: WalletState = {
          ...walletRef.current,
          coins: Math.max(0, data.coins),
        };
        walletRef.current = next;
        setWallet(next);
        try {
          localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return { ok: false, status: 402, error: data.error };
      }
      if (res.ok && data.ok) {
        if (data.wallet) {
          applyServerWallet(data.wallet);
        }
        if (data.order?.orderCode && data.order.accessToken) {
          saveOrderAccessToken(data.order.orderCode, data.order.accessToken);
          const o = data.order.order;
          upsertRecentOrderBookmark({
            orderCode: o.orderCode,
            userName: o.userName,
            birthDate: o.birthDate,
            menu: o.menu,
            dominantElement: o.dominantElement,
            oneLineFact: o.report?.oneLineFact,
            paidPlan: o.paidPlan,
            hasPin: o.hasPin,
            phoneMasked: o.phoneMasked,
            createdAt: o.createdAt,
            visitedAt: new Date().toISOString(),
          });
        }
        return {
          ok: true,
          status: res.status,
          wallet: data.wallet,
          report: data.order?.order?.report ?? data.report,
          compatibility:
            data.compatibility ??
            data.order?.order?.report?.compatibility ??
            data.report?.compatibility,
          order: data.order,
        };
      }
      return { ok: false, status: res.status, error: data.error };
    } catch {
      return { ok: false, status: 0 };
    }
  };

  const updateWallet = (
    updater: (prev: WalletState) => WalletState
  ): WalletState => {
    const rawNext = updater(walletRef.current);
    const isAuthedWallet =
      Boolean(authPhoneRef.current) ||
      Boolean(loadWalletSession()) ||
      isPhoneBackedWalletId(rawNext.walletId);
    const next: WalletState = isAuthedWallet
      ? rawNext
      : { ...rawNext, coins: 0 };
    walletRef.current = next;
    setWallet(next);
    try {
      localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    if (!isPhoneBackedWalletId(next.walletId)) {
      void fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      }).catch(() => {});
    }
    return next;
  };

  useEffect(() => {
    let active = true;

    const mergeFromStorageIfPresent = (): WalletState => {
      const stored = readStoredWallet();
      if (!stored) return walletRef.current;
      const isAuthedOrPhone =
        Boolean(authPhoneRef.current) ||
        Boolean(loadWalletSession()) ||
        isPhoneBackedWalletId(stored.walletId);
      const normalized: WalletState = {
        ...walletRef.current,
        ...stored,
        coins: isAuthedOrPhone ? Math.max(0, Number(stored.coins ?? 0)) : 0,
        freeChatTickets: Math.max(0, Number(stored.freeChatTickets ?? 0)),
        chatFollowUpCredits: Math.max(0, Number(stored.chatFollowUpCredits ?? 0)),
        unlockedReportIds: Array.isArray(stored.unlockedReportIds)
          ? stored.unlockedReportIds
          : walletRef.current.unlockedReportIds,
      };
      const cur = walletRef.current;
      const changed =
        cur.walletId !== normalized.walletId ||
        cur.coins !== normalized.coins ||
        cur.freeChatTickets !== normalized.freeChatTickets ||
        (cur.chatFollowUpCredits ?? 0) !== (normalized.chatFollowUpCredits ?? 0) ||
        cur.lastFreeResetKey !== normalized.lastFreeResetKey ||
        cur.unlockedReportIds.length !== normalized.unlockedReportIds.length;
      if (changed) {
        walletRef.current = normalized;
        setWallet(normalized);
      }
      return normalized;
    };

    const syncCountdownAndRecharge = () => {
      if (!active) return;
      const cycleKey = getKst23ResetCycleKey();
      // 23시 무료 수다권 리셋 전 localStorage 최신값을 먼저 병합해 구 탭이 최신 당근 잔액을 덮어쓰지 않도록 보호
      const cur = mergeFromStorageIfPresent();
      if (cur.lastFreeResetKey && cur.lastFreeResetKey !== cycleKey) {
        updateWallet((prev) => ({
          ...prev,
          freeChatTickets: Math.max(1, prev.freeChatTickets ?? 0),
          lastFreeResetKey: cycleKey,
        }));
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (!active || e.key !== WALLET_STORAGE_KEY) return;
      if (!e.newValue) {
        clearUnauthenticatedWalletCoins();
        return;
      }
      const next = mergeFromStorageIfPresent();
      if (!isPhoneBackedWalletId(next.walletId) && authPhoneRef.current) {
        authPhoneRef.current = "";
        setAuthenticatedPhoneMasked("");
      }
    };

    const handleVisibility = () => {
      if (!active || document.visibilityState !== "visible") return;
      syncCountdownAndRecharge();
      const now = Date.now();
      const shouldResyncServer =
        Boolean(authPhoneRef.current) ||
        Boolean(loadWalletSession()) ||
        isPhoneBackedWalletId(walletRef.current.walletId) ||
        walletRef.current.coins > 0;
      if (shouldResyncServer && now - lastSessionSyncAtRef.current >= 15_000) {
        lastSessionSyncAtRef.current = now;
        void fetch("/api/auth/otp/session", {
          credentials: "include",
          cache: "no-store",
        })
          .then(async (res) => {
            if (!active) return;
            const data = (await res.json()) as {
              ok?: boolean;
              authenticated?: boolean;
              phoneMasked?: string;
              wallet?: SanitizedWallet | null;
            };
            if (res.ok && data.ok && data.authenticated) {
              const masked = data.phoneMasked || "인증됨";
              authPhoneRef.current = masked;
              setAuthenticatedPhoneMasked(masked);
              if (data.wallet) {
                applyServerWallet(data.wallet);
              }
              return;
            }
            if (res.ok && data.ok && !data.authenticated && !loadWalletSession()) {
              clearUnauthenticatedWalletCoins();
            }
          })
          .catch(() => {});
      }
    };

    queueMicrotask(syncCountdownAndRecharge);
    const timer = setInterval(syncCountdownAndRecharge, 30000);
    window.addEventListener("storage", handleStorage);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("storage", handleStorage);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [applyServerWallet, clearUnauthenticatedWalletCoins]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active || typeof window === "undefined") return;

      // 1) 로컬 지갑 로드 (매일 밤 11시 무료 수다권 리셋; 비로그인 게스트의 로컬 잔여 당근은 항상 0으로 정리)
      const cycleKey = getKst23ResetCycleKey();
      try {
        const rawWallet = localStorage.getItem(WALLET_STORAGE_KEY);
        if (rawWallet) {
          const parsed = JSON.parse(rawWallet) as WalletState;
          if (parsed?.profile) {
            const needsReset = parsed.lastFreeResetKey !== cycleKey;
            const needsPaywallMigration =
              parsed.paywallVersion !== PAYWALL_SCHEMA_VERSION;
            const isPhoneWallet = isPhoneBackedWalletId(parsed.walletId);
            const sanitizedCoins = isPhoneWallet
              ? Math.max(0, Number(parsed.coins ?? 0))
              : 0;
            const hadStaleGuestCoins =
              !isPhoneWallet && Number(parsed.coins ?? 0) !== 0;
            const loadedWallet: WalletState = {
              ...parsed,
              coins: sanitizedCoins,
              freeChatTickets: needsReset
                ? Math.max(1, parsed.freeChatTickets ?? 0)
                : (parsed.freeChatTickets ?? 0),
              lastFreeResetKey: cycleKey,
              unlockedReportIds: needsPaywallMigration
                ? []
                : (parsed.unlockedReportIds ?? []),
              paywallVersion: PAYWALL_SCHEMA_VERSION,
            };
            walletRef.current = loadedWallet;
            setWallet(loadedWallet);
            if (needsReset || needsPaywallMigration || hadStaleGuestCoins) {
              try {
                localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(loadedWallet));
              } catch {}
            }
            if (needsPaywallMigration && !isPhoneWallet) {
              void fetch("/api/wallet", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(loadedWallet),
              }).catch(() => {});
            }
          }
        } else {
          updateWallet((prev) => ({
            ...prev,
            coins: 0,
            freeChatTickets: 1,
            lastFreeResetKey: cycleKey,
            paywallVersion: PAYWALL_SCHEMA_VERSION,
          }));
        }
      } catch {
        // ignore invalid wallet storage
      }

      // 1-2) 180일 HttpOnly 휴대폰 OTP 세션 쿠키(또는 기존 지갑 토큰)로 서버 원장에서 최신 당근 잔액 동기화
      lastSessionSyncAtRef.current = Date.now();
      void fetch("/api/auth/otp/session", {
        credentials: "include",
        cache: "no-store",
      })
        .then(async (res) => {
          if (!active) return;
          const data = (await res.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            phoneMasked?: string;
            wallet?: SanitizedWallet | null;
          };
          if (res.ok && data.ok && data.authenticated) {
            const masked = data.phoneMasked || "인증됨";
            authPhoneRef.current = masked;
            setAuthenticatedPhoneMasked(masked);
            if (data.wallet) {
              applyServerWallet(data.wallet);
            }
            return;
          }
          if (loadWalletSession()) {
            const meRes = await fetch("/api/wallet/me", {
              headers: buildWalletAuthHeaders(),
              credentials: "include",
              cache: "no-store",
            });
            if (!active) return;
            if (meRes.status === 401) {
              clearWalletSession();
              clearUnauthenticatedWalletCoins();
              return;
            }
            const meData = (await meRes.json()) as {
              ok?: boolean;
              wallet?: SanitizedWallet;
            };
            if (meRes.ok && meData.ok && meData.wallet) {
              applyServerWallet(meData.wallet);
              return;
            }
          }
          if (res.ok && data.ok && !data.authenticated) {
            clearUnauthenticatedWalletCoins();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSessionChecked(true);
        });

      // 2) 저장된 프로필 수첩 로드 (비로그인 기기 로컬 저장, 기존 로그인 키 하위 호환 마이그레이션 포함)
      let resolvedInitialProfile: SavedSajuProfile | null = null;
      try {
        let localProfs: SavedSajuProfile[] = [];
        const rawProfs = localStorage.getItem(PROFILES_STORAGE_KEY);
        if (rawProfs) {
          const parsedProfs = JSON.parse(rawProfs) as SavedSajuProfile[];
          if (Array.isArray(parsedProfs)) {
            localProfs = parsedProfs;
          }
        }
        // 기존 간편로그인 세션에 저장되어 있던 로컬 프로필이 있으면 비로그인 수첩으로 자동 통합
        if (localProfs.length === 0) {
          const rawOldSession = localStorage.getItem("sajufact_account_session_v1");
          if (rawOldSession) {
            try {
              const oldAcc = (JSON.parse(rawOldSession) as { accountKey?: string })
                ?.accountKey;
              if (oldAcc) {
                const rawOldProfs = localStorage.getItem(
                  `${PROFILES_STORAGE_KEY}_${oldAcc}`
                );
                if (rawOldProfs) {
                  const parsedOld = JSON.parse(rawOldProfs) as SavedSajuProfile[];
                  if (Array.isArray(parsedOld) && parsedOld.length > 0) {
                    localProfs = parsedOld;
                    localStorage.setItem(
                      PROFILES_STORAGE_KEY,
                      JSON.stringify(parsedOld)
                    );
                  }
                }
              }
            } catch {}
            localStorage.removeItem("sajufact_account_session_v1");
          }
        }
        if (localProfs.length > 0) {
          setSavedProfiles(localProfs);
        }
        const savedActiveId = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
        if (savedActiveId) {
          setActiveProfileId(savedActiveId);
          resolvedInitialProfile =
            localProfs.find((p) => p.id === savedActiveId) ?? localProfs[0] ?? null;
        } else if (localProfs[0]) {
          setActiveProfileId(localProfs[0].id);
          resolvedInitialProfile = localProfs[0];
        }
      } catch {
        // ignore invalid saved profiles
      }

      // 3) UTM 7일 추적 캡처 + URL 딥링크(?b1= / ?b2= / ?inviter= / ?saved= / ?support=1 / ?start= / ?persona=) 처리
      captureUtmFromCurrentUrl();
      const params = new URLSearchParams(window.location.search);
      const prefillB1 = normalizePrefillBirthQuery(
        params.get("b1") || params.get("birth")
      );
      const prefillB2 = normalizePrefillBirthQuery(params.get("b2"));
      const inviter = params.get("inviter");
      const inviterBirth = params.get("inviterBirth");
      const savedId = params.get("saved");
      const supportParam = params.get("support");
      const startParam = (
        params.get("start") ||
        params.get("menu") ||
        (prefillB1 ? (prefillB2 ? "compat" : "newyear2027") : "")
      )
        .trim()
        .toLowerCase();
      const personaRaw = (params.get("persona") || "").trim().toLowerCase();
      const startPersona = VALID_START_PERSONAS.has(personaRaw as ChatPersonaId)
        ? (personaRaw as ChatPersonaId)
        : undefined;

      // DM 컨시어지 ?b1=YYYYMMDD(&b2=YYYYMMDD) 자동 프리필 프로필 생성/활성화 (입력 이탈 0%)
      if (prefillB1) {
        let currentStoredProfs: SavedSajuProfile[] = [];
        try {
          const rawStored = localStorage.getItem(PROFILES_STORAGE_KEY);
          if (rawStored) {
            const parsed = JSON.parse(rawStored) as SavedSajuProfile[];
            if (Array.isArray(parsed)) currentStoredProfs = parsed;
          }
        } catch {}
        const existingMatch = currentStoredProfs.find(
          (p) => p.birthDate === prefillB1 && p.calendarType === "solar"
        );
        const dmProfile: SavedSajuProfile = existingMatch ?? {
          id: createProfileId(),
          name: resolvedInitialProfile?.name?.trim() || "나",
          gender: resolvedInitialProfile?.gender || "female",
          birthDate: prefillB1,
          calendarType: "solar",
          birthHour: resolvedInitialProfile?.birthHour || "unknown",
          relation: "본인",
        };
        resolvedInitialProfile = dmProfile;
        setSavedProfiles((prev) => {
          const exists = prev.some((p) => p.id === dmProfile.id);
          const next = exists ? prev : [dmProfile, ...prev];
          try {
            localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
            localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, dmProfile.id);
          } catch {}
          return next;
        });
        setActiveProfileId(dmProfile.id);
        updateWallet((prev) => ({
          ...prev,
          profile: {
            name: dmProfile.name,
            gender: dmProfile.gender,
            birthDate: dmProfile.birthDate,
            calendarType: dmProfile.calendarType,
            birthHour: dmProfile.birthHour,
          },
        }));
        if (prefillB2) {
          setPartnerName((prev) => prev.trim() || "그 사람");
          setPartnerBirthDate(prefillB2);
          setPartnerCalendarType("solar");
        }
      }

      if (inviter && inviterBirth) {
        setInviterBanner({ name: inviter, birth: inviterBirth });
        setPartnerName(inviter);
        setPartnerBirthDate(inviterBirth);
        setPartnerCalendarType("solar");
        setCompatSheetOpen(true);
        setHomeTab("reports");
      } else if (savedId) {
        if (/^DT-/i.test(savedId)) {
          // 영구 주문번호(?saved=DT-...) 공유 링크는 PIN/OTP 보호가 적용된 /result/<orderCode>로 이동
          setIsRestoringUrl(true);
          router.replace(`/result/${encodeURIComponent(savedId)}`);
        } else {
          // 로컬 미리보기 ID(sf-...) 새로고침 시 404 리다이렉트 대신 로컬 보관함에서 안전 복원
          const localSaved = loadLocalArchive().find(
            (item) => item.report.id === savedId
          );
          if (localSaved) {
            const isFullUnlocked =
              localSaved.report.input.menu === "today"
                ? walletRef.current.unlockedReportIds.includes(
                    `unlock_today_${localSaved.report.id}`
                  )
                : walletRef.current.unlockedReportIds.includes(
                    localSaved.report.id
                  );
            setReport(localSaved.report);
            setPaidPlan(isFullUnlocked ? "allinone" : null);
            setKeeperPhone(localSaved.keeperPhone ?? "");
            setPhase("result");
          }
          try {
            window.history.replaceState(window.history.state, "", "/");
          } catch {}
        }
      } else if (supportParam === "1") {
        openSupportModal("hub");
      } else if (supportParam === "sns") {
        openSupportModal("sns_event");
      } else if (startParam) {
        const resolvedStart = resolveStartDeepLink(startParam);
        if (resolvedStart?.kind === "mypage") {
          setMenuOpen(true);
        } else if (resolvedStart?.kind === "chat") {
          setChatInitialPersonaId(startPersona);
          if (resolvedInitialProfile) {
            setChatContext(undefined);
            setChatOpen(true);
          } else {
            setPendingAction({ type: "chat", personaId: startPersona });
            setProfileInitialForm(true);
            setProfileModalOpen(true);
          }
        } else if (resolvedStart?.kind === "tab") {
          setHomeTab(resolvedStart.homeTab);
        } else if (resolvedStart?.kind === "menu") {
          const targetMenu = resolvedStart.menu;
          setHomeTab(resolvedStart.homeTab);
          if (targetMenu === "compatibility") {
            if (resolvedInitialProfile) {
              setCompatSheetOpen(true);
            } else {
              setPendingAction({ type: "menu", menu: "compatibility" });
              setProfileInitialForm(true);
              setProfileModalOpen(true);
            }
          } else if (resolvedInitialProfile) {
            setAutoRunDeepLink({
              menu: targetMenu,
              profile: resolvedInitialProfile,
            });
          } else {
            setPendingAction({ type: "menu", menu: targetMenu });
            setProfileInitialForm(true);
            setProfileModalOpen(true);
          }
        }
      }
    });
    return () => {
      active = false;
    };
  }, [router, applyServerWallet, clearUnauthenticatedWalletCoins]);

  const activateSavedProfile = (
    prof: SavedSajuProfile,
    options?: { preservePartner?: boolean }
  ) => {
    setActiveProfileId(prof.id);
    if (!options?.preservePartner) {
      setPartnerName("");
      setPartnerBirthDate("");
      setPartnerCalendarType("solar");
      setPartnerBirthHour("unknown");
      setPartnerRelation("연인");
      setCompatSheetOpen(false);
      setCompatError(null);
    }
    try {
      localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, prof.id);
    } catch {}

    const walletProfile: WalletProfile = {
      name: prof.name,
      gender: prof.gender,
      birthDate: prof.birthDate,
      calendarType: prof.calendarType,
      birthHour: prof.birthHour,
    };
    const prevProfileWasPlaceholder = isPlaceholderClientProfile(
      walletRef.current.profile
    );
    const cycleKey = getKst23ResetCycleKey();
    updateWallet((prev) => {
      const needsReset = prev.lastFreeResetKey !== cycleKey;
      const keepPhoneWalletId =
        isPhoneBackedWalletId(prev.walletId) || Boolean(authPhoneRef.current);
      return {
        ...prev,
        walletId: keepPhoneWalletId ? prev.walletId : buildWalletId(walletProfile),
        profile: walletProfile,
        freeChatTickets: needsReset
          ? Math.max(1, prev.freeChatTickets ?? 0)
          : (prev.freeChatTickets ?? 0),
        lastFreeResetKey: cycleKey,
      };
    });

    if (
      prof.relation === "본인" ||
      prevProfileWasPlaceholder ||
      serverProfileIsPlaceholderRef.current
    ) {
      syncPhoneWalletProfile(walletProfile);
    }
  };

  const runAnalysis = async (
    menu: MenuCategory,
    overrideProfile?: SavedSajuProfile,
    options?: {
      autoUnlockWithCoins?: boolean;
      previewOnly?: boolean;
      initialTab?: "deep" | "today" | "core" | "card" | "flow";
      scrollToSajuCard?: boolean;
    }
  ) => {
    const targetProf = overrideProfile ?? activeProfile;
    if (!targetProf || !targetProf.name.trim()) {
      setPendingAction({
        type: "menu",
        menu,
        scrollToSajuCard: options?.scrollToSajuCard,
      });
      setProfileInitialForm(true);
      setProfileModalOpen(true);
      return;
    }

    const effectivePartnerName = partnerName.trim() || inviterBanner?.name || "";
    const effectivePartnerBirth =
      partnerBirthDate.trim() || inviterBanner?.birth || "";

    if (menu === "compatibility") {
      if (
        !effectivePartnerName ||
        !isValidPartnerBirthDate(effectivePartnerBirth, partnerCalendarType)
      ) {
        if (compatSheetOpen) {
          setCompatError(
            "상대방 이름과 올바른 생년월일 8자리(예: 1995-08-20)를 정확히 입력해 주세요."
          );
        } else {
          setCompatError(null);
          setCompatSheetOpen(true);
        }
        setHomeTab("reports");
        return;
      }
      setCompatError(null);
    }

    const worryByMenu: Record<MenuCategory, SajuInput["worry"]> = {
      newyear2027: "wealth",
      today: "wealth",
      lifetime: "relationship",
      wealth: "wealth",
      love: "love",
      compatibility: "love",
      daeun: "career",
      yeonun: "wealth",
      taekil: "career",
      exam: "career",
      health: "health",
    };

    const payload: SajuInput = {
      name: targetProf.name,
      gender: targetProf.gender,
      birthDate: targetProf.birthDate,
      calendarType: targetProf.calendarType,
      birthHour: targetProf.exactTime || targetProf.birthHour,
      birthRegion: targetProf.birthCity || "서울",
      worry: worryByMenu[menu],
      menu,
      partnerName:
        menu === "compatibility" ? effectivePartnerName : undefined,
      partnerBirthDate:
        menu === "compatibility" ? effectivePartnerBirth : undefined,
      partnerCalendarType:
        menu === "compatibility" ? partnerCalendarType : undefined,
      partnerBirthHour:
        menu === "compatibility" ? partnerBirthHour || "unknown" : undefined,
      partnerRelation:
        menu === "compatibility" ? partnerRelation || "연인" : undefined,
    };

    const isPaidMenu = menu !== "today";
    const catalogMeta = SAJU_CATALOG_ITEMS.find((m) => m.id === menu);
    const coinCost = catalogMeta?.coinCost ?? 1;
    const { generateSajuReport } = await import("@/lib/saju-engine");
    const previewReport = generateSajuReport(payload);
    // 유료 리포트는 실제로 당근/결제로 잠금 해제된 unlockedReportIds가 있을 때만 열린 상태로 복원
    // 미해제 상태에서도 차단 팝업 없이 모든 기능을 앞부분 30% 무료 미리보기 + 나머지 70% 블러로 바로 열람
    const currentWallet = walletRef.current;
    const alreadyUnlocked = Boolean(
      isPaidMenu && currentWallet.unlockedReportIds.includes(previewReport.id)
    );

    const shouldUnlockNow = Boolean(
      isPaidMenu && !alreadyUnlocked && options?.autoUnlockWithCoins
    );
    if (shouldUnlockNow && currentWallet.coins < coinCost) {
      openChargeForNeed(coinCost, "정밀 사주 전체 열람");
      return;
    }

    setCompatSheetOpen(false);
    setAnalyzingMenu(menu);
    setPhase("analyzing");
    window.scrollTo({ top: 0, behavior: "auto" });

    // 분석 화면이 표시되는 동안 결과 화면과 카드 캔버스 렌더러 청크를 병렬 프리로드
    void import("@/components/ResultView");
    void import("@/lib/card-canvas-renderer");

    const needsAiServerRun =
      menu !== "today" && (shouldUnlockNow || alreadyUnlocked);
    const minDelayMs =
      menu === "today"
        ? 450
        : !needsAiServerRun
          ? 700
          : 1200;
    const minDelayPromise = new Promise((resolve) => setTimeout(resolve, minDelayMs));

    let forcedPaidUnlock = false;
    let computedReport: SajuReport = previewReport;

    if (shouldUnlockNow) {
      // 서버에서 당근 차감 + AI 정밀 해설 생성 + 영구 주문 저장을 단일 흐름으로 완료
      const [, spendResult] = await Promise.all([
        minDelayPromise,
        syncServerWalletSpend({
          action: "unlock_report",
          cost: coinCost,
          unlockKey: previewReport.id,
          input: payload,
          report: previewReport,
        }),
      ]);

      if (spendResult.ok) {
        forcedPaidUnlock = true;
        computedReport = spendResult.report ?? previewReport;
        // 서버 원장과 로컬 unlock 키 동기화 보장 (sf- / DT- ID 모두 등록)
        updateWallet((prev) => ({
          ...prev,
          unlockedReportIds: Array.from(
            new Set([
              ...prev.unlockedReportIds,
              previewReport.id,
              computedReport.id,
            ])
          ),
        }));
      } else {
        if (spendResult.status === 401 || spendResult.status === 402) {
          openChargeForNeed(coinCost, "정밀 사주 전체 열람");
        } else if (spendResult.error) {
          showPageNotice(spendResult.error);
        }
        computedReport = previewReport;
      }
    } else if (menu === "today") {
      // 무료 오늘 일진은 로컬 만세력 엔진과 서버 응답이 100% 동일하므로 불필요한 왕복 생략
      await minDelayPromise;
      computedReport = previewReport;
    } else {
      const analyzeController = new AbortController();
      const analyzeTimer = setTimeout(() => analyzeController.abort(), 45000);
      const apiPromise = fetch("/api/analyze", {
        method: "POST",
        headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        signal: analyzeController.signal,
        body: JSON.stringify(payload),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("API error");
          const data = (await res.json()) as { report: SajuReport };
          return data.report;
        })
        .catch(() => previewReport)
        .finally(() => clearTimeout(analyzeTimer));

      const [, analyzedReport] = await Promise.all([minDelayPromise, apiPromise]);
      computedReport = analyzedReport;
    }

    const existingLocal = loadLocalArchive().find(
      (x) => x.report.id === computedReport.id
    );
    const isUnlockedInWallet =
      forcedPaidUnlock ||
      walletRef.current.unlockedReportIds.includes(computedReport.id);
    // 무료 진입(today)은 항상 부분무료(paidPlan = null)로 시작해 유료 영역이 노출되지 않도록 강제
    const restoredPlan: PaymentPlan | null =
      !options?.previewOnly && isPaidMenu && isUnlockedInWallet
        ? "allinone"
        : null;

    upsertLocalArchive(
      computedReport,
      restoredPlan,
      existingLocal?.keeperPhone
    );

    if (isPaidMenu && !restoredPlan) {
      trackFunnelEvent("preview_view", menu);
    }
    setReport(computedReport);
    setPaidPlan(restoredPlan);
    setResultInitialTab(options?.initialTab);
    setResultScrollToSajuCard(Boolean(options?.scrollToSajuCard));
    setCompatSheetOpen(false);
    setPhase("result");
    if (!options?.scrollToSajuCard) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleOpenChat = (
    contextText?: string,
    overrideProfile?: SavedSajuProfile,
    personaId?: ChatPersonaId
  ) => {
    const targetProf = overrideProfile ?? activeProfile;
    if (!targetProf || !targetProf.name.trim()) {
      setPendingAction({ type: "chat", context: contextText, personaId });
      setProfileInitialForm(true);
      setProfileModalOpen(true);
      return;
    }
    setChatInitialPersonaId(personaId);
    setChatContext(contextText);
    setChatOpen(true);
  };

  useEffect(() => {
    if (!autoRunDeepLink) return;
    const { menu, profile } = autoRunDeepLink;
    queueMicrotask(() => {
      setAutoRunDeepLink(null);
      void runAnalysis(menu, profile);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunDeepLink]);

  const runPendingWithProfile = (prof: SavedSajuProfile) => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;
    if (action.type === "menu") {
      void runAnalysis(
        action.menu,
        prof,
        action.scrollToSajuCard ? { scrollToSajuCard: true } : undefined
      );
    } else if (action.type === "chat") {
      handleOpenChat(action.context, prof, action.personaId);
    }
  };

  const handleConsumeForChat = (): ChatConsumptionReceipt | null => {
    const cur = walletRef.current;
    const followUps = cur.chatFollowUpCredits ?? 0;
    if (followUps > 0) {
      const receipt: ChatConsumptionReceipt = {
        kind: "followup",
        label: "남은 수다 1회",
        prevTickets: cur.freeChatTickets,
        prevCoins: cur.coins,
        prevFollowUps: followUps,
      };
      updateWallet((prev) => ({
        ...prev,
        chatFollowUpCredits: Math.max(0, (prev.chatFollowUpCredits ?? 0) - 1),
      }));
      return receipt;
    }
    if (cur.freeChatTickets > 0) {
      const receipt: ChatConsumptionReceipt = {
        kind: "ticket",
        label: "무료 수다권 1장",
        prevTickets: cur.freeChatTickets,
        prevCoins: cur.coins,
        prevFollowUps: followUps,
      };
      updateWallet((prev) => ({
        ...prev,
        freeChatTickets: Math.max(0, prev.freeChatTickets - 1),
        chatFollowUpCredits: 2,
      }));
      return receipt;
    }
    if (cur.coins > 0) {
      const receipt: ChatConsumptionReceipt = {
        kind: "coin",
        label: "당근 1개",
        prevTickets: cur.freeChatTickets,
        prevCoins: cur.coins,
        prevFollowUps: followUps,
      };
      updateWallet((prev) => ({
        ...prev,
        coins: Math.max(0, prev.coins - 1),
        chatFollowUpCredits: 8,
      }));
      // 서버 원장 당근 차감·8회 크레딧 적립·실패 시 자동 롤백은 POST /api/saju/chat에서 원자적으로 처리됩니다.
      appendPaymentHistory({
        id: `pay-${Date.now()}`,
        kind: "exchange",
        title: "달토 1:1 수다 추가 이용 (당근 1개)",
        amountText: "-🥕 1개",
        detail: "1:1 상담 추가 수다 9회 충전",
        createdAt: new Date().toLocaleString("ko-KR"),
        walletId: walletRef.current.walletId,
      });
      return receipt;
    }
    return null;
  };

  const handleRefundForChat = (receipt: ChatConsumptionReceipt) => {
    updateWallet((prev) => ({
      ...prev,
      freeChatTickets: receipt.prevTickets,
      coins: receipt.prevCoins,
      chatFollowUpCredits: receipt.prevFollowUps,
    }));
  };

  const handleExchangeCarrotForChats = (carrotQty: number): boolean => {
    const qty = Math.max(1, Math.floor(carrotQty));
    const cur = walletRef.current;
    if (cur.coins < qty) return false;
    const prevSnapshot = { ...cur };
    updateWallet((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - qty),
      chatFollowUpCredits: (prev.chatFollowUpCredits ?? 0) + qty * 9,
    }));
    void syncServerWalletSpend({ action: "exchange_chat", exchangeQty: qty }).then(
      (result) => {
        if (!result.ok) {
          updateWallet((prev) => ({
            ...prev,
            coins: result.status === 401 ? 0 : prevSnapshot.coins,
            chatFollowUpCredits: prevSnapshot.chatFollowUpCredits,
          }));
          if (result.status === 401 || result.status === 402) {
            openChargeForNeed(qty, "달토 1:1 수다 9회 충전");
          } else {
            showPageNotice(
              result.error || "당근 교환에 실패했어요. 차감된 당근을 복구했습니다."
            );
          }
          return;
        }
        appendPaymentHistory({
          id: `pay-${Date.now()}`,
          kind: "exchange",
          title: `당근 ${qty}개 → 수다 ${qty * 9}회 교환`,
          amountText: `+수다 ${qty * 9}회`,
          detail: `당근 ${qty}개 차감`,
          createdAt: new Date().toLocaleString("ko-KR"),
          walletId: walletRef.current.walletId,
        });
      }
    );
    return true;
  };

  // 서버 원장 미연동 클라이언트 전용 선물·쿠폰 코드 발급/충전은 소비자 분쟁·위변조 방지를 위해 비활성화
  const handleGiftCarrots = (): string | null => null;

  const handleRedeemCoupon = (): { ok: boolean; message: string } => ({
    ok: false,
    message: "현재 진행 중인 쿠폰 등록 이벤트가 없습니다.",
  });

  const resetDeviceUserData = (opts?: {
    closeMenu?: boolean;
    callServerLogout?: boolean;
  }) => {
    const cycleKey = getKst23ResetCycleKey();
    const freshWallet: WalletState = {
      walletId: "w_guest_1996-05-14_unknown",
      profile: {
        name: "",
        gender: "female",
        birthDate: "1996-05-14",
        calendarType: "solar",
        birthHour: "unknown",
      },
      coins: 0,
      freeChatTickets: 1,
      chatFollowUpCredits: 0,
      lastFreeResetKey: cycleKey,
      unlockedReportIds: [],
      paywallVersion: PAYWALL_SCHEMA_VERSION,
    };
    clearDeviceArchive();
    clearDeviceOrderCaches();
    clearWalletSession();
    clearPaymentHistory();
    authPhoneRef.current = "";
    setAuthenticatedPhoneMasked("");
    if (opts?.callServerLogout) {
      void fetch("/api/auth/otp/session", {
        method: "DELETE",
        credentials: "include",
      }).catch(() => {});
    }
    try {
      [
        WALLET_STORAGE_KEY,
        PROFILES_STORAGE_KEY,
        ACTIVE_PROFILE_STORAGE_KEY,
        "sajufact_reports_v1",
        "sajufact_support_inquiries_v1",
        PAYMENT_HISTORY_STORAGE_KEY,
        REDEEMED_COUPONS_STORAGE_KEY,
        "sajufact_card_collection_v1",
        "daltosaju_card_variants_v2",
      ].forEach((k) => localStorage.removeItem(k));
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith("sajufact_chat_")) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    walletRef.current = freshWallet;
    setWallet(freshWallet);
    setSavedProfiles([]);
    setActiveProfileId(null);
    setReport(null);
    setPaidPlan(null);
    setKeeperPhone("");
    setPartnerName("");
    setPartnerBirthDate("");
    setPartnerCalendarType("solar");
    setPartnerBirthHour("unknown");
    setPartnerRelation("연인");
    setInviterBanner(null);
    setPhase("home");
    if (opts?.closeMenu) {
      setMenuOpen(false);
    }
  };

  const handleClearDeviceCache = () => {
    resetDeviceUserData({ closeMenu: true, callServerLogout: true });
  };

  const handleSessionCleared = () => {
    resetDeviceUserData({ closeMenu: false, callServerLogout: false });
  };

  const handleUnlockReportWithCoins = (
    reportId: string,
    coinCost: number,
    targetReport?: SajuReport
  ): boolean => {
    const cur = walletRef.current;
    const isTodayCard = reportId.startsWith("today_card_");
    const isCompat = reportId.startsWith("compat-");
    const alreadyUnlockedLocally = cur.unlockedReportIds.includes(reportId);
    const needsServerHydration = Boolean(
      !isTodayCard && !isCompat && targetReport && isRedactedReport(targetReport)
    );
    if (alreadyUnlockedLocally && !isCompat && !needsServerHydration) return true;
    if (!alreadyUnlockedLocally && cur.coins < coinCost) return false;
    const prevSnapshot = { ...cur };
    if (!alreadyUnlockedLocally) {
      updateWallet((prev) => {
        if (prev.unlockedReportIds.includes(reportId)) return prev;
        return {
          ...prev,
          coins: Math.max(0, prev.coins - coinCost),
          unlockedReportIds: Array.from(
            new Set([...prev.unlockedReportIds, reportId])
          ),
        };
      });
    }
    void syncServerWalletSpend({
      action: isTodayCard
        ? "unlock_today_card"
        : isCompat
          ? "unlock_compat"
          : "unlock_report",
      cost: coinCost,
      unlockKey: reportId,
      ...(targetReport ? { input: targetReport.input, report: targetReport } : {}),
    }).then((result) => {
      if (!result.ok) {
        // 어떤 실패(네트워크 0 / 400 / 401 / 402 / 409 / 500)든 낙관적 UI 해금 상태를 안전하게 롤백
        if (!isTodayCard && !isCompat) {
          setPaidPlan(null);
        }
        if (isCompat) {
          setCompatErrorSeq((seq) => seq + 1);
        }
        if (!alreadyUnlockedLocally) {
          updateWallet((prev) => ({
            ...prev,
            coins: result.status === 401 ? 0 : prevSnapshot.coins,
            unlockedReportIds: prevSnapshot.unlockedReportIds,
          }));
        }
        if (result.status === 401 || result.status === 402) {
          openChargeForNeed(
            coinCost,
            isCompat ? "오행 궁합 스캔" : "정밀 사주 전체 열람"
          );
        } else {
          showPageNotice(
            result.error ||
              "서버 처리 중 오류가 발생했어요. 차감된 당근은 자동 복구되었습니다."
          );
        }
        return;
      }
      if (!alreadyUnlockedLocally) {
        appendPaymentHistory({
          id: `pay-${Date.now()}`,
          kind: isTodayCard ? "redraw" : "unlock",
          title: isTodayCard
            ? "오늘의 행운카드 열기"
            : isCompat
              ? "오행 궁합 스캔"
              : "정밀 사주 리포트 열기",
          amountText: `-🥕 ${coinCost}개`,
          detail: isTodayCard
            ? "오늘의 신분 토끼 카드 잠금 해제"
            : isCompat
              ? "상대방과의 오행 보완 궁합 잠금 해제"
              : "정밀 사주 전체 풀이 잠금 해제",
          createdAt: new Date().toLocaleString("ko-KR"),
          walletId: walletRef.current.walletId,
        });
      }
      if (isCompat) {
        const aiCompat = result.compatibility ?? result.report?.compatibility;
        if (aiCompat) {
          setReport((prev) => {
            if (!prev) return prev;
            const merged = { ...prev, compatibility: aiCompat };
            upsertLocalArchive(merged, paidPlan, keeperPhone || undefined);
            return merged;
          });
        }
        return;
      }
      if (!isTodayCard && result.report) {
        const nextReport = result.report;
        if (nextReport.id && nextReport.id !== reportId) {
          updateWallet((prev) => ({
            ...prev,
            unlockedReportIds: Array.from(
              new Set([...prev.unlockedReportIds, reportId, nextReport.id])
            ),
          }));
        }
        setReport(nextReport);
        setPaidPlan("allinone");
        upsertLocalArchive(nextReport, "allinone", keeperPhone || undefined);
      }
    });
    return true;
  };

  const handleRedrawCardWithCoins = (
    kind: "today" | "saju",
    cost = 1
  ): boolean => {
    const cur = walletRef.current;
    if (cur.coins < cost) return false;
    const prevSnapshot = { ...cur };
    updateWallet((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - cost),
    }));
    void syncServerWalletSpend({ action: "redraw_card", cost }).then((result) => {
      if (!result.ok) {
        updateWallet((prev) => ({
          ...prev,
          coins: result.status === 401 ? 0 : prevSnapshot.coins,
        }));
        if (result.status === 401 || result.status === 402) {
          openChargeForNeed(cost, "스페셜 카드 뽑기");
        } else {
          showPageNotice(
            result.error || "카드 뽑기 처리에 실패했어요. 당근이 자동 복구되었습니다."
          );
        }
        return;
      }
      if (kind === "saju") {
        updateWallet((prev) =>
          prev.unlockedReportIds.includes("saju_card_unlocked")
            ? prev
            : {
                ...prev,
                unlockedReportIds: [
                  ...prev.unlockedReportIds,
                  "saju_card_unlocked",
                ],
              }
        );
      }
      appendPaymentHistory({
        id: `pay-${Date.now()}`,
        kind: "redraw",
        title: `${kind === "today" ? "오늘의 행운카드" : "내 사주 카드"} 다시 뽑기`,
        amountText: `-🥕 ${cost}개`,
        detail:
          kind === "today"
            ? "오늘의 행운카드 일러스트 1회 다시 뽑기"
            : "내 사주 카드 일러스트 1회 다시 뽑기",
        createdAt: new Date().toLocaleString("ko-KR"),
        walletId: walletRef.current.walletId,
      });
    });
    return true;
  };

  useEffect(() => {
    if (!compatSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCompatSheetOpen(false);
        setCompatError(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compatSheetOpen]);

  const handleGoHome = () => {
    setPhase("home");
    setHomeTab("reports");
    setProfileModalOpen(false);
    setProfileInitialForm(false);
    setArchiveOpen(false);
    setChargeOpen(false);
    setChatOpen(false);
    setCompatSheetOpen(false);
    setSupportOpen(false);
    setMenuOpen(false);
    setPendingAction(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <AuraBackground
        element={phase === "result" && report ? report.dominantElement : "default"}
      />

      {/* 상단 고정 GNB — PC·모바일 공통 430px 앱 셸 폭 정렬, 1단(로고·지갑·메뉴) + 2단(현재 선택 프로필 바) */}
      <header className="fixed top-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px] overflow-x-clip backdrop-blur-xl bg-[#fffcf9]/92 border-b border-[#e9dff2] shadow-[0_2px_12px_rgba(42,29,79,0.06)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleGoHome}
            aria-label="달토사주 홈으로 이동"
            title="홈으로 이동"
            className="group min-h-[44px] flex items-center gap-2 text-left shrink-0"
          >
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl overflow-hidden border border-[#dcc8f2] bg-[#f8effd] shadow-[0_2px_10px_rgba(109,66,199,0.16)] flex items-center justify-center group-hover:scale-105 active:scale-95 transition shrink-0">
              <Image
                src={withAssetVersion("/logo/dalto-logo.png")}
                alt="달토사주 로고"
                width={36}
                height={36}
                className="w-full h-full object-cover"
              />
            </span>
            <span className="font-serif text-[15px] sm:text-lg font-black tracking-tight text-[#261e3c] whitespace-nowrap">
              달토사주
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="inline-flex items-center rounded-full bg-[#fff4e8] border border-orange-200/80 p-0.5 text-xs font-extrabold shrink-0">
              <button
                type="button"
                onClick={() => openChargeWithPack()}
                aria-label="당근 충전하기"
                title="클릭해서 당근 충전하기"
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-orange-100/80 text-[#c2410c] transition whitespace-nowrap tabular-nums"
              >
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden="true">🥕</span>
                  <span>
                    <span className="hidden sm:inline">당근 </span>
                    {wallet.coins}
                  </span>
                </span>
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#c2410c] text-white shrink-0">
                  <Plus className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </button>
              <span className="w-px h-4 bg-orange-200/80 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleOpenChat()}
                aria-label="무료 수다권으로 달토 1:1 상담 열기"
                title="무료 수다권 · 매일 밤 11시 1장 충전"
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-rose-100/70 text-[#9f2d5e] transition whitespace-nowrap tabular-nums"
              >
                <Ticket className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{wallet.freeChatTickets}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              aria-label="내 결과 다시 보기"
              title="내 사주 결과 다시 보기"
              className="hidden sm:inline-flex min-h-[38px] items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-amber-50 border border-orange-200/80 text-xs font-extrabold text-[#261e3c] transition whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#c2410c] shrink-0" />
              <span>내 결과 다시 보기</span>
            </button>
            <button
              type="button"
              onClick={() => openSupportModal("hub")}
              aria-label="문의하기"
              title="문의하기 · 오류·피드백·리뷰·환불"
              className="hidden sm:flex w-10 h-10 rounded-full bg-white hover:bg-violet-50 border border-[#e9dff2] items-center justify-center text-[#4e3a8f] transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="메뉴 열기"
              title="메뉴"
              className="w-10 h-10 rounded-full bg-white hover:bg-violet-50 border border-[#e9dff2] flex items-center justify-center text-[#4e3a8f] transition shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 최상단 현재 선택 프로필 표시 바 (클릭 시 프로필 전환·추가 모달 오픈) */}
        <div className="px-3 pb-2 pt-1 border-t border-[#efe6f7]/80">
          <button
            type="button"
            onClick={() => {
              setPendingAction(null);
              setProfileInitialForm(!activeProfile);
              setProfileModalOpen(true);
            }}
            aria-label={
              activeProfile
                ? `현재 선택된 프로필: ${activeProfile.name}. 클릭해서 프로필 변경`
                : "선택된 사주 프로필이 없습니다. 클릭해서 사주 프로필 등록"
            }
            className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-[#f8f1fb] via-[#fffcf9] to-[#fff4e8] hover:brightness-[0.985] active:scale-[0.995] border border-[#e2d4f0] px-2.5 py-1.5 flex items-center justify-between gap-2 shadow-[0_2px_8px_rgba(42,29,79,0.04)] transition text-left"
          >
            {activeProfile ? (
              <>
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(109,66,199,0.22)]">
                    <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12.5px] font-black text-[#261e3c] truncate">
                      {activeProfile.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-[#efe7fa] border border-[#dcd0f2] text-[10px] font-extrabold text-[#4e3a8f] shrink-0 leading-none">
                      {activeProfile.relation === "직접 입력" &&
                      activeProfile.customRelation?.trim()
                        ? activeProfile.customRelation.trim()
                        : activeProfile.relation}
                    </span>
                    <span className="text-[11px] font-semibold text-[#6a5f7d] truncate tabular-nums">
                      {activeProfile.calendarType === "lunar" ? "음" : "양"}{" "}
                      {activeProfile.birthDate.replace(/-/g, ".")} ·{" "}
                      {activeProfile.gender === "female" ? "여" : "남"}
                    </span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-white/95 border border-[#e2d4f0] px-2 py-1 text-[10.5px] font-extrabold text-[#4e3a8f] shrink-0 whitespace-nowrap">
                  <span>
                    {savedProfiles.length > 1
                      ? `전환 (${savedProfiles.length})`
                      : "변경"}
                  </span>
                  <ChevronDown className="w-3 h-3" aria-hidden="true" />
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#efe7fa] border border-[#dcd0f2] text-[#4e3a8f] flex items-center justify-center shrink-0">
                    <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[12px] font-extrabold text-[#4c435e] truncate">
                    선택된 프로필이 없어요 · 사주를 등록해 주세요
                  </span>
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-2.5 py-1 text-[10.5px] font-black text-white shrink-0 whitespace-nowrap shadow-2xs">
                  <span>프로필 등록</span>
                </span>
              </>
            )}
          </button>
        </div>
      </header>
      <div className="h-[106px] sm:h-[110px] shrink-0" aria-hidden="true" />

      {isRestoringUrl && phase === "home" && (
        <div className="max-w-md mx-auto mt-16 px-4">
          <div className="glass-card rounded-3xl p-8 text-center space-y-3">
            <Sparkles className="w-7 h-7 text-amber-500 mx-auto animate-spin" />
            <p className="font-serif text-base font-black text-slate-900">
              저장된 사주 리포트를 불러오는 중...
            </p>
          </div>
        </div>
      )}

      {phase === "analyzing" && (
        <AnalyzingView
          userName={activeProfile?.name || "당신"}
          partnerName={
            analyzingMenu === "compatibility"
              ? partnerName.trim() || inviterBanner?.name || "상대방"
              : undefined
          }
          menu={analyzingMenu ?? undefined}
          fastMode={
            analyzingMenu === "today" || analyzingMenu === "compatibility"
          }
        />
      )}

      {phase === "result" && report && (
        <ResultView
          key={`${report.id}-${compatErrorSeq}`}
          initialReport={report}
          initialPaidPlan={paidPlan}
          initialTodayCardUnlocked={wallet.unlockedReportIds.includes(
            `today_card_${getTodayKstDateKey()}_${report.id}`
          )}
          initialSajuCardUnlocked={
            Boolean(paidPlan) ||
            wallet.unlockedReportIds.some(
              (id) => Boolean(id) && !id.startsWith("today_card_")
            ) ||
            loadLocalArchive().some((item) => Boolean(item.paidPlan))
          }
          initialTab={resultInitialTab}
          initialScrollToSajuCard={resultScrollToSajuCard}
          onGoDeepTab={() => {
            setPhase("home");
            setReport(null);
            setResultScrollToSajuCard(false);
            setHomeTab("reports");
          }}
          initialPhone={keeperPhone}
          isInvitedFriendMode={Boolean(inviterBanner)}
          walletCoins={wallet.coins}
          freeChatTickets={wallet.freeChatTickets}
          onUnlockWithCoins={handleUnlockReportWithCoins}
          onRedrawCard={handleRedrawCardWithCoins}
          onTodayCardUnlocked={(rid) => {
            const k = `today_card_${getTodayKstDateKey()}_${rid}`;
            updateWallet((prev) =>
              prev.unlockedReportIds.includes(k)
                ? prev
                : {
                    ...prev,
                    unlockedReportIds: Array.from(
                      new Set([...prev.unlockedReportIds, k])
                    ),
                  }
            );
          }}
          onOpenChargeModal={(neededCoins, label) =>
            openChargeForNeed(
              neededCoins ?? Math.max(1, getMenuCarrotCost(report.input.menu)),
              label ?? "정밀 사주 전체 열람"
            )
          }
          onOpenChat={handleOpenChat}
          onPaidPlanChange={(plan, phone) => {
            setPaidPlan(plan);
            if (phone) setKeeperPhone(phone);
            const unlockKey =
              report.input.menu === "today" ? `unlock_today_${report.id}` : report.id;
            updateWallet((prev) =>
              prev.unlockedReportIds.includes(unlockKey)
                ? prev
                : {
                    ...prev,
                    unlockedReportIds: Array.from(
                      new Set([...prev.unlockedReportIds, unlockKey])
                    ),
                  }
            );
          }}
          onOpenArchive={() => setArchiveOpen(true)}
          onOpenNewCompat={() => {
            setPartnerName("");
            setPartnerBirthDate("");
            setPartnerCalendarType("solar");
            setPartnerBirthHour("unknown");
            setPartnerRelation("연인");
            setCompatError(null);
            setCompatSheetOpen(true);
          }}
          onResetHome={() => {
            setPhase("home");
            setResultScrollToSajuCard(false);
            setHomeTab("reports");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}

      {phase === "home" && (
        <div
          className={`max-w-4xl mx-auto w-full px-4 sm:px-6 pt-3 sm:pt-4 pb-28 relative ${
            homeTab === "reports" ? "space-y-3.5 sm:space-y-4" : "space-y-5 sm:space-y-6"
          }`}
        >
          {/* 상단 1줄 인스타 스토리 인증 이벤트 배너 + 홈 3탭 네비게이션 */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => openSupportModal("sns_event")}
              aria-label="인스타 스토리 인증 이벤트 참여하기"
              className="group w-full flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-gradient-to-r from-[#fff4e8] via-[#fdf2f8] to-[#f4edff] hover:brightness-[0.99] border border-orange-200/85 shadow-[0_4px_14px_rgba(42,29,79,0.06)] transition text-left"
            >
              <span className="text-[11.5px] min-[390px]:text-xs sm:text-[13px] font-extrabold text-[#261e3c] truncate">
                {SNS_EVENT_BANNER_TEXT}
              </span>
              <span className="shrink-0 inline-flex items-center rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-2.5 sm:px-3 py-1 text-[10.5px] sm:text-[11.5px] font-black text-white shadow-2xs group-hover:brightness-110 transition whitespace-nowrap">
                {SNS_EVENT_BANNER_CTA}
              </span>
            </button>

            {/* 홈 화면 3탭 네비게이션 */}
            <div
              role="tablist"
              aria-label="홈 화면 탭"
              className="grid grid-cols-[1.25fr_1.15fr_0.95fr] sm:grid-cols-3 gap-1 p-1.5 rounded-2xl bg-white/92 backdrop-blur-xl border border-violet-100/95 shadow-[0_6px_20px_rgba(42,29,79,0.08)]"
            >
              {(
                [
                  { id: "today", label: "행운 / 사주 카드뽑기" },
                  { id: "reports", label: "정밀 사주" },
                  { id: "faq", label: "자주 묻는 질문" },
                ] as const
              ).map((tab) => {
                const isActive = homeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectHomeTab(tab.id)}
                    className={`relative min-h-[42px] flex items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-1.5 sm:px-2.5 rounded-xl text-[11px] min-[390px]:text-xs sm:text-[13px] font-extrabold transition whitespace-nowrap ${
                      isActive
                        ? "bg-gradient-to-r from-[#291c4d] to-[#4e3a8f] text-white shadow-sm"
                        : "text-[#4c435e] hover:bg-violet-50/80 hover:text-[#261e3c]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id === "reports" && Boolean(inviterBanner) && !isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                        aria-label="새 궁합 요청"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {homeTab === "today" && (
            <>
              {/* ① 달토사주 문라이트 히어로 — 9:16 오늘의 행운카드 + 내 사주 카드 2장 나란히 */}
          <section className="moonlight-atelier-bg rounded-[32px] p-4 sm:p-7 text-white shadow-[0_24px_60px_rgba(32,20,68,0.28)] border border-violet-300/20 overflow-hidden space-y-4 sm:space-y-5">
            {/* 상단 헤더 */}
            <div className="space-y-2 text-center sm:text-left">
              <h1 className="font-serif text-2xl sm:text-[32px] font-black leading-tight text-white tracking-tight break-keep text-balance">
                내 사주와 오늘 운세를{" "}
                <span className="text-[#f7d78c] inline-block">한 장의 달토 카드로</span>
              </h1>
              <p className="text-[13px] sm:text-sm text-violet-100/95 leading-relaxed break-keep text-balance">
                {preventKoreanWidow(
                  "생년월일만 입력하면 오늘 일진·행운카드를 무료로 받아보고, 내 오행 사주 카드 미리보기와 990원 정밀 사주·2027 신년운세까지 한 번에 확인하세요."
                )}
              </p>
            </div>

            {/* 9:16 카드 2장 나란히 미리보기 (접속 시 상위 등급·스페셜/히든·4종 프레임 1세트 랜덤) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 max-w-[480px] mx-auto">
              <HeroLuckyPreviewCard
                previewReady={previewReady}
                frame={previewLuckyFrame}
                score={previewLuckyScore}
                rank={previewLuckyRank}
                imageSrc={previewLuckyImage}
                variant={previewLuckyVariant}
                variantMeta={previewLuckyVariantMeta}
                onClick={() => void runAnalysis("today", activeProfile ?? undefined)}
              />
              <HeroSajuPreviewCard
                previewReady={previewReady}
                frame={previewSajuFrame}
                stemTheme={previewStemTheme}
                imageSrc={previewStemImage}
                variant={previewStemVariant}
                variantMeta={previewStemVariantMeta}
                onClick={() =>
                  void runAnalysis("lifetime", activeProfile ?? undefined, {
                    scrollToSajuCard: true,
                  })
                }
              />
            </div>

            {/* 핵심 실행 버튼 2개 */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 max-w-[480px] mx-auto">
              <button
                type="button"
                onClick={() => void runAnalysis("today", activeProfile ?? undefined)}
                className="min-h-[46px] py-3 px-2 sm:px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-[11.5px] min-[400px]:text-xs sm:text-sm font-black shadow-md transition whitespace-nowrap"
              >
                오늘 행운카드 무료 보기
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAnalysis("lifetime", activeProfile ?? undefined, {
                    scrollToSajuCard: true,
                  })
                }
                className="min-h-[46px] py-3 px-2 sm:px-4 rounded-2xl bg-[#fffcf9] text-[#261e3c] hover:bg-[#fff4e8] text-[11.5px] min-[400px]:text-xs sm:text-sm font-black shadow-md transition whitespace-nowrap"
              >
                내 사주 카드 미리보기
              </button>
            </div>
          </section>
            </>
          )}

          {homeTab === "reports" && (
            <>
              {/* ③ 달토 정밀 사주 리포트 카탈로그 (에디토리얼 가로형 카드 + 카테고리 필터) */}
          <section className="space-y-3.5">
            {inviterBanner && (
              <div className="rounded-2xl bg-gradient-to-r from-[#9f2d5e] to-[#b54872] text-white px-4 py-3 flex items-center gap-2 text-xs font-bold shadow-sm">
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>
                  {inviterBanner.name}님이 궁합을 요청했어요! 아래 &lsquo;너와
                  나의 오행 궁합&rsquo;을 눌러 바로 확인해 보세요.
                </span>
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-2.5 md:gap-3">
              <div className="space-y-0.5 text-left">
                <h1 className="font-serif text-lg sm:text-xl font-black text-[#261e3c]">
                  달토 정밀 사주 리포트
                </h1>
                <p className="text-xs text-slate-500 leading-snug">
                  내 사주 카드 #1 무료 저장 · 모든 리포트 30% 무료 미리보기
                </p>
              </div>
              <div className="grid grid-cols-4 md:flex md:items-center gap-1 w-full md:w-auto bg-white/95 border border-[#e9dff2] p-1 rounded-xl shrink-0">
                {(
                  [
                    { id: "all", label: "전체" },
                    { id: "basic", label: "기본·신년" },
                    { id: "love", label: "연애·궁합" },
                    { id: "timing", label: "대운·시험" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCatalogFilter(f.id)}
                    className={`min-h-[38px] px-1.5 md:px-3 py-1.5 rounded-lg text-xs font-extrabold transition whitespace-nowrap text-center ${
                      catalogFilter === f.id
                        ? "bg-[#291c4d] text-white shadow-xs"
                        : "text-[#4c435e] hover:bg-violet-50"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
              {orderedCatalogItems.filter(
                (item) =>
                  catalogFilter === "all" || item.category === catalogFilter
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void runAnalysis(item.id)}
                  className="text-left rounded-[26px] bg-white/95 border border-[#e9dff2] hover:border-[#6d42c7]/45 p-2.5 sm:p-3.5 shadow-sm hover:shadow-md hover:-translate-y-[2px] active:scale-[0.98] transition-all duration-150 flex flex-col justify-between gap-2.5"
                >
                  <div className="relative aspect-[3/4] w-full rounded-[20px] overflow-hidden bg-violet-50 border border-[#e9dff2]">
                    <Image
                      src={withAssetVersion(item.image)}
                      alt={item.title}
                      fill
                      sizes="(max-width: 768px) 46vw, 280px"
                      quality={75}
                      className="object-cover object-top"
                    />
                    {item.badge && (
                      <span
                        className={`absolute top-2.5 left-2.5 z-10 rounded-full px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm ${
                          item.badge === "BEST"
                            ? "bg-[#be123c]"
                            : item.badge === "NEW"
                            ? "bg-[#4e3a8f]"
                            : "bg-[#9f2d5e]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="px-0.5 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="text-sm sm:text-base font-black text-[#261e3c] leading-snug break-keep text-balance">
                        {preventKoreanWidow(item.title)}
                      </h3>
                      <p className="text-xs text-[#4c435e] leading-snug break-keep">
                        {preventKoreanWidow(item.subtitle)}
                      </p>
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-1 text-xs font-extrabold border-t border-[#f3edf8]">
                      <span className="text-[#047857]">30% 무료</span>
                      <span className="text-[#c2410c] tabular-nums">
                        🥕 {item.coinCost}개
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
            </>
          )}

          {homeTab === "faq" && (
            <>
              {/* ⑥ 자주 묻는 질문 (FAQ 아코디언) */}
          <section className="glass-card rounded-[28px] p-5 sm:p-6 space-y-3.5 text-left">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif text-lg sm:text-xl font-black text-[#261e3c]">
                자주 묻는 질문
              </h2>
              <span className="text-xs font-bold text-slate-500">
                달토 이용 안내 🐇
              </span>
            </div>

            <div className="space-y-2">
              {HOME_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl bg-white/90 border border-[#e9dff2] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-left text-[13.5px] sm:text-sm font-extrabold text-[#261e3c] hover:bg-violet-50/40 transition"
                    >
                      <span className="flex items-center gap-2.5 min-w-0 break-keep">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#6d42c7] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{item.q}</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#6d42c7] shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-3 text-[13px] sm:text-sm text-[#4c435e] leading-[1.7] border-t border-[#f3edf8] break-keep">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

              <div className="rounded-2xl bg-violet-50/80 border border-violet-100/90 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-left">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs sm:text-sm font-black text-[#261e3c]">
                    찾으시는 답변이 없나요?
                  </p>
                  <p className="text-[11px] text-slate-600 break-keep">
                    결제·이용 오류·환불 문의는 1:1 문의하기 또는 고객센터 이메일(
                    <a
                      href={BUSINESS_INFO.emailInquiryHref}
                      className="font-bold text-[#5c489b] underline underline-offset-2"
                    >
                      {BUSINESS_INFO.email}
                    </a>
                    )로 편하게 접수해 주세요.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <a
                    href={BUSINESS_INFO.emailInquiryHref}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-violet-50 border border-violet-200/90 text-[#4c3787] px-3.5 py-2 text-xs font-extrabold shadow-2xs transition shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    이메일 문의
                  </a>
                  <button
                    type="button"
                    onClick={() => openSupportModal("hub")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4e3a8f] to-[#6d42c7] hover:brightness-105 text-white px-4 py-2 text-xs font-extrabold shadow-xs transition shrink-0"
                  >
                    1:1 문의하기
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* 사주아이 스타일 홈 하단 별 5개 슬라이딩 후기 마키 바 + 하단 비공개 후기 게시판 */}
          <div ref={bottomReviewSectionRef} className="space-y-4 scroll-mt-32">
            <HomeReviewMarquee
              isBoardOpen={homeReviewBoardOpen}
              onWriteReview={() => {
                if (homeReviewBoardOpen) {
                  setHomeReviewBoardOpen(false);
                } else {
                  openAndScrollToBottomReviews();
                }
              }}
              refreshKey={reviewMarqueeVersion}
            />

            {homeReviewBoardOpen && (
              <ReviewBoardSection
                authenticatedPhoneMasked={authenticatedPhoneMasked}
                defaultAuthorName={activeProfile?.name || wallet.profile.name}
                profile={
                  activeProfile
                    ? {
                        name: activeProfile.name,
                        birthDate: activeProfile.birthDate,
                        gender: activeProfile.gender,
                        calendarType: activeProfile.calendarType,
                        birthHour: activeProfile.birthHour,
                      }
                    : wallet.profile
                }
                onWalletSynced={(serverWallet, phoneMasked) => {
                  if (phoneMasked) {
                    authPhoneRef.current = phoneMasked;
                    setAuthenticatedPhoneMasked(phoneMasked);
                  }
                  applyServerWallet(serverWallet);
                }}
                onReviewSubmitted={() =>
                  setReviewMarqueeVersion((prev) => prev + 1)
                }
                onOpenCouponModal={openCouponModal}
              />
            )}
          </div>

          {/* 달토사주 무로그인 선결제 · 휴대폰 번호 기반 180일 자동 보관 안내 카드 (콤팩트) */}
          <section className="glass-card rounded-[28px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 text-left">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-serif text-sm sm:text-base font-black text-[#261e3c] break-keep">
                  {authenticatedPhoneMasked
                    ? "이 기기에서 최대 180일간 자동 로그인 중이에요"
                    : "사전 회원가입·로그인 없이 바로 결제 · 180일 자동 보관"}
                </p>
                {authenticatedPhoneMasked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] text-[#047857] px-2.5 py-0.5 text-xs font-extrabold">
                    ✓ {authenticatedPhoneMasked}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#4c435e] leading-relaxed break-keep">
                무료 운세부터 당근 충전까지 로그인 없이 바로 이용하세요. 결제 시 인증한 휴대폰 번호로 이 기기에서 180일간 자동 유지되며, 기기를 바꿔도 번호 인증 한 번이면 당근과 결과지가 100% 복구됩니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="min-h-[44px] shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white px-4 py-2.5 text-xs sm:text-[13px] font-black shadow-sm transition"
            >
              {authenticatedPhoneMasked ? "내 지갑 · 결과지 보기" : "내 지갑 · 기록 불러오기"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>

          {/* 결제 심사용 사업자 정보 & 약관 푸터 (단일 진실 원천 /terms · /privacy 직결) */}
          <SiteFooter onOpenSupport={() => openSupportModal("hub")} />

          {/* PC·모바일 공통 풀폭 라벨 하단 네비게이션 (430px 앱 셸 폭 정렬 · 56px 안전영역 · 11.5px 이상 가독 라벨) */}
          <nav
            aria-label="모바일 하단 메뉴"
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-[#fffcf9]/95 backdrop-blur-xl border-t border-[#e9dff2] shadow-[0_-6px_24px_rgba(42,29,79,0.08)] grid grid-cols-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          >
            <button
              type="button"
              onClick={() => selectHomeTab("reports")}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 ${
                homeTab === "reports"
                  ? "text-[#291c4d]"
                  : "text-[#4c435e] hover:text-[#291c4d]"
              }`}
            >
              <Home className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11.5px] font-extrabold leading-none">홈</span>
            </button>
            <button
              type="button"
              onClick={() => void runAnalysis("today")}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[#4c435e] hover:text-[#c2410c]"
            >
              <Clover className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11.5px] font-bold leading-none">오늘일진</span>
            </button>
            <button
              type="button"
              onClick={() => void runAnalysis("compatibility")}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[#4c435e] hover:text-[#9f2d5e]"
            >
              <HeartHandshake className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11.5px] font-bold leading-none">궁합</span>
            </button>
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[#4c435e] hover:text-[#4e3a8f]"
            >
              <FolderOpen className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11.5px] font-bold leading-none">보관함</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingAction(null);
                setProfileInitialForm(!activeProfile);
                setProfileModalOpen(true);
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[#4c435e] hover:text-[#4e3a8f]"
            >
              <UserRound className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11.5px] font-bold leading-none">내 사주</span>
            </button>
          </nav>
        </div>
      )}

      {/* 궁합 상대방 입력 모달 (홈 & 궁합 결과 화면 모두에서 오픈 가능) */}
      {compatSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="compat-modal-title"
          className="fixed inset-0 z-50 bg-[#1b1334]/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setCompatSheetOpen(false);
            setCompatError(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-[398px] rounded-3xl bg-gradient-to-b from-[#fdf7f2] via-[#fdf2f7] to-[#fff9f3] border border-[#e9dff2] p-5 shadow-[0_24px_60px_rgba(42,29,79,0.22)] space-y-4 text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h3 id="compat-modal-title" className="font-serif text-base sm:text-lg font-black text-[#261e3c]">
                  궁합을 볼 상대방을 알려주세요
                </h3>
                <p className="text-xs text-[#4c435e] break-keep">
                  상대방 정보 입력은 무료 · 입력한 상대와의 궁합 30%를 바로 미리볼 수 있어요
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompatSheetOpen(false);
                  setCompatError(null);
                }}
                aria-label="닫기"
                className="w-10 h-10 rounded-full text-slate-500 hover:text-[#261e3c] hover:bg-violet-50 flex items-center justify-center transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {savedProfiles.filter((p) => p.id !== activeProfile?.id).length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold text-pink-700 block">
                  ⚡ 저장된 프로필에서 바로 선택
                </span>
                <HorizontalScrollStrip
                  ariaLabel="저장된 프로필 선택"
                  showChevrons={false}
                  contentClassName="flex items-center gap-1.5 pb-0.5"
                >
                  {savedProfiles
                    .filter((p) => p.id !== activeProfile?.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPartnerName(p.name);
                          setPartnerBirthDate(p.birthDate);
                          setPartnerCalendarType(p.calendarType || "solar");
                          setPartnerBirthHour(p.birthHour || "unknown");
                          const mappedRel =
                            p.relation === "배우자" || p.relation === "연인"
                              ? "연인"
                              : p.relation === "연인/썸"
                              ? "썸·짝사랑"
                              : p.relation === "직장동료"
                              ? "직장·동료"
                              : p.relation === "부모" ||
                                p.relation === "자녀" ||
                                p.relation === "가족"
                              ? "가족"
                              : p.relation === "친구"
                              ? "친구"
                              : "연인";
                          setPartnerRelation(mappedRel);
                          setCompatError(null);
                        }}
                        className="shrink-0 rounded-full bg-pink-50 border border-pink-200 hover:bg-pink-500 hover:text-white px-2.5 py-1 text-[11px] font-bold text-pink-800 transition"
                      >
                        {p.name} ({p.relation})
                      </button>
                    ))}
                </HorizontalScrollStrip>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="dalto-partner-name"
                  className="text-xs font-extrabold text-[#261e3c] block"
                >
                  상대방 이름
                </label>
                <input
                  id="dalto-partner-name"
                  type="text"
                  placeholder="예: 김민수"
                  value={partnerName}
                  onChange={(e) => {
                    setPartnerName(e.target.value);
                    setCompatError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e9dff2] focus:border-[#6d42c7] text-base sm:text-sm font-semibold text-[#261e3c]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="dalto-partner-birth"
                    className="text-xs font-extrabold text-[#261e3c] block"
                  >
                    상대방 생년월일 ({partnerCalendarType === "lunar" ? "음력" : "양력"} 8자리)
                  </label>
                  <div className="inline-flex rounded-lg bg-violet-50 border border-[#e9dff2] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setPartnerCalendarType("solar");
                        setCompatError(null);
                      }}
                      className={`px-2 py-0.5 rounded-md transition ${
                        partnerCalendarType === "solar"
                          ? "bg-[#6d42c7] text-white"
                          : "text-[#4c435e]"
                      }`}
                    >
                      양력
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPartnerCalendarType("lunar");
                        setCompatError(null);
                      }}
                      className={`px-2 py-0.5 rounded-md transition ${
                        partnerCalendarType === "lunar"
                          ? "bg-[#6d42c7] text-white"
                          : "text-[#4c435e]"
                      }`}
                    >
                      음력
                    </button>
                  </div>
                </div>
                <input
                  id="dalto-partner-birth"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="예: 1995-08-20"
                  value={partnerBirthDate}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
                    const formatted =
                      digits.length <= 4
                        ? digits
                        : digits.length <= 6
                        ? `${digits.slice(0, 4)}-${digits.slice(4)}`
                        : `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
                    setPartnerBirthDate(formatted);
                    setCompatError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e9dff2] focus:border-[#6d42c7] text-base sm:text-sm font-semibold text-[#261e3c]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="dalto-partner-hour"
                  className="text-xs font-extrabold text-[#261e3c] block"
                >
                  상대방 출생시간 (알고 있다면 선택 · 선택사항)
                </label>
                <select
                  id="dalto-partner-hour"
                  value={partnerBirthHour}
                  onChange={(e) => {
                    setPartnerBirthHour(e.target.value);
                    setCompatError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e9dff2] focus:border-[#6d42c7] text-base sm:text-sm font-semibold text-[#261e3c]"
                >
                  {BIRTH_HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  나와의 관계
                </label>
                {(() => {
                  const familySubs = [
                    { id: "배우자", label: "💍 배우자" },
                    { id: "아빠", label: "👨 아빠" },
                    { id: "엄마", label: "👩 엄마" },
                    { id: "형제", label: "👦 형제" },
                    { id: "자매", label: "👧 자매" },
                    { id: "자녀", label: "👶 자녀" },
                  ];
                  const isFamilyGroup =
                    partnerRelation === "가족" ||
                    familySubs.some((f) => f.id === partnerRelation);
                  return (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: "연인", label: "💕 연인" },
                          { id: "썸·짝사랑", label: "💓 썸·짝사랑" },
                          { id: "친구", label: "👯 친구" },
                          { id: "가족", label: "🏠 가족" },
                          { id: "직장·동료", label: "💼 직장·동료" },
                          { id: "비즈니스", label: "🤝 비즈니스" },
                        ].map((rel) => {
                          const selected =
                            rel.id === "가족"
                              ? isFamilyGroup
                              : partnerRelation === rel.id;
                          return (
                            <button
                              key={rel.id}
                              type="button"
                              onClick={() =>
                                setPartnerRelation(
                                  rel.id === "가족"
                                    ? isFamilyGroup
                                      ? partnerRelation
                                      : "배우자"
                                    : rel.id
                                )
                              }
                              className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border transition whitespace-nowrap ${
                                selected
                                  ? "bg-gradient-to-r from-[#9f2d5e] to-[#b54872] text-white border-transparent shadow-xs"
                                  : "bg-pink-50/60 text-slate-700 border-pink-100 hover:bg-pink-100/70"
                              }`}
                            >
                              {rel.label}
                            </button>
                          );
                        })}
                      </div>
                      {isFamilyGroup && (
                        <div className="rounded-2xl bg-pink-50/75 border border-pink-100 p-2.5 space-y-1.5">
                          <span className="text-[10.5px] font-extrabold text-pink-700 block">
                            가족 세부 관계 선택
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {familySubs.map((sub) => {
                              const subSelected = partnerRelation === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => setPartnerRelation(sub.id)}
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition whitespace-nowrap ${
                                    subSelected
                                      ? "bg-rose-500 text-white border-transparent shadow-2xs"
                                      : "bg-white text-slate-700 border-pink-100 hover:border-pink-300"
                                  }`}
                                >
                                  {sub.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {compatError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700">
                ⚠️ {compatError}
              </p>
            )}

            <button
              type="button"
              onClick={() => void runAnalysis("compatibility")}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#9f2d5e] to-[#b54872] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
            >
              {partnerName.trim()
                ? `💕 ${partnerName.trim()}님과의 궁합 알아보기 →`
                : "💕 궁합 알아보기 →"}
            </button>
          </div>
        </div>
      )}

      <ProfileManagerModal
        open={profileModalOpen}
        profiles={savedProfiles}
        activeProfileId={activeProfile?.id ?? null}
        initialOpenForm={profileInitialForm}
        pendingActionLabel={
          pendingAction?.type === "menu"
            ? pendingAction.menu === "today"
              ? "☀️ 오늘 일진 · 조선 신분 행운카드 #1 무료 보기"
              : pendingAction.scrollToSajuCard
                ? "✨ 내 사주 카드 미리보기"
                : `${
                    SAJU_CATALOG_ITEMS.find((c) => c.id === pendingAction.menu)
                      ?.title ?? "오늘의 운세"
                  } 보기`
            : pendingAction?.type === "chat"
            ? "💬 달토 1:1 상담실 (무료 수다권 3회) 입장하기"
            : undefined
        }
        onClose={() => {
          setProfileModalOpen(false);
          setProfileInitialForm(false);
          setPendingAction(null);
        }}
        onSelectProfile={(prof) => {
          const hasPending = Boolean(pendingAction);
          const preservePartner =
            pendingAction?.type === "menu" &&
            pendingAction.menu === "compatibility";
          activateSavedProfile(prof, { preservePartner });
          setProfileModalOpen(false);
          setProfileInitialForm(false);
          if (hasPending) {
            runPendingWithProfile(prof);
          } else {
            setPhase("home");
            setReport(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
        onSaveProfile={(input) => {
          const nextId = input.id || createProfileId();
          const savedItem: SavedSajuProfile = {
            id: nextId,
            name: input.name,
            relation: input.relation,
            customRelation: input.customRelation,
            gender: input.gender,
            birthDate: input.birthDate,
            calendarType: input.calendarType,
            birthHour: input.birthHour,
            exactTime: input.exactTime,
            birthCity: input.birthCity,
          };
          const nextList = input.id
            ? savedProfiles.map((p) => (p.id === nextId ? savedItem : p))
            : [savedItem, ...savedProfiles];
          setSavedProfiles(nextList);
          try {
            localStorage.setItem(
              PROFILES_STORAGE_KEY,
              JSON.stringify(nextList)
            );
          } catch {}

          const preservePartner =
            pendingAction?.type === "menu" &&
            pendingAction.menu === "compatibility";
          activateSavedProfile(savedItem, { preservePartner });
          setProfileModalOpen(false);
          setProfileInitialForm(false);
          runPendingWithProfile(savedItem);
        }}
        onDeleteProfile={(id) => {
          const nextList = savedProfiles.filter((p) => p.id !== id);
          setSavedProfiles(nextList);
          try {
            localStorage.setItem(
              PROFILES_STORAGE_KEY,
              JSON.stringify(nextList)
            );
          } catch {}
          if (activeProfileId === id) {
            if (nextList[0]) {
              activateSavedProfile(nextList[0]);
            } else {
              setActiveProfileId(null);
              try {
                localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
              } catch {}
            }
          }
        }}
        onOpenArchive={() => setArchiveOpen(true)}
      />

      <ArchiveModal
        open={archiveOpen}
        currentReportId={report?.id}
        unlockedReportIds={wallet.unlockedReportIds}
        onClose={() => setArchiveOpen(false)}
        onBeforeRouteNavigate={markRouteNavigating}
        onWalletRestored={(restoredWallet, phoneMasked) => {
          if (phoneMasked) {
            authPhoneRef.current = phoneMasked;
            setAuthenticatedPhoneMasked(phoneMasked);
          }
          applyServerWallet(restoredWallet);
        }}
        onSessionCleared={handleSessionCleared}
        onSelectReport={(selectedReport, _selectedPlan, selectedPhone) => {
          const isFullUnlocked =
            selectedReport.input.menu === "today"
              ? wallet.unlockedReportIds.includes(`unlock_today_${selectedReport.id}`)
              : wallet.unlockedReportIds.includes(selectedReport.id);
          const isTodayCardOnly =
            !isFullUnlocked &&
            wallet.unlockedReportIds.includes(
              `today_card_${getTodayKstDateKey()}_${selectedReport.id}`
            );
          setReport(selectedReport);
          setPaidPlan(isFullUnlocked ? "allinone" : null);
          setResultInitialTab(isTodayCardOnly ? "today" : undefined);
          setResultScrollToSajuCard(false);
          setKeeperPhone(selectedPhone ?? "");
          setPhase("result");
          window.scrollTo({ top: 0, behavior: "smooth" });
          // 이미 해금된 리포트가 로컬 캐시에 마스킹 본문으로만 남아 있었다면 서버에서 무과금 즉시 복원
          if (isFullUnlocked && isRedactedReport(selectedReport)) {
            const unlockKey =
              selectedReport.input.menu === "today"
                ? `unlock_today_${selectedReport.id}`
                : selectedReport.id;
            void syncServerWalletSpend({
              action: "unlock_report",
              cost: 0,
              unlockKey,
              input: selectedReport.input,
              report: selectedReport,
            }).then((res) => {
              if (res.ok && res.report) {
                setReport(res.report);
                setPaidPlan("allinone");
                upsertLocalArchive(res.report, "allinone", selectedPhone);
              } else if (!res.ok) {
                setPaidPlan(null);
                showPageNotice(
                  res.error ||
                    "보관된 결과지를 서버에서 복원하지 못했어요. 휴대폰 인증 후 다시 열어주세요."
                );
              }
            });
          }
        }}
      />

      {chatOpen && (
        <SajuChatDrawer
          open={chatOpen}
          walletId={wallet.walletId}
          profile={{
            name: activeProfile?.name || wallet.profile.name || "회원",
            gender: activeProfile?.gender || wallet.profile.gender,
            birthDate: activeProfile?.birthDate || wallet.profile.birthDate,
            calendarType: activeProfile?.calendarType || wallet.profile.calendarType,
            birthHour:
              activeProfile?.exactTime ||
              activeProfile?.birthHour ||
              wallet.profile.birthHour,
            birthRegion:
              activeProfile?.birthCity ||
              wallet.profile.birthRegion ||
              "서울",
          }}
          coins={wallet.coins}
          freeChatTickets={wallet.freeChatTickets}
          followUpCredits={wallet.chatFollowUpCredits ?? 0}
          initialContext={chatContext}
          initialPersonaId={chatInitialPersonaId}
          activeReport={chatContext ? report : null}
          isReportUnlocked={Boolean(paidPlan)}
          onClose={() => {
            setChatOpen(false);
            setChatInitialPersonaId(undefined);
          }}
          onConsumeForChat={handleConsumeForChat}
          onRefundForChat={handleRefundForChat}
          onWalletSynced={applyServerWallet}
          onUnauthorized={() => {
            setChatOpen(false);
            openChargeForNeed(1, "달토 1:1 수다 이용");
          }}
          onOpenChargeModal={() =>
            openChargeForNeed(1, "달토 1:1 수다 9회 충전")
          }
        />
      )}

      {chargeOpen && (
        <WalletChargeModal
          open={chargeOpen}
          initialTab={chargeInitialTab}
          initialPackId={chargeInitialPackId}
          requiredCoins={chargeRequiredCoins}
          unlockContextLabel={chargeContextLabel}
          currentCoins={wallet.coins}
          authenticatedPhoneMasked={authenticatedPhoneMasked}
          sessionChecked={sessionChecked}
          profile={
            activeProfile
              ? {
                  name: activeProfile.name,
                  birthDate: activeProfile.birthDate,
                  gender: activeProfile.gender,
                  calendarType: activeProfile.calendarType,
                  birthHour: activeProfile.birthHour,
                }
              : wallet.profile
          }
          onClose={() => setChargeOpen(false)}
          onWalletSynced={(serverWallet, phoneMasked) => {
            if (phoneMasked) {
              authPhoneRef.current = phoneMasked;
              setAuthenticatedPhoneMasked(phoneMasked);
            }
            applyServerWallet(serverWallet);
          }}
          onSessionCleared={handleSessionCleared}
        />
      )}

      {supportOpen && (
        <SupportCenterModal
          open={supportOpen}
          initialView={supportInitialView}
          defaultPhone={keeperPhone}
          walletCoins={wallet.coins}
          unlockedReportIds={wallet.unlockedReportIds}
          onClose={() => setSupportOpen(false)}
          onOpenReviewBoard={() => {
            setPhase("home");
            openAndScrollToBottomReviews();
          }}
        />
      )}

      <MyPageDrawer
        open={menuOpen}
        activeProfile={activeProfile}
        wallet={wallet}
        authenticatedPhoneMasked={authenticatedPhoneMasked}
        onClose={() => setMenuOpen(false)}
        onBeforeRouteNavigate={markRouteNavigating}
        onOpenProfileManager={() => {
          setPendingAction(null);
          setProfileInitialForm(!activeProfile);
          setProfileModalOpen(true);
        }}
        onOpenChargeModal={() => {
          setChargeInitialTab("charge");
          setChargeOpen(true);
        }}
        onOpenSupport={() => openSupportModal("hub")}
        onOpenArchive={() => setArchiveOpen(true)}
        onExchangeCarrotForChats={handleExchangeCarrotForChats}
        onGiftCarrots={handleGiftCarrots}
        onRedeemCoupon={handleRedeemCoupon}
        onWalletRestored={(restoredWallet, phoneMasked) => {
          if (phoneMasked) {
            authPhoneRef.current = phoneMasked;
            setAuthenticatedPhoneMasked(phoneMasked);
          }
          applyServerWallet(restoredWallet);
        }}
        onReviewSubmitted={() =>
          setReviewMarqueeVersion((prev) => prev + 1)
        }
        onSessionCleared={handleSessionCleared}
        onClearDeviceCache={handleClearDeviceCache}
      />

      {pageNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[70] max-w-[390px] w-[calc(100%-2rem)] rounded-2xl bg-[#261e3c]/95 text-white px-4 py-3 text-xs font-bold shadow-[0_14px_36px_rgba(38,30,60,0.32)] border border-white/15 text-center break-keep"
        >
          {pageNotice}
        </div>
      )}
    </>
  );
}
