"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  Clover,
  FolderOpen,
  HeartHandshake,
  HelpCircle,
  Home,
  Menu,
  MessageCircle,
  Plus,
  Sparkles,
  Ticket,
  UserRound,
  X,
} from "lucide-react";
import {
  BENCHMARK_REVIEWS,
  BIRTH_HOUR_OPTIONS,
  generateSajuReport,
  getKst23ResetCycleKey,
  getNext23KstCountdown,
} from "@/lib/saju-engine";
import type {
  AccountSession,
  DailyCatcherDraw,
  MenuCategory,
  PaymentPlan,
  SajuInput,
  SajuReport,
  SavedSajuProfile,
  WalletProfile,
  WalletState,
} from "@/lib/saju-types";
import {
  signInWithSupabaseOAuth,
  signOutSupabase,
} from "@/lib/supabase-browser";
import { AuraBackground } from "@/components/AuraBackground";
import { getLuckyRankByScore } from "@/lib/luckyRanks";
import { TEN_STEM_BG_THEMES, getStemBgImage, type StemBgTheme } from "@/lib/elementVisuals";
import { preventKoreanWidow } from "@/lib/text-balance";
import {
  PAYMENT_HISTORY_STORAGE_KEY,
  REDEEMED_COUPONS_STORAGE_KEY,
  appendPaymentHistory,
  clearGuestArchive,
  createProfileId,
  loadLocalArchive,
  setArchiveAccountKey,
  upsertLocalArchive,
} from "@/lib/client-storage";
import type { ChatConsumptionReceipt } from "@/components/SajuChatDrawer";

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

const FortuneCatcherModal = dynamic(
  () =>
    import("@/components/FortuneCatcherModal").then(
      (m) => m.FortuneCatcherModal
    ),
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
const SocialLoginModal = dynamic(
  () => import("@/components/SocialLoginModal").then((m) => m.SocialLoginModal),
  { ssr: false }
);
const SupportCenterModal = dynamic(
  () =>
    import("@/components/SupportCenterModal").then(
      (m) => m.SupportCenterModal
    ),
  { ssr: false }
);
const WalletChargeModal = dynamic(
  () =>
    import("@/components/WalletChargeModal").then((m) => m.WalletChargeModal),
  { ssr: false }
);

type ScreenPhase = "home" | "analyzing" | "result";

const WALLET_STORAGE_KEY = "sajufact_wallet_v1";
const PAYWALL_SCHEMA_VERSION = 2;
const PROFILES_STORAGE_KEY = "sajufact_saved_profiles_v1";
const ACTIVE_PROFILE_STORAGE_KEY = "sajufact_active_profile_id_v1";
const getProfilesStorageKey = (accountKey?: string | null) =>
  accountKey ? `${PROFILES_STORAGE_KEY}_${accountKey}` : PROFILES_STORAGE_KEY;
const getActiveProfileStorageKey = (accountKey?: string | null) =>
  accountKey
    ? `${ACTIVE_PROFILE_STORAGE_KEY}_${accountKey}`
    : ACTIVE_PROFILE_STORAGE_KEY;
const SESSION_STORAGE_KEY = "sajufact_account_session_v1";
const DAILY_DRAW_STORAGE_KEY = "sajufact_daily_draw_v1";

const SAJU_CATALOG_ITEMS: Array<{
  id: MenuCategory;
  category: "basic" | "love" | "timing";
  title: string;
  subtitle: string;
  coinCost: number;
  image: string;
  badge?: "BEST" | "NEW" | "인기";
}> = [
  {
    id: "lifetime",
    category: "basic",
    title: "990원 사주",
    subtitle: "타고난 자연 물상 · 기질 · 재물 · 개운 사물 총정리",
    coinCost: 1,
    badge: "BEST",
    image: "/mascot/dalto-basic-v2.jpg",
  },
  {
    id: "newyear2027",
    category: "basic",
    title: "2027 정미년 신년운세",
    subtitle: "월별 상승·주의 흐름과 올해 황금 타이밍",
    coinCost: 1,
    badge: "NEW",
    image: "/mascot/dalto-newyear2027-v2.jpg",
  },
  {
    id: "love",
    category: "love",
    title: "연애·도화살 운세",
    subtitle: "끌리는 인연 유형, 썸·결혼·재회 흐름",
    coinCost: 1,
    image: "/mascot/dalto-love-v2.jpg",
  },
  {
    id: "compatibility",
    category: "love",
    title: "너와 나의 오행 궁합",
    subtitle: "상대방·관계별 궁합 점수, 오늘·내일 케미 & 추천 행동",
    coinCost: 1,
    badge: "인기",
    image: "/mascot/dalto-compat-v2.jpg",
  },
  {
    id: "daeun",
    category: "timing",
    title: "인생 10년 대운",
    subtitle: "10년 주기 인생 전성기와 전환점 스캔",
    coinCost: 2,
    image: "/mascot/dalto-daeun-v2.jpg",
  },
  {
    id: "yeonun",
    category: "timing",
    title: "2026~2028 3년 흐름",
    subtitle: "3개년 커리어·재물 상승곡선 비교",
    coinCost: 1,
    image: "/mascot/dalto-yeonun-v2.jpg",
  },
  {
    id: "taekil",
    category: "timing",
    title: "계약·이직·고백 길일",
    subtitle: "내 일주와 합이 맞는 대박 날짜 3선",
    coinCost: 1,
    image: "/mascot/dalto-taekil-v2.jpg",
  },
  {
    id: "exam",
    category: "timing",
    title: "시험·합격운",
    subtitle: "수능·자격증·공무원·이직 면접 합격 타이밍 스캔",
    coinCost: 1,
    badge: "NEW",
    image: "/mascot/dalto-exam-v2.jpg",
  },
];

const HOME_FAQ_ITEMS = [
  {
    q: "달토사주는 어떤 서비스인가요?",
    a: "달토사주는 생년월일시를 바탕으로 타고난 오행과 자연 물상(큰 소나무·태양·보석 등)을 쉽고 다정하게 풀어드리는 AI 명리 서비스예요. 딱딱한 한자 풀이 대신 현실 맞춤 조언과 부족한 오행을 채워주는 행운 컬러·숫자·사물을 알려드리고, 9:16·4:5 달토 사주 카드와 오늘의 행운카드로 소장할 수 있습니다.",
  },
  {
    q: "990원 사주, 정말 990원인가요?",
    a: "네, 정말 990원이에요! 당근 1개(990원)만 사용하면 990원 사주(내 사주 원국 풀이) 전체 리포트와 전용 사주 카드(9:16·4:5)까지 추가 결제 없이 한 번에 열리고, 한 번 열어본 리포트는 내 보관함에 무료로 평생 보관됩니다.",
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
    a: "오늘의 일진(오늘 운세 총평·오행 흐름)은 완전 무료로 이용할 수 있어요. 모든 정밀 사주 리포트와 내 사주 카드도 앞부분 30%를 무료로 미리 확인해 보실 수 있으며, 달토 1:1 상담실에서는 매일 밤 11시마다 무료 수다권 1장(수다 3회)이 자동 충전됩니다.",
  },
  {
    q: "달토 1:1 상담실 수다권과 당근 차감은 어떻게 되나요?",
    a: "매일 밤 11시마다 무료 수다권 1장(수다 3회)이 자동 충전돼요. 무료 수다권을 다 쓰면 수다 채팅에서 당근 1개(990원)를 수다 9회로 교환해 이용할 수 있고, 네트워크 오류로 답변 생성에 실패하면 차감된 수다권·당근은 즉시 자동 반환됩니다.",
  },
  {
    q: "환불 규정은 어떻게 되나요?",
    a: "사용하지 않은 미사용 당근 패키지는 결제일로부터 7일 이내 우측 상단 문의하기(?)의 '환불 요청' 메뉴로 접수해 주시면 전액 환불 가능합니다. 이미 당근을 사용해 열람한 디지털 사주 리포트는 콘텐츠 특성상 환불이 제한됩니다.",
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

function getTodayKstDateKey(): string {
  const kst = new Date(Date.now() + 9 * 3600000);
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(kst.getUTCDate()).padStart(2, "0")}`;
}

type PendingAction =
  | { type: "menu"; menu: MenuCategory }
  | { type: "chat"; context?: string }
  | null;

export default function HomePage() {
  const [phase, setPhase] = useState<ScreenPhase>("home");

  // 저장된 다중 사주 프로필 & 로그인 세션 (본인·가족·연인·친구·지인·직장동료)
  const [savedProfiles, setSavedProfiles] = useState<SavedSajuProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [accountSession, setAccountSession] = useState<AccountSession | null>(
    null
  );
  useEffect(() => {
    setArchiveAccountKey(accountSession?.accountKey ?? null);
  }, [accountSession]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // 궁합 스캔 상대방 정보
  const [compatSheetOpen, setCompatSheetOpen] = useState(false);
  const [analyzingMenu, setAnalyzingMenu] = useState<MenuCategory | null>(null);
  const [partnerName, setPartnerName] = useState("");
  const [partnerBirthDate, setPartnerBirthDate] = useState("");
  const [partnerBirthHour, setPartnerBirthHour] = useState("unknown");
  const [partnerRelation, setPartnerRelation] = useState<string>("연인");
  const [compatError, setCompatError] = useState<string | null>(null);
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
  const [countdownLabel, setCountdownLabel] = useState("");
  const [homeTab, setHomeTab] = useState<"today" | "reports" | "faq">("today");
  const [previewLuckyScore, setPreviewLuckyScore] = useState<number>(96);
  const [previewStemTheme, setPreviewStemTheme] = useState<StemBgTheme>(
    TEN_STEM_BG_THEMES["乙"]
  );

  useEffect(() => {
    const randomScore = Math.floor(Math.random() * 101);
    const stemThemes = Object.values(TEN_STEM_BG_THEMES);
    const randomTheme =
      stemThemes[Math.floor(Math.random() * stemThemes.length)];
    setPreviewLuckyScore(randomScore);
    if (randomTheme) {
      setPreviewStemTheme(randomTheme);
    }
  }, []);

  const previewLuckyRank = getLuckyRankByScore(previewLuckyScore);
  const selectHomeTab = (tab: "today" | "reports" | "faq") => {
    setHomeTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [catalogFilter, setCatalogFilter] = useState<
    "all" | "basic" | "love" | "timing"
  >("all");

  const [report, setReport] = useState<SajuReport | null>(null);
  const [paidPlan, setPaidPlan] = useState<PaymentPlan | null>(null);
  const [resultInitialTab, setResultInitialTab] = useState<
    "deep" | "today" | "core" | "card" | "flow" | undefined
  >(undefined);
  const [keeperPhone, setKeeperPhone] = useState<string>("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatContext, setChatContext] = useState<string | undefined>(undefined);
  const [isRestoringUrl, setIsRestoringUrl] = useState(false);
  const [socialLoginOpen, setSocialLoginOpen] = useState(false);
  const [profileInitialForm, setProfileInitialForm] = useState(false);
  const [catcherModalOpen, setCatcherModalOpen] = useState(false);
  const [dailyDraw, setDailyDraw] = useState<DailyCatcherDraw | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const [policyModal, setPolicyModal] = useState<"terms" | "privacy" | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const uiDepth =
    (phase !== "home" ? 1 : 0) +
    (policyModal !== null ? 1 : 0) +
    (supportOpen ? 1 : 0) +
    (menuOpen ? 1 : 0) +
    (chargeOpen ? 1 : 0) +
    (archiveOpen ? 1 : 0) +
    (catcherModalOpen ? 1 : 0) +
    (socialLoginOpen ? 1 : 0) +
    (profileModalOpen ? 1 : 0) +
    (chatOpen ? 1 : 0) +
    (compatSheetOpen ? 1 : 0);

  const pushedDepthRef = useRef(0);
  const ignorePopCountRef = useRef(0);
  const isHandlingPopRef = useRef(false);
  const navStateRef = useRef({
    phase,
    policyModal,
    supportOpen,
    menuOpen,
    chargeOpen,
    archiveOpen,
    catcherModalOpen,
    socialLoginOpen,
    profileModalOpen,
    chatOpen,
    compatSheetOpen,
  });

  useEffect(() => {
    navStateRef.current = {
      phase,
      policyModal,
      supportOpen,
      menuOpen,
      chargeOpen,
      archiveOpen,
      catcherModalOpen,
      socialLoginOpen,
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
      if (cur.policyModal !== null) {
        setPolicyModal(null);
      } else if (cur.supportOpen) {
        setSupportOpen(false);
      } else if (cur.menuOpen) {
        setMenuOpen(false);
      } else if (cur.chargeOpen) {
        setChargeOpen(false);
      } else if (cur.archiveOpen) {
        setArchiveOpen(false);
      } else if (cur.catcherModalOpen) {
        setCatcherModalOpen(false);
      } else if (cur.socialLoginOpen) {
        setSocialLoginOpen(false);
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

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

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
        phase === "result" && report?.id
          ? `/?saved=${encodeURIComponent(report.id)}`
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
    } else if (phase === "result" && report?.id) {
      try {
        window.history.replaceState(
          window.history.state,
          "",
          `/?saved=${encodeURIComponent(report.id)}`
        );
      } catch {}
    } else if (
      uiDepth === 0 &&
      phase === "home" &&
      window.location.search.includes("saved=")
    ) {
      try {
        window.history.replaceState(window.history.state, "", "/");
      } catch {}
    }
  }, [uiDepth, phase, report?.id]);

  const activeProfile =
    savedProfiles.find((p) => p.id === activeProfileId) ??
    savedProfiles[0] ??
    null;

  const currentProfileDraw =
    dailyDraw && activeProfile && dailyDraw.profileId === activeProfile.id
      ? dailyDraw
      : null;

  const updateWallet = (
    updater: (prev: WalletState) => WalletState
  ): WalletState => {
    const next = updater(walletRef.current);
    walletRef.current = next;
    setWallet(next);
    try {
      localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    void fetch("/api/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
    return next;
  };

  useEffect(() => {
    const syncCountdownAndRecharge = () => {
      setCountdownLabel(getNext23KstCountdown());
      const cycleKey = getKst23ResetCycleKey();
      const cur = walletRef.current;
      if (cur.lastFreeResetKey && cur.lastFreeResetKey !== cycleKey) {
        updateWallet((prev) => ({
          ...prev,
          freeChatTickets: Math.max(1, prev.freeChatTickets ?? 0),
          lastFreeResetKey: cycleKey,
        }));
      }
      const todayKey = getTodayKstDateKey();
      setDailyDraw((prev) => {
        if (prev && prev.dateKey !== todayKey) {
          try {
            localStorage.removeItem(DAILY_DRAW_STORAGE_KEY);
          } catch {}
          return null;
        }
        return prev;
      });
    };
    syncCountdownAndRecharge();
    const timer = setInterval(syncCountdownAndRecharge, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncCountdownAndRecharge();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active || typeof window === "undefined") return;

      // 1) 로컬 지갑 로드 (매일 밤 11시 무료 수다권 리셋 + 당근)
      const cycleKey = getKst23ResetCycleKey();
      try {
        const rawWallet = localStorage.getItem(WALLET_STORAGE_KEY);
        if (rawWallet) {
          const parsed = JSON.parse(rawWallet) as WalletState;
          if (parsed?.profile) {
            const needsReset = parsed.lastFreeResetKey !== cycleKey;
            const needsPaywallMigration =
              parsed.paywallVersion !== PAYWALL_SCHEMA_VERSION;
            const loadedWallet: WalletState = {
              ...parsed,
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
            if (needsReset || needsPaywallMigration) {
              try {
                localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(loadedWallet));
              } catch {}
            }
            if (needsPaywallMigration) {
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
            freeChatTickets: 1,
            lastFreeResetKey: cycleKey,
            paywallVersion: PAYWALL_SCHEMA_VERSION,
          }));
        }
      } catch {
        // ignore invalid wallet storage
      }

      // 2) 저장된 프로필 수첩 & 로그인 세션 로드
      try {
        let loadedSession: AccountSession | null = null;
        const rawSession = localStorage.getItem(SESSION_STORAGE_KEY);
        if (rawSession) {
          const parsedSession = JSON.parse(rawSession) as AccountSession;
          if (parsedSession?.loggedIn) {
            loadedSession = parsedSession;
            setAccountSession(parsedSession);
          }
        }

        if (loadedSession?.accountKey) {
          const accKey = loadedSession.accountKey;
          const rawProfs = localStorage.getItem(
            getProfilesStorageKey(accKey)
          );
          let localProfs: SavedSajuProfile[] = [];
          if (rawProfs) {
            const parsedProfs = JSON.parse(rawProfs) as SavedSajuProfile[];
            if (Array.isArray(parsedProfs)) {
              localProfs = parsedProfs;
              setSavedProfiles(parsedProfs);
            }
          }
          const savedActiveId = localStorage.getItem(
            getActiveProfileStorageKey(accKey)
          );
          if (savedActiveId) setActiveProfileId(savedActiveId);

          void fetch(
            `/api/profiles?accountKey=${encodeURIComponent(accKey)}`,
            { cache: "no-store" }
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((data: { ok?: boolean; profiles?: SavedSajuProfile[] } | null) => {
              const serverProfs = Array.isArray(data?.profiles)
                ? data.profiles
                : [];
              if (serverProfs.length > 0) {
                const merged = [...serverProfs];
                for (const lp of localProfs) {
                  if (!merged.some((sp) => sp.id === lp.id)) {
                    merged.push(lp);
                  }
                }
                setSavedProfiles(merged);
                try {
                  localStorage.setItem(
                    getProfilesStorageKey(accKey),
                    JSON.stringify(merged)
                  );
                } catch {}
                if (!savedActiveId && merged[0]) {
                  setActiveProfileId(merged[0].id);
                  try {
                    localStorage.setItem(
                      getActiveProfileStorageKey(accKey),
                      merged[0].id
                    );
                  } catch {}
                }
                setProfileModalOpen(false);
                setProfileInitialForm(false);
              } else if (localProfs.length > 0) {
                void fetch("/api/profiles", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    accountKey: accKey,
                    profiles: localProfs,
                  }),
                }).catch(() => {});
              }
            })
            .catch(() => {});
        }

        const kst = new Date(Date.now() + 9 * 3600000);
        const todayKey = `${kst.getUTCFullYear()}-${String(
          kst.getUTCMonth() + 1
        ).padStart(2, "0")}-${String(kst.getUTCDate()).padStart(2, "0")}`;
        const rawDaily = localStorage.getItem(DAILY_DRAW_STORAGE_KEY);
        if (rawDaily) {
          const parsedDaily = JSON.parse(rawDaily) as DailyCatcherDraw;
          if (parsedDaily?.dateKey === todayKey) {
            setDailyDraw(parsedDaily);
          }
        }
      } catch {
        // ignore invalid saved profiles
      }

      // 3) URL 파라미터(?auth= / ?auth_error= / ?inviter= / ?saved=) 복원
      const params = new URLSearchParams(window.location.search);
      const authStatus = params.get("auth");
      const authError = params.get("auth_error");
      if (authStatus === "ok" || authError) {
        if (authStatus === "ok") {
          setSocialLoginOpen(false);
          try {
            const accKey = (
              JSON.parse(
                localStorage.getItem(SESSION_STORAGE_KEY) || "null"
              ) as AccountSession | null
            )?.accountKey;
            const hasSavedProfs = JSON.parse(
              localStorage.getItem(getProfilesStorageKey(accKey)) || "[]"
            ) as SavedSajuProfile[];
            if (!Array.isArray(hasSavedProfs) || hasSavedProfs.length === 0) {
              setProfileInitialForm(true);
              setProfileModalOpen(true);
            }
          } catch {}
        }
        window.history.replaceState({}, "", window.location.pathname);
      }
      const inviter = params.get("inviter");
      const inviterBirth = params.get("inviterBirth");
      const savedId = params.get("saved");

      if (inviter && inviterBirth) {
        setInviterBanner({ name: inviter, birth: inviterBirth });
        setPartnerName(inviter);
        setPartnerBirthDate(inviterBirth);
        setCompatSheetOpen(true);
        setHomeTab("reports");
      } else if (savedId) {
        setIsRestoringUrl(true);
        let readUnlockedIds: string[] = [];
        try {
          const rw = localStorage.getItem(WALLET_STORAGE_KEY);
          if (rw) {
            const parsedWallet = JSON.parse(rw) as WalletState;
            readUnlockedIds =
              parsedWallet.paywallVersion === PAYWALL_SCHEMA_VERSION
                ? (parsedWallet.unlockedReportIds ?? [])
                : [];
          }
        } catch {}

        const resolveSafePlan = (rep: SajuReport): PaymentPlan | null => {
          if (rep.input.menu === "today") {
            return readUnlockedIds.includes(`unlock_today_${rep.id}`)
              ? "allinone"
              : null;
          }
          return readUnlockedIds.includes(rep.id) ? "allinone" : null;
        };

        const localHit = loadLocalArchive().find((x) => x.report.id === savedId);
        if (localHit) {
          setReport(localHit.report);
          setPaidPlan(resolveSafePlan(localHit.report));
          setKeeperPhone(localHit.keeperPhone ?? "");
          setPhase("result");
        }

        fetch(`/api/reports?id=${encodeURIComponent(savedId)}`)
          .then(async (res) => {
            if (!res.ok) return null;
            return (await res.json()) as {
              ok: boolean;
              report?: SajuReport;
              paidPlan?: PaymentPlan | null;
              keeperPhone?: string;
            };
          })
          .then((data) => {
            if (!active || !data?.ok || !data.report) return;
            const safePlan = resolveSafePlan(data.report);
            setReport(data.report);
            setPaidPlan(safePlan);
            if (data.keeperPhone) setKeeperPhone(data.keeperPhone);
            upsertLocalArchive(
              data.report,
              safePlan,
              data.keeperPhone ?? localHit?.keeperPhone
            );
            setPhase("result");
          })
          .catch(() => {})
          .finally(() => {
            if (active) setIsRestoringUrl(false);
          });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activateSavedProfile = (prof: SavedSajuProfile) => {
    setActiveProfileId(prof.id);
    setPartnerName("");
    setPartnerBirthDate("");
    setPartnerBirthHour("unknown");
    setPartnerRelation("연인");
    setCompatSheetOpen(false);
    setCompatError(null);
    try {
      localStorage.setItem(
        getActiveProfileStorageKey(accountSession?.accountKey),
        prof.id
      );
    } catch {}

    const walletProfile: WalletProfile = {
      name: prof.name,
      gender: prof.gender,
      birthDate: prof.birthDate,
      calendarType: prof.calendarType,
      birthHour: prof.birthHour,
    };
    const nextWalletId = buildWalletId(walletProfile);
    const cycleKey = getKst23ResetCycleKey();
    updateWallet((prev) => {
      const needsReset = prev.lastFreeResetKey !== cycleKey;
      return {
        ...prev,
        walletId: nextWalletId,
        profile: walletProfile,
        freeChatTickets: needsReset
          ? Math.max(1, prev.freeChatTickets ?? 0)
          : (prev.freeChatTickets ?? 0),
        lastFreeResetKey: cycleKey,
      };
    });
  };

  const runAnalysis = async (
    menu: MenuCategory,
    overrideProfile?: SavedSajuProfile,
    options?: {
      autoUnlockWithCoins?: boolean;
      previewOnly?: boolean;
      initialTab?: "deep" | "today" | "core" | "card" | "flow";
    }
  ) => {
    const targetProf = overrideProfile ?? activeProfile;
    if (!targetProf || !targetProf.name.trim()) {
      setPendingAction({ type: "menu", menu });
      if (!accountSession?.loggedIn) {
        setSocialLoginOpen(true);
      } else {
        setProfileInitialForm(true);
        setProfileModalOpen(true);
      }
      return;
    }

    const effectivePartnerName = partnerName.trim() || inviterBanner?.name || "";
    const effectivePartnerBirth =
      partnerBirthDate.trim() || inviterBanner?.birth || "";

    if (menu === "compatibility") {
      if (
        !effectivePartnerName ||
        !/^\d{4}-\d{2}-\d{2}$/.test(effectivePartnerBirth)
      ) {
        if (compatSheetOpen) {
          setCompatError(
            "상대방 이름과 생년월일 8자리(예: 1995-08-20)를 정확히 입력해 주세요."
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
      birthHour: targetProf.birthHour,
      birthRegion: targetProf.birthCity || "서울",
      worry: worryByMenu[menu],
      menu,
      partnerName:
        menu === "compatibility" ? effectivePartnerName : undefined,
      partnerBirthDate:
        menu === "compatibility" ? effectivePartnerBirth : undefined,
      partnerBirthHour:
        menu === "compatibility" ? partnerBirthHour || "unknown" : undefined,
      partnerRelation:
        menu === "compatibility" ? partnerRelation || "연인" : undefined,
    };

    const isPaidMenu = menu !== "today";
    const catalogMeta = SAJU_CATALOG_ITEMS.find((m) => m.id === menu);
    const coinCost = catalogMeta?.coinCost ?? 1;
    const previewReport = generateSajuReport(payload);
    // 유료 리포트는 실제로 당근/결제로 잠금 해제된 unlockedReportIds가 있을 때만 열린 상태로 복원
    // 미해제 상태에서도 차단 팝업 없이 모든 기능을 앞부분 30% 무료 미리보기 + 나머지 70% 블러로 바로 열람
    const currentWallet = walletRef.current;
    const alreadyUnlocked = Boolean(
      isPaidMenu && currentWallet.unlockedReportIds.includes(previewReport.id)
    );

    let forcedPaidUnlock = false;
    if (isPaidMenu && !alreadyUnlocked && options?.autoUnlockWithCoins) {
      if (currentWallet.coins < coinCost) {
        setChargeOpen(true);
        return;
      }
      updateWallet((prev) => ({
        ...prev,
        coins: prev.coins - coinCost,
        unlockedReportIds: Array.from(
          new Set([...prev.unlockedReportIds, previewReport.id])
        ),
      }));
      forcedPaidUnlock = true;
    }

    setCompatSheetOpen(false);
    setAnalyzingMenu(menu);
    setPhase("analyzing");
    window.scrollTo({ top: 0, behavior: "auto" });

    const minDelayMs = menu === "compatibility" ? 1350 : 2000;
    const minDelayPromise = new Promise((resolve) => setTimeout(resolve, minDelayMs));
    const analyzeController = new AbortController();
    const analyzeTimer = setTimeout(() => analyzeController.abort(), 6500);
    const apiPromise = fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

    const [, computedReport] = await Promise.all([minDelayPromise, apiPromise]);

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

    setReport(computedReport);
    setPaidPlan(restoredPlan);
    setResultInitialTab(options?.initialTab);
    setCompatSheetOpen(false);
    setPhase("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenChat = (
    contextText?: string,
    overrideProfile?: SavedSajuProfile
  ) => {
    const targetProf = overrideProfile ?? activeProfile;
    if (!targetProf || !targetProf.name.trim()) {
      setPendingAction({ type: "chat", context: contextText });
      if (!accountSession?.loggedIn) {
        setSocialLoginOpen(true);
      } else {
        setProfileInitialForm(true);
        setProfileModalOpen(true);
      }
      return;
    }
    setChatContext(contextText);
    setChatOpen(true);
  };

  const runPendingWithProfile = (prof: SavedSajuProfile) => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;
    if (action.type === "menu") {
      void runAnalysis(action.menu, prof);
    } else if (action.type === "chat") {
      handleOpenChat(action.context, prof);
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
    if (walletRef.current.coins < qty) return false;
    updateWallet((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - qty),
      chatFollowUpCredits: (prev.chatFollowUpCredits ?? 0) + qty * 9,
    }));
    appendPaymentHistory({
      id: `pay-${Date.now()}`,
      kind: "exchange",
      title: `당근 ${qty}개 → 수다 ${qty * 9}회 교환`,
      amountText: `+수다 ${qty * 9}회`,
      detail: `당근 ${qty}개 차감`,
      createdAt: new Date().toLocaleString("ko-KR"),
    });
    return true;
  };

  const handleGiftCarrots = (
    carrotQty: number,
    recipientName: string,
    message: string
  ): string | null => {
    const qty = Math.max(1, Math.floor(carrotQty));
    if (walletRef.current.coins < qty) return null;
    updateWallet((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - qty),
    }));
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const code = `GIFT-${qty}-${rand}`;
    appendPaymentHistory({
      id: `pay-${Date.now()}`,
      kind: "gift",
      title: `${recipientName}님께 당근 ${qty}개 선물`,
      amountText: `-🥕 ${qty}개`,
      detail: message ? `코드 ${code} · "${message}"` : `코드 ${code}`,
      createdAt: new Date().toLocaleString("ko-KR"),
    });
    return code;
  };

  const handleRedeemCoupon = (
    rawCode: string
  ): { ok: boolean; message: string } => {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      return { ok: false, message: "쿠폰 코드를 입력해 주세요." };
    }

    let redeemedList: string[] = [];
    try {
      const raw = localStorage.getItem(REDEEMED_COUPONS_STORAGE_KEY);
      if (raw) redeemedList = JSON.parse(raw) as string[];
    } catch {}

    if (redeemedList.includes(code)) {
      return { ok: false, message: "이미 등록된 쿠폰 코드입니다." };
    }

    let addCoins = 0;
    let addChats = 0;
    let title = "";

    const giftMatch = /^GIFT-(\d+)-[A-Z0-9]{4,}$/.exec(code);
    if (code === "DALTO2027" || code === "MOONRABBIT") {
      addCoins = 1;
      title = `${code} 오픈 기념 당근 쿠폰`;
    } else if (code === "WELCOME9") {
      addChats = 3;
      title = "WELCOME9 수다 3회 쿠폰";
    } else if (giftMatch) {
      const parsedQty = Math.min(50, Math.max(1, Number(giftMatch[1])));
      addCoins = parsedQty;
      title = `선물받은 당근 ${parsedQty}개 코드`;
    } else {
      return {
        ok: false,
        message: "유효하지 않은 쿠폰입니다. (DALTO2027 · WELCOME9 확인)",
      };
    }

    updateWallet((prev) => ({
      ...prev,
      coins: prev.coins + addCoins,
      chatFollowUpCredits: (prev.chatFollowUpCredits ?? 0) + addChats,
    }));

    try {
      localStorage.setItem(
        REDEEMED_COUPONS_STORAGE_KEY,
        JSON.stringify([...redeemedList, code])
      );
    } catch {}

    appendPaymentHistory({
      id: `pay-${Date.now()}`,
      kind: "coupon",
      title,
      amountText: addCoins > 0 ? `+🥕 ${addCoins}개` : `+수다 ${addChats}회`,
      detail: `코드 ${code}`,
      createdAt: new Date().toLocaleString("ko-KR"),
    });

    return {
      ok: true,
      message:
        addCoins > 0
          ? `쿠폰 등록 완료! 🥕 당근 ${addCoins}개가 지급되었어요.`
          : `쿠폰 등록 완료! 💬 수다 ${addChats}회가 지급되었어요.`,
    };
  };

  const handleLogout = () => {
    setAccountSession(null);
    setArchiveAccountKey(null);
    clearGuestArchive();
    setActiveProfileId(null);
    setSavedProfiles([]);
    setProfileModalOpen(false);
    setProfileInitialForm(false);
    const cycleKey = getKst23ResetCycleKey();
    const freshGuestWallet: WalletState = {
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
    setWallet(freshGuestWallet);
    void signOutSupabase();
    try {
      localStorage.removeItem(WALLET_STORAGE_KEY);
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
    setMenuOpen(false);
  };

  const handleWithdraw = () => {
    void signOutSupabase();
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
    try {
      [
        WALLET_STORAGE_KEY,
        PROFILES_STORAGE_KEY,
        ACTIVE_PROFILE_STORAGE_KEY,
        SESSION_STORAGE_KEY,
        DAILY_DRAW_STORAGE_KEY,
        "sajufact_reports_v1",
        "sajufact_support_inquiries_v1",
        PAYMENT_HISTORY_STORAGE_KEY,
        REDEEMED_COUPONS_STORAGE_KEY,
      ].forEach((k) => localStorage.removeItem(k));
    } catch {}
    walletRef.current = freshWallet;
    setWallet(freshWallet);
    setSavedProfiles([]);
    setActiveProfileId(null);
    setAccountSession(null);
    setDailyDraw(null);
    setReport(null);
    setPaidPlan(null);
    setPhase("home");
    setMenuOpen(false);
  };

  const handleUnlockReportWithCoins = (
    reportId: string,
    coinCost: number
  ): boolean => {
    const cur = walletRef.current;
    if (cur.unlockedReportIds.includes(reportId)) return true;
    if (cur.coins < coinCost) return false;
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
    const isTodayCard = reportId.startsWith("today_card_");
    appendPaymentHistory({
      id: `pay-${Date.now()}`,
      kind: "redraw",
      title: isTodayCard ? "오늘의 행운카드 열기" : "정밀 사주 리포트 열기",
      amountText: `-🥕 ${coinCost}개`,
      detail: isTodayCard
        ? "오늘의 신분 토끼 카드 잠금 해제"
        : "전체 풀이 · 사주 카드 잠금 해제",
      createdAt: new Date().toLocaleString("ko-KR"),
    });
    return true;
  };

  const handleRedrawCardWithCoins = (
    kind: "today" | "saju",
    cost = 1
  ): boolean => {
    if (walletRef.current.coins < cost) return false;
    updateWallet((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins - cost),
    }));
    appendPaymentHistory({
      id: `pay-${Date.now()}`,
      kind: "redraw",
      title: `${kind === "today" ? "오늘의 행운카드" : "내 사주 카드"} 다시 뽑기`,
      amountText: `-🥕 ${cost}개`,
      detail: "랜덤 티어·일러스트 1회 소환",
      createdAt: new Date().toLocaleString("ko-KR"),
    });
    return true;
  };

  const handleGoHome = () => {
    setPhase("home");
    setHomeTab("today");
    setProfileModalOpen(false);
    setProfileInitialForm(false);
    setSocialLoginOpen(false);
    setCatcherModalOpen(false);
    setArchiveOpen(false);
    setChargeOpen(false);
    setChatOpen(false);
    setCompatSheetOpen(false);
    setSupportOpen(false);
    setMenuOpen(false);
    setPolicyModal(null);
    setPendingAction(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <AuraBackground
        element={phase === "result" && report ? report.dominantElement : "default"}
      />

      {/* 상단 고정 GNB — 모바일/데스크톱 모두 달토사주·지갑·프로필·보관함·문의·메뉴 한눈에 표시 */}
      <header className="fixed top-0 inset-x-0 z-40 w-full backdrop-blur-xl bg-white/88 border-b border-violet-100/90 shadow-[0_2px_12px_rgba(42,29,79,0.05)]">
        <div className="max-w-6xl mx-auto px-2 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-1 sm:gap-2">
          <button
            type="button"
            onClick={handleGoHome}
            aria-label="달토사주 홈으로 이동"
            title="홈으로 이동"
            className="group flex items-center gap-1 sm:gap-2 text-left shrink-0"
          >
            <span className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#2b1e4c] via-[#4a327a] to-[#7951a3] border border-violet-300/60 shadow-sm flex items-center justify-center p-0.5 group-hover:scale-105 active:scale-95 transition">
              <img
                src="/logo/dalto-logo.png"
                alt="달토사주 로고"
                className="w-5 h-5 sm:w-8 sm:h-8 object-contain scale-110 brightness-110 contrast-125 saturate-150 drop-shadow-[0_0_5px_rgba(255,225,248,0.7)]"
              />
            </span>
            <span className="font-serif text-[13px] sm:text-lg font-black tracking-tight text-[#1c1b22] whitespace-nowrap">
              달토사주
            </span>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-full bg-gradient-to-r from-[#fff5eb] via-white to-[#fdf0f6] border border-orange-200/80 shadow-xs p-0.5 text-[10px] sm:text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setChargeOpen(true)}
                aria-label="당근 충전하기"
                title="클릭해서 당근 충전하기"
                className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-full hover:bg-orange-100/80 text-orange-800 transition whitespace-nowrap"
              >
                <span>
                  🥕 <span className="hidden sm:inline">당근 </span>
                  {wallet.coins}
                </span>
                <span className="inline-flex items-center justify-center w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-orange-500 text-white shadow-2xs">
                  <Plus className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </button>
              <span className="w-px h-3.5 bg-orange-200/80 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleOpenChat()}
                aria-label="무료 수다권으로 달토 1:1 상담 열기"
                title="무료 수다권 · 매일 밤 11시 1장 충전"
                className="inline-flex items-center gap-0.5 px-1.5 sm:px-2.5 py-1 rounded-full hover:bg-rose-100/70 text-rose-600 transition whitespace-nowrap"
              >
                <Ticket className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{wallet.freeChatTickets}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingAction(null);
                if (!accountSession?.loggedIn && !activeProfile) {
                  setSocialLoginOpen(true);
                } else {
                  setProfileInitialForm(false);
                  setProfileModalOpen(true);
                }
              }}
              className={
                accountSession?.loggedIn || activeProfile
                  ? "inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-full bg-white/95 hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-[10px] sm:text-[11px] font-extrabold transition whitespace-nowrap shadow-2xs"
                  : "inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-full bg-[#ffe46b] hover:bg-[#ffd93d] text-slate-900 text-[10px] sm:text-[11px] font-black transition whitespace-nowrap shadow-2xs"
              }
            >
              {accountSession?.loggedIn || activeProfile ? (
                <>
                  <UserRound className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-violet-500 shrink-0" />
                  <span className="whitespace-nowrap">
                    {activeProfile ? (
                      <>
                        {activeProfile.name}
                        <span className="hidden sm:inline">
                          ({activeProfile.relation})
                        </span>
                      </>
                    ) : (
                      accountSession?.label
                    )}
                  </span>
                </>
              ) : (
                <span>로그인</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              aria-label="내 결과 다시 보기"
              title="내 사주 결과 다시 보기"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full bg-white/95 hover:bg-amber-50 border border-amber-200/80 text-[10px] sm:text-[11px] font-extrabold text-slate-800 transition whitespace-nowrap shadow-2xs"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="sm:hidden">내 결과</span>
              <span className="hidden sm:inline">내 결과 다시 보기</span>
            </button>
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              aria-label="문의하기"
              title="문의하기 · 오류·피드백·리뷰·환불"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 hover:bg-violet-50 border border-violet-200/80 flex items-center justify-center text-[#4c3787] transition shadow-2xs shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="메뉴 열기"
              title="메뉴"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 hover:bg-violet-50 border border-violet-200/80 flex items-center justify-center text-[#4c3787] transition shadow-2xs shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>
      <div className="h-14 shrink-0" aria-hidden="true" />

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
          fastMode={analyzingMenu === "compatibility"}
        />
      )}

      {phase === "result" && report && (
        <ResultView
          key={report.id}
          initialReport={report}
          initialPaidPlan={paidPlan}
          initialTodayCardUnlocked={wallet.unlockedReportIds.includes(
            `today_card_${getTodayKstDateKey()}_${report.id}`
          )}
          initialTab={resultInitialTab}
          onGoDeepTab={() => {
            setPhase("home");
            setReport(null);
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
          onOpenChargeModal={() => setChargeOpen(true)}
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
            setPartnerBirthHour("unknown");
            setPartnerRelation("연인");
            setCompatError(null);
            setCompatSheetOpen(true);
          }}
          onResetHome={() => {
            setPhase("home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}

      {phase === "home" && (
        <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 pt-5 pb-28 space-y-6 relative">
          {/* 홈 화면 3탭 네비게이션 */}
          <div className="sticky top-[62px] z-30">
            <div
              role="tablist"
              aria-label="홈 화면 탭"
              className="grid grid-cols-3 gap-1 p-1.5 rounded-2xl bg-white/92 backdrop-blur-xl border border-violet-100/95 shadow-[0_6px_20px_rgba(42,29,79,0.08)]"
            >
              {(
                [
                  { id: "today", icon: "🌙", label: "오늘의 달토" },
                  { id: "reports", icon: "🔮", label: "정밀 사주" },
                  { id: "faq", icon: "💬", label: "자주 묻는 질문" },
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
                    className={`relative flex items-center justify-center gap-1 sm:gap-1.5 py-2.5 px-2 rounded-xl text-[11.5px] sm:text-xs font-extrabold transition whitespace-nowrap ${
                      isActive
                        ? "bg-gradient-to-r from-[#2a1d4f] to-[#5c489b] text-white shadow-sm"
                        : "text-slate-600 hover:bg-violet-50/80 hover:text-violet-900"
                    }`}
                  >
                    <span aria-hidden="true">{tab.icon}</span>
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
              {/* ① 심플 다이어트 첫 홈 히어로 + 한 줄 2카드(오늘의 행운카드 · 내 사주 카드) 예시 */}
          <section className="moonlight-atelier-bg rounded-[32px] p-5 sm:p-7 text-white shadow-[0_24px_60px_rgba(32,20,68,0.28)] border border-violet-300/20 overflow-hidden space-y-5">
            {/* 상단 헤더 */}
            <div className="space-y-2 text-center sm:text-left">
              <h1 className="font-serif text-[22px] sm:text-3xl font-black leading-tight text-white tracking-tight break-keep text-balance">
                내 사주와 오늘 운세를{" "}
                <span className="text-amber-200 inline-block">한 장의 달토 카드로</span>
              </h1>
              <p className="text-xs sm:text-sm text-violet-100/90 leading-snug break-keep text-balance">
                {preventKoreanWidow(
                  "생년월일만 입력하면 내 오행 사주 카드와 오늘 신분 행운카드가 완성돼요."
                )}
              </p>
            </div>

            {/* 한 줄 2카드 예시 (오늘의 행운카드 · 내 사주 카드) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 max-w-2xl mx-auto">
              <button
                type="button"
                onClick={() => {
                  if (!accountSession?.loggedIn && !activeProfile) {
                    setSocialLoginOpen(true);
                  } else {
                    void runAnalysis("today", activeProfile ?? undefined);
                  }
                }}
                className="group text-left rounded-[20px] sm:rounded-[24px] overflow-hidden border-2 border-white/90 bg-gradient-to-b from-[#fffaf0] to-[#faf5ff] text-[#2b2242] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-amber-200 active:border-amber-200 hover:ring-2 hover:ring-amber-200/60 active:ring-2 active:ring-amber-200/60 hover:shadow-[0_0_24px_rgba(251,191,36,0.32),0_16px_36px_rgba(12,8,30,0.45)] active:shadow-[0_0_24px_rgba(251,191,36,0.32),0_16px_36px_rgba(12,8,30,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 transition-[box-shadow,border-color] duration-200 flex flex-col"
              >
                <div className="relative h-[126px] sm:h-[172px] w-full overflow-hidden bg-[#fffaf0] shrink-0">
                  <img
                    src={previewLuckyRank.image}
                    alt={`오늘의 행운카드 ${previewLuckyRank.titleKo} 등급 예시`}
                    className="block w-full h-full object-cover object-[50%_42%]"
                  />
                  <div className="absolute inset-x-0 -bottom-px h-8 bg-gradient-to-t from-[#fffaf0] to-transparent pointer-events-none" />
                </div>
                <div className="flex-1 px-2.5 pb-2.5 pt-1 text-center flex flex-col justify-between gap-1">
                  <div className="flex items-center justify-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full ${previewLuckyRank.pillBg} px-2 py-0.5 text-[9px] sm:text-[10px] font-black shadow-2xs whitespace-nowrap`}
                    >
                      {previewLuckyRank.emoji} {previewLuckyRank.titleKo} · {previewLuckyScore}점
                    </span>
                  </div>
                  <p className="font-serif text-[10.5px] sm:text-[12.5px] font-black leading-snug text-[#2b2242] break-keep text-balance line-clamp-2 min-h-[2.7em] flex items-center justify-center">
                    “{preventKoreanWidow(previewLuckyRank.moodHeadline)}”
                  </p>
                  <p className="text-[9px] sm:text-[10px] font-bold text-slate-500">
                    오늘의 행운카드 (예시)
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!accountSession?.loggedIn && !activeProfile) {
                    setSocialLoginOpen(true);
                  } else {
                    void runAnalysis("lifetime", activeProfile ?? undefined);
                  }
                }}
                className="group text-left rounded-[20px] sm:rounded-[24px] overflow-hidden border-2 border-white/90 bg-gradient-to-b from-[#fffaf0] to-[#f5f3ff] text-[#2b2242] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-violet-200 active:border-violet-200 hover:ring-2 hover:ring-violet-200/60 active:ring-2 active:ring-violet-200/60 hover:shadow-[0_0_24px_rgba(196,181,253,0.35),0_16px_36px_rgba(12,8,30,0.45)] active:shadow-[0_0_24px_rgba(196,181,253,0.35),0_16px_36px_rgba(12,8,30,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 transition-[box-shadow,border-color] duration-200 flex flex-col"
              >
                <div className="relative h-[126px] sm:h-[172px] w-full overflow-hidden bg-[#fffaf0] shrink-0">
                  <img
                    src={
                      activeProfile?.gender
                        ? getStemBgImage(previewStemTheme.themeKey, activeProfile.gender, 1)
                        : previewStemTheme.bgImage
                    }
                    alt={`내 사주 카드 ${previewStemTheme.themeLabel} 예시`}
                    className="block w-full h-full object-cover object-[50%_58%]"
                  />
                  <div className="absolute inset-x-0 -bottom-px h-8 bg-gradient-to-t from-[#fffaf0] to-transparent pointer-events-none" />
                </div>
                <div className="flex-1 px-2.5 pb-2.5 pt-1 text-center flex flex-col justify-between gap-1">
                  <div className="flex items-center justify-center">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold whitespace-nowrap">
                      {previewStemTheme.emoji} {previewStemTheme.themeLabel}({previewStemTheme.stemLabelKo})
                    </span>
                  </div>
                  <p className="font-serif text-[10.5px] sm:text-[12.5px] font-black leading-snug text-[#2b2242] break-keep text-balance line-clamp-2 min-h-[2.7em] flex items-center justify-center">
                    “{preventKoreanWidow(`${previewStemTheme.stemLabelKo}의 기운이 담긴 카드`)}”
                  </p>
                  <p className="text-[9px] sm:text-[10px] font-bold text-slate-500">
                    내 사주 카드 (예시)
                  </p>
                </div>
              </button>
            </div>

            {/* 핵심 실행 버튼 2개 */}
            <div className="grid grid-cols-2 gap-2.5 max-w-2xl mx-auto">
              <button
                type="button"
                onClick={() => {
                  if (!accountSession?.loggedIn && !activeProfile) {
                    setSocialLoginOpen(true);
                  } else {
                    void runAnalysis("today", activeProfile ?? undefined);
                  }
                }}
                className="py-3 px-2 sm:px-3 rounded-2xl bg-gradient-to-r from-[#ff7a90] to-[#a855f7] hover:brightness-105 text-white text-[11.5px] sm:text-sm font-black shadow-md transition whitespace-nowrap"
              >
                ☀️ 오늘 행운카드 보기
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!accountSession?.loggedIn && !activeProfile) {
                    setSocialLoginOpen(true);
                  } else {
                    void runAnalysis("lifetime", activeProfile ?? undefined);
                  }
                }}
                className="py-3 px-2 sm:px-3 rounded-2xl bg-white text-[#2a1d4f] hover:bg-amber-50 text-[11.5px] sm:text-sm font-black shadow-md transition whitespace-nowrap"
              >
                🎴 내 사주 카드 만들기
              </button>
            </div>
          </section>

          {/* ② 매일 데일리 허브 (오늘 일진 · 12개월 운세 흐름 · 달토 1:1 상담실) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void runAnalysis("today")}
              className="text-left glass-card rounded-2xl p-4 border border-amber-200/80 hover:border-amber-300 hover:shadow-md transition flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-base">☀️</span>
                  <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-black">
                    오늘 일진 무료 · 카드 🥕 1
                  </span>
                </div>
                <p className="text-sm font-black text-slate-900">
                  오늘 일진 · 행운카드
                </p>
                <p className="text-[11px] text-slate-500 leading-snug break-keep">
                  오늘 기운·시간대별 흐름과 신분 토끼 카드
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-amber-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() =>
                void runAnalysis("newyear2027", undefined, { initialTab: "flow" })
              }
              className="text-left glass-card rounded-2xl p-4 border border-indigo-200/80 hover:border-indigo-300 hover:shadow-md transition flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-base">📈</span>
                  <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[10px] font-black">
                    흐름 무료 · 상세 부분유료
                  </span>
                </div>
                <p className="text-sm font-black text-slate-900">
                  2027 12개월 운세 흐름
                </p>
                <p className="text-[11px] text-slate-500 leading-snug break-keep">
                  월별 상승·주의 그래프 무료 확인 + 상세 풀이
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => handleOpenChat()}
              className="text-left glass-card rounded-2xl p-4 border border-rose-200/80 hover:border-rose-300 hover:shadow-md transition flex items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-base">💬</span>
                  <span className="rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-black">
                    무료 수다권 {wallet.freeChatTickets}/1
                  </span>
                  {countdownLabel && (
                    <span className="text-[10px] font-bold text-rose-600">
                      {countdownLabel}
                    </span>
                  )}
                </div>
                <p className="text-sm font-black text-slate-900">
                  달토 1:1 상담실
                </p>
                <p className="text-[11px] text-slate-500 leading-snug break-keep">
                  매일 밤 11시 무료 수다권 1장(수다 3회) 충전
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-rose-600 shrink-0" />
            </button>
          </section>

              {/* 정밀 사주 탭 연결 미니 브리지 배너 */}
              <button
                type="button"
                onClick={() => selectHomeTab("reports")}
                className="w-full text-left glass-card rounded-2xl p-4 border border-violet-200/80 bg-gradient-to-r from-violet-50/90 via-white to-rose-50/80 hover:border-violet-300 hover:shadow-md transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <span className="inline-block rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-black">
                    🔮 정밀 사주 리포트
                  </span>
                  <p className="text-xs sm:text-sm font-black text-[#2b2242] break-keep text-balance">
                    {preventKoreanWidow("평생 사주 · 연애 · 재물 · 궁합까지 더 깊이 볼까요?")}
                  </p>
                  <p className="text-[11px] text-slate-500 break-keep">
                    모든 리포트 앞부분 30%는 무료로 먼저 확인할 수 있어요
                  </p>
                </div>
                <span className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#2a1d4f] text-white px-3.5 py-2 text-xs font-extrabold shrink-0">
                  정밀 사주 보러가기
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            </>
          )}

          {homeTab === "reports" && (
            <>
              {/* ③ 달토 정밀 사주 리포트 카탈로그 (에디토리얼 가로형 카드 + 카테고리 필터) */}
          <section className="space-y-3.5">
            {inviterBanner && (
              <div className="rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 text-white px-4 py-3 flex items-center gap-2 text-xs font-bold shadow-sm">
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>
                  {inviterBanner.name}님이 궁합을 요청했어요! 아래 &lsquo;너와
                  나의 오행 궁합&rsquo;을 눌러 바로 확인해 보세요.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-left">
                <h2 className="font-serif text-lg sm:text-xl font-black text-[#2b2242]">
                  달토 정밀 사주 리포트
                </h2>
                <p className="text-xs text-slate-500">
                  모든 리포트 앞부분 30% 무료 확인 · 990원 사주 해제 시 전용 사주 카드(9:16·4:5)도 함께 열려요
                </p>
              </div>
              <div className="flex items-center gap-1 bg-white/90 border border-violet-100 p-1 rounded-xl">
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition whitespace-nowrap ${
                      catalogFilter === f.id
                        ? "bg-[#2a1d4f] text-white shadow-xs"
                        : "text-slate-600 hover:bg-violet-50"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
              {SAJU_CATALOG_ITEMS.filter(
                (item) =>
                  catalogFilter === "all" || item.category === catalogFilter
              ).map((item) => (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => void runAnalysis(item.id)}
                  className="text-left rounded-[26px] bg-white/95 border border-violet-100 hover:border-violet-300 p-2.5 sm:p-3.5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-2.5"
                >
                  <div className="relative aspect-[3/4] w-full rounded-[20px] overflow-hidden bg-violet-50 border border-violet-100/80">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover object-top"
                    />
                    {item.badge && (
                      <span
                        className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black text-white shadow-sm ${
                          item.badge === "BEST"
                            ? "bg-rose-500"
                            : item.badge === "NEW"
                            ? "bg-violet-600"
                            : "bg-pink-500"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <div className="px-0.5 space-y-1 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="text-[14px] sm:text-base font-black text-slate-900 leading-snug break-keep text-balance">
                        {preventKoreanWidow(item.title)}
                      </h3>
                      <p className="text-[11.5px] sm:text-xs text-slate-600 leading-snug break-keep">
                        {preventKoreanWidow(item.subtitle)}
                      </p>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
            </>
          )}

          {homeTab === "today" && (
            <>
              {/* ④ 달토사주 처음 이용자 30초 가이드 */}
          <section className="glass-card rounded-3xl p-4 sm:p-5 border border-white/95 space-y-3.5 text-left">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10.5px] font-black">
                ✨ 처음 오셨나요? · 30초 이용 가이드
              </span>
              <h2 className="font-serif text-base sm:text-lg font-black text-[#2b2242] break-keep text-balance">
                {preventKoreanWidow("생년월일만 넣으면, 내 사주가 한눈에 보여요")}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                어려운 한자 몰라도 괜찮아요. 달토가 쉬운 자연 비유와 예쁜 카드로 풀어드릴게요.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  step: "STEP 1",
                  icon: "🗓️",
                  iconBg: "bg-violet-100",
                  cardBorder: "border-violet-100/90",
                  tag: "10초 입력",
                  tagClass: "bg-violet-100 text-violet-800",
                  title: "생년월일만 가볍게 입력",
                  desc: "이름과 생일만 넣으면 달토가 복잡한 사주 팔자를 자동으로 계산해요. 태어난 시간은 몰라도 괜찮아요.",
                  preview: "예) 1995.08.20 · 양력 · 시간 모름 OK",
                  previewClass: "bg-violet-50/80 text-violet-900 border border-violet-100",
                },
                {
                  step: "STEP 2",
                  icon: "🌿",
                  iconBg: "bg-emerald-100",
                  cardBorder: "border-emerald-100/90",
                  tag: "30% 무료 확인",
                  tagClass: "bg-emerald-100 text-emerald-800",
                  title: "나를 닮은 자연 & 행운 포인트",
                  desc: "어려운 용어 대신 ‘큰 소나무’, ‘따뜻한 태양’ 같은 자연 캐릭터와 내게 행운을 주는 색·숫자를 쉽게 알려드려요.",
                  preview: "🌲 큰 소나무 · 🍀 행운색 그린 · 숫자 3, 8",
                  previewClass: "bg-emerald-50/80 text-emerald-900 border border-emerald-100",
                },
                {
                  step: "STEP 3",
                  icon: "🎴",
                  iconBg: "bg-amber-100",
                  cardBorder: "border-amber-100/90",
                  tag: "저장 · 공유 · 상담",
                  tagClass: "bg-amber-100 text-amber-800",
                  title: "내 사주 카드 저장 & 1:1 질문",
                  desc: "오늘의 행운카드와 사주 카드를 폰에 저장해 배경화면·카톡·SNS로 공유하고, 궁금한 점은 달토에게 바로 물어보세요.",
                  preview: "📱 저장·SNS 공유 · 💌 친구 궁합 · 💬 무료 상담",
                  previewClass: "bg-amber-50/80 text-amber-900 border border-amber-100",
                },
              ].map((g) => (
                <div
                  key={g.step}
                  className={`flex flex-col justify-between gap-2.5 rounded-2xl bg-white/95 border ${g.cardBorder} p-3.5 sm:p-4 shadow-2xs`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-8 h-8 rounded-xl ${g.iconBg} flex items-center justify-center text-base shrink-0`}
                        >
                          {g.icon}
                        </span>
                        <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-black">
                          {g.step}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${g.tagClass}`}
                      >
                        {g.tag}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 break-keep text-balance">
                      {preventKoreanWidow(g.title)}
                    </h3>
                    <p className="text-[11.5px] text-slate-600 leading-relaxed break-keep">
                      {g.desc}
                    </p>
                  </div>
                  <div
                    className={`rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold ${g.previewClass}`}
                  >
                    {g.preview}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-violet-50/80 border border-violet-100/90 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-700 break-keep">
                💡 모든 리포트 앞부분 30% 무료 · 오늘 운세는 바로 볼 수 있어요
              </p>
              <button
                type="button"
                onClick={() => void runAnalysis("lifetime")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5c489b] to-[#8b5cf6] hover:brightness-105 text-white px-4 py-2 text-xs font-extrabold shadow-xs transition shrink-0"
              >
                무료로 내 사주 시작하기
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* ⑤ 달토사주 이용자 후기 롤링 배너 */}
          <section className="space-y-2.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  💬 달토사주 이용자 후기
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 text-amber-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                  ⭐ 만족도 4.9/5.0
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                누적 사주 카드 생성 148,200+
              </span>
            </div>

            <div className="relative overflow-hidden py-1">
              <div className="animate-marquee flex gap-3">
                {[...BENCHMARK_REVIEWS, ...BENCHMARK_REVIEWS].map((rev, idx) => (
                  <div
                    key={`${rev.user}-${idx}`}
                    className="w-[270px] sm:w-[300px] shrink-0 glass-card rounded-3xl p-3.5 text-left space-y-1.5 border border-white/90"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-amber-400 text-xs tracking-tight leading-none">
                        ★★★★★
                      </span>
                      <span className="rounded-full bg-orange-100 text-orange-800 px-2 py-0.5 text-[10px] font-bold">
                        {rev.tag}
                      </span>
                    </div>
                    <p className="text-[10.5px] font-extrabold text-slate-900">
                      {rev.user}
                    </p>
                    <p className="text-[11.5px] text-slate-700 leading-relaxed break-keep">
                      “{rev.text}”
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
            </>
          )}

          {homeTab === "faq" && (
            <>
              {/* ⑥ 자주 묻는 질문 (FAQ 아코디언) */}
          <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 border border-white/95 text-left">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold tracking-widest text-violet-600 uppercase">
                  FAQ
                </span>
                <h2 className="font-serif text-sm sm:text-base font-black text-[#2b2242]">
                  자주 묻는 질문
                </h2>
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                달토 이용 안내 🐇
              </span>
            </div>

            <div className="space-y-2">
              {HOME_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl bg-white/85 border border-violet-100/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-extrabold text-slate-900 hover:bg-violet-50/40 transition"
                    >
                      <span className="flex items-center gap-2.5 min-w-0 break-keep">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{item.q}</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-violet-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 pt-2.5 text-xs text-slate-600 leading-relaxed border-t border-violet-100/60 break-keep">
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
                  <p className="text-xs sm:text-sm font-black text-[#2b2242]">
                    찾으시는 답변이 없나요?
                  </p>
                  <p className="text-[11px] text-slate-600 break-keep">
                    결제·이용 오류나 궁금한 점은 달토 고객센터로 편하게 문의해 주세요.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSupportOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5c489b] to-[#8b5cf6] hover:brightness-105 text-white px-4 py-2 text-xs font-extrabold shadow-xs transition shrink-0"
                >
                  1:1 문의하기
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* 결제 심사용 사업자 정보 & 약관 푸터 */}
          <footer className="pt-5 pb-4 border-t border-violet-200/60 text-center text-[11px] text-slate-500 space-y-2.5">
            <div className="flex items-center justify-center gap-3 text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => setPolicyModal("terms")}
                className="hover:text-violet-700 underline underline-offset-2"
              >
                이용약관
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setPolicyModal("privacy")}
                className="hover:text-violet-700 underline underline-offset-2 font-extrabold"
              >
                개인정보처리방침
              </button>
            </div>
            <div className="text-[10.5px] text-slate-400 leading-relaxed space-y-0.5 max-w-xl mx-auto">
              <p>
                상호명: 주식회사 새벽시간 | 대표자: 김갑수 | 사업자등록번호: 826-81-02447
              </p>
              <p>
                통신판매업신고번호: 제2026-경기남양주-0000호
              </p>
              <p>
                사업장 소재지: 경기도 남양주시 진접읍 해밀예당1로 50-47, 506호 에이59(리첸타워)
              </p>
              <p>
                고객센터: 070-4519-8604 | 이메일: dawn-corp@naver.com
              </p>
            </div>
            <p className="font-serif tracking-widest text-violet-700 font-bold">
              🐇 daltosaju.com · © 주식회사 새벽시간 All rights reserved.
            </p>
          </footer>

          {/* 모바일 전용 풀폭 라벨 하단 네비게이션 */}
          <nav
            aria-label="모바일 하단 메뉴"
            className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xl border-t border-violet-100/90 shadow-[0_-6px_24px_rgba(42,29,79,0.08)] grid grid-cols-5 py-2 sm:hidden"
          >
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="flex flex-col items-center justify-center gap-0.5 text-[#2a1d4f]"
            >
              <Home className="w-4 h-4" />
              <span className="text-[10px] font-extrabold">홈</span>
            </button>
            <button
              type="button"
              onClick={() => void runAnalysis("today")}
              className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-amber-600"
            >
              <Clover className="w-4 h-4" />
              <span className="text-[10px] font-bold">오늘일진</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenChat()}
              className="relative flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-rose-600"
            >
              <MessageCircle className="w-4 h-4" />
              {wallet.freeChatTickets > 0 && (
                <span className="absolute top-0 right-3.5 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center">
                  {wallet.freeChatTickets}
                </span>
              )}
              <span className="text-[10px] font-bold">달토 톡</span>
            </button>
            <button
              type="button"
              onClick={() => setArchiveOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-violet-700"
            >
              <FolderOpen className="w-4 h-4" />
              <span className="text-[10px] font-bold">보관함</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingAction(null);
                if (!accountSession?.loggedIn && !activeProfile) {
                  setSocialLoginOpen(true);
                } else {
                  setProfileInitialForm(false);
                  setProfileModalOpen(true);
                }
              }}
              className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-violet-700"
            >
              <UserRound className="w-4 h-4" />
              <span className="text-[10px] font-bold">내 사주</span>
            </button>
          </nav>
        </div>
      )}

      {/* 궁합 상대방 입력 모달 (홈 & 궁합 결과 화면 모두에서 오픈 가능) */}
      {compatSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setCompatSheetOpen(false);
            setCompatError(null);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white border-2 border-pink-200 p-5 shadow-2xl space-y-4 text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 text-pink-800 px-2.5 py-0.5 text-[10.5px] font-black">
                  💕 너와 나의 오행 궁합
                </span>
                <h3 className="font-serif text-base sm:text-lg font-black text-[#2b2242]">
                  궁합을 볼 상대방을 알려주세요
                </h3>
                <p className="text-[11px] text-slate-500 break-keep">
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
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {savedProfiles.filter((p) => p.id !== activeProfile?.id).length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-extrabold text-pink-700 block">
                  ⚡ 저장된 프로필에서 바로 선택
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {savedProfiles
                    .filter((p) => p.id !== activeProfile?.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPartnerName(p.name);
                          setPartnerBirthDate(p.birthDate);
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
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  상대방 이름
                </label>
                <input
                  type="text"
                  placeholder="예: 김민수"
                  value={partnerName}
                  onChange={(e) => {
                    setPartnerName(e.target.value);
                    setCompatError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-pink-200 focus:bg-white focus:border-pink-400 outline-none text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  상대방 생년월일 (양력 8자리)
                </label>
                <input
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-pink-200 focus:bg-white focus:border-pink-400 outline-none text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold text-slate-700 block">
                  상대방 출생시간 (알고 있다면 선택 · 선택사항)
                </label>
                <select
                  value={partnerBirthHour}
                  onChange={(e) => {
                    setPartnerBirthHour(e.target.value);
                    setCompatError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-pink-200 focus:bg-white focus:border-pink-400 outline-none text-xs font-semibold"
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
                                  ? "bg-gradient-to-r from-rose-500 to-pink-500 text-white border-transparent shadow-xs"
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
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
            >
              {partnerName.trim()
                ? `💕 ${partnerName.trim()}님과의 궁합 알아보기 →`
                : "💕 궁합 알아보기 →"}
            </button>
          </motion.div>
        </div>
      )}

      <ProfileManagerModal
        open={profileModalOpen}
        session={accountSession}
        profiles={savedProfiles}
        activeProfileId={activeProfile?.id ?? null}
        initialOpenForm={profileInitialForm}
        pendingActionLabel={
          pendingAction?.type === "menu"
            ? `${
                SAJU_CATALOG_ITEMS.find((c) => c.id === pendingAction.menu)
                  ?.title ?? "오늘의 운세"
              } 보기`
            : pendingAction?.type === "chat"
            ? "달토 1:1 상담실 입장하기"
            : undefined
        }
        onClose={() => {
          setProfileModalOpen(false);
          setProfileInitialForm(false);
          setPendingAction(null);
        }}
        onLogin={async (provider) => {
          if (provider === "naver") {
            window.location.href = "/api/auth/naver";
            return;
          }
          if (provider === "kakao" || provider === "google") {
            await signInWithSupabaseOAuth(provider);
          }
        }}
        onLogout={handleLogout}
        onSelectProfile={(prof) => {
          const hasPending = Boolean(pendingAction);
          activateSavedProfile(prof);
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
              getProfilesStorageKey(accountSession?.accountKey),
              JSON.stringify(nextList)
            );
          } catch {}
          if (accountSession?.accountKey) {
            void fetch("/api/profiles", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                accountKey: accountSession.accountKey,
                profiles: nextList,
              }),
            }).catch(() => {});
          }

          activateSavedProfile(savedItem);
          setProfileModalOpen(false);
          setProfileInitialForm(false);
          runPendingWithProfile(savedItem);
        }}
        onDeleteProfile={(id) => {
          const nextList = savedProfiles.filter((p) => p.id !== id);
          setSavedProfiles(nextList);
          try {
            localStorage.setItem(
              getProfilesStorageKey(accountSession?.accountKey),
              JSON.stringify(nextList)
            );
          } catch {}
          if (accountSession?.accountKey) {
            void fetch("/api/profiles", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                accountKey: accountSession.accountKey,
                profiles: nextList,
              }),
            }).catch(() => {});
          }
          if (activeProfileId === id) {
            const fallbackId = nextList[0]?.id ?? null;
            setActiveProfileId(fallbackId);
            try {
              if (fallbackId) {
                localStorage.setItem(
                  getActiveProfileStorageKey(accountSession?.accountKey),
                  fallbackId
                );
              } else {
                localStorage.removeItem(
                  getActiveProfileStorageKey(accountSession?.accountKey)
                );
              }
            } catch {}
          }
        }}
        onOpenArchive={() => setArchiveOpen(true)}
      />

      {socialLoginOpen && (
        <SocialLoginModal
          open={socialLoginOpen}
          onClose={() => setSocialLoginOpen(false)}
          onSelectProvider={(provider, label) => {
            const nextSession: AccountSession = {
              loggedIn: true,
              provider,
              label,
              accountKey: `${provider}_user`,
            };
            setAccountSession(nextSession);
            try {
              localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
            } catch {}
            setSocialLoginOpen(false);

            if (savedProfiles.length === 0) {
              setProfileInitialForm(true);
              setProfileModalOpen(true);
            } else {
              const currentProf =
                savedProfiles.find((p) => p.id === activeProfileId) ??
                savedProfiles[0];
              if (currentProf) {
                runPendingWithProfile(currentProf);
              }
            }
          }}
        />
      )}

      {catcherModalOpen && (
        <FortuneCatcherModal
          open={catcherModalOpen}
          profile={activeProfile}
          initialDraw={currentProfileDraw}
          onClose={() => setCatcherModalOpen(false)}
          onDrawComplete={(draw) => {
            setDailyDraw(draw);
            try {
              localStorage.setItem(DAILY_DRAW_STORAGE_KEY, JSON.stringify(draw));
            } catch {}
          }}
          onViewMore={() => {
            setCatcherModalOpen(false);
            if (activeProfile) {
              void runAnalysis("today", activeProfile);
            }
          }}
        />
      )}

      <ArchiveModal
        key={accountSession?.accountKey ?? "guest"}
        open={archiveOpen}
        currentReportId={report?.id}
        unlockedReportIds={wallet.unlockedReportIds}
        onClose={() => setArchiveOpen(false)}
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
          setKeeperPhone(selectedPhone ?? "");
          setPhase("result");
          window.scrollTo({ top: 0, behavior: "smooth" });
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
            birthHour: activeProfile?.birthHour || wallet.profile.birthHour,
          }}
          coins={wallet.coins}
          freeChatTickets={wallet.freeChatTickets}
          followUpCredits={wallet.chatFollowUpCredits ?? 0}
          initialContext={chatContext}
          activeReport={chatContext ? report : null}
          onClose={() => setChatOpen(false)}
          onConsumeForChat={handleConsumeForChat}
          onRefundForChat={handleRefundForChat}
          onOpenChargeModal={() => setChargeOpen(true)}
        />
      )}

      {chargeOpen && (
        <WalletChargeModal
          open={chargeOpen}
          currentCoins={wallet.coins}
          onClose={() => setChargeOpen(false)}
          onChargeComplete={(addedCoins, packId) => {
            updateWallet((prev) => ({
              ...prev,
              coins: prev.coins + addedCoins,
            }));
            const packLabelMap: Record<string, { name: string; price: string }> = {
              pack_1: { name: "맛보기 달토 (1당근)", price: "990원" },
              pack_3: { name: "초보 달토 (3당근)", price: "2,970원" },
              pack_5: { name: "단골 달토 (5당근)", price: "4,950원" },
              pack_10: { name: "애착 달토 (10+2당근)", price: "9,900원" },
            };
            const meta = packLabelMap[packId] ?? {
              name: `당근 ${addedCoins}개 충전`,
              price: `${(addedCoins * 990).toLocaleString()}원`,
            };
            appendPaymentHistory({
              id: `pay-${Date.now()}`,
              kind: "charge",
              title: meta.name,
              amountText: `+🥕 ${addedCoins}개`,
              detail: meta.price,
              createdAt: new Date().toLocaleString("ko-KR"),
            });
            setChargeOpen(false);
          }}
        />
      )}

      {policyModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-violet-950/35 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-violet-100 space-y-3 text-left">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-black text-slate-900">
                {policyModal === "terms" ? "달토사주 이용약관" : "개인정보처리방침"}
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 leading-relaxed space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {policyModal === "terms" ? (
                <>
                  <p>
                    <strong>제1조 (목적 및 운영자)</strong><br />
                    본 약관은 주식회사 새벽시간(이하 &ldquo;회사&rdquo;)이 운영하는 달토사주(DaltoSaju) 웹사이트 및 관련 제반 서비스의 이용 조건과 절차, 회사와 이용자의 권리·의무를 규정함을 목적으로 합니다.
                  </p>
                  <p>
                    <strong>제2조 (서비스의 내용)</strong><br />
                    회사는 이용자가 입력한 생년월일시 및 성별 정보를 바탕으로 만세력 명리 분석 리포트, 오행 물상 카드, AI 사주 상담 등의 디지털 콘텐츠를 제공합니다. 본 서비스의 분석 결과는 참고용 콘텐츠이며, 법률·의료·투자 등 전문적 자문을 대체하지 않습니다.
                  </p>
                  <p>
                    <strong>제3조 (서비스 제공 방법 및 이용 기간)</strong><br />
                    1. 본 서비스는 실물 배송이 없는 무형 디지털 콘텐츠로, 결제 완료 후 즉시 서비스 내 유료 재화(당근)가 지급되며 이용자가 콘텐츠를 생성·열람하는 방식으로 제공됩니다.<br />
                    2. 결제 이후 서비스 제공 주기(최종 제공 완료 및 열람 가능 기간)는 <strong>결제일로부터 1년(365일) 이내</strong>로 제한됩니다.<br />
                    3. 구매한 유료 재화(당근)의 사용 기한 및 생성된 디지털 콘텐츠의 열람 기간은 결제일(또는 생성일)로부터 <strong>최대 1년</strong>까지이며, 기간 경과 후에는 이용 및 열람이 제한될 수 있습니다.
                  </p>
                  <p>
                    <strong>제4조 (유료 재화 및 청약철회·환불)</strong><br />
                    1. 유료 재화(당근)는 결제일로부터 7일 이내에 전혀 사용하지 않은 잔여 수량에 한하여 전액 환불(청약철회)이 가능합니다.<br />
                    2. 전자상거래 등에서의 소비자보호에 관한 법률에 따라, 당근을 사용하여 즉시 열람·생성된 디지털 콘텐츠는 콘텐츠 제공이 개시된 이후 청약철회가 제한됩니다.<br />
                    3. 시스템 오류 또는 중복 결제 등 회사의 귀책사유로 정상적인 서비스 이용이 불가능한 경우, 확인 후 지체 없이 환불 또는 재화 복구 조치를 진행합니다.<br />
                    4. 청약철회 및 환불 신청은 고객센터(이메일 또는 전화)를 통해 접수할 수 있으며, 접수일로부터 영업일 기준 3일 이내에 결제 수단과 동일한 방법으로 환불을 진행합니다.
                  </p>
                  <p>
                    <strong>제5조 (사업자 정보 및 고객센터)</strong><br />
                    상호명: 주식회사 새벽시간 | 고객센터: dawn-corp@naver.com / 070-4519-8604 (시행일: 2026.12.02)
                  </p>
                </>
              ) : (
                <>
                  <p>
                    <strong>1. 수집하는 개인정보 항목</strong><br />
                    • 필수: 이름(또는 닉네임), 성별, 생년월일(양력/음력), 태어난 시간, 지갑 식별 키 및 서비스 이용·결제 기록<br />
                    • 선택: 리포트 보관용 연락처, 궁합 상대방 생년월일·성별, 1:1 고객 문의 내용
                  </p>
                  <p>
                    <strong>2. 개인정보의 이용 목적</strong><br />
                    ① 정밀 만세력 사주 계산 및 AI 상담 답변 생성, ② 유료 재화(당근)·수다권 잔액 동기화 및 보관함 리포트 복원, ③ 결제 확인·환불 처리 및 고객 문의 응대 목적으로만 사용됩니다.
                  </p>
                  <p>
                    <strong>3. 보유 및 파기 절차</strong><br />
                    이용자의 삭제·탈퇴 요청 또는 이용 목적 달성 시 지체 없이 파기합니다. 단, 전자상거래 등에서의 소비자보호에 관한 법률 등 관계 법령에 따라 보존할 필요가 있는 결제·계약 기록은 법정 보존 기간 동안 보관 후 파기합니다.
                  </p>
                  <p>
                    <strong>4. 개인정보 보호책임자 및 문의처</strong><br />
                    개인정보 보호책임자: 김갑수 | 운영사: 주식회사 새벽시간 | 이메일: dawn-corp@naver.com | 전화: 070-4519-8604 (시행일: 2026.11.27)
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPolicyModal(null)}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#5c489b] to-[#d96b8a] text-white text-xs font-extrabold"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {supportOpen && (
        <SupportCenterModal
          open={supportOpen}
          walletCoins={wallet.coins}
          unlockedReportIds={wallet.unlockedReportIds}
          onClose={() => setSupportOpen(false)}
          onReviewReward={() => {
            setWallet((prev) => ({
              ...prev,
              coins: prev.coins + 1,
            }));
            appendPaymentHistory({
              id: `rev-${Date.now()}`,
              kind: "charge",
              title: "리뷰 작성 리워드",
              amountText: "+🥕 1개",
              detail: "리뷰 작성으로 당근 1개 지급",
              createdAt: new Date().toLocaleString("ko-KR"),
            });
          }}
        />
      )}

      <MyPageDrawer
        open={menuOpen}
        session={accountSession}
        activeProfile={activeProfile}
        wallet={wallet}
        onClose={() => setMenuOpen(false)}
        onOpenLogin={() => {
          setPendingAction(null);
          setSocialLoginOpen(true);
        }}
        onOpenProfileManager={() => {
          setPendingAction(null);
          if (!accountSession?.loggedIn && !activeProfile) {
            setSocialLoginOpen(true);
          } else {
            setProfileInitialForm(false);
            setProfileModalOpen(true);
          }
        }}
        onOpenChargeModal={() => setChargeOpen(true)}
        onOpenSupport={() => setSupportOpen(true)}
        onOpenArchive={() => setArchiveOpen(true)}
        onExchangeCarrotForChats={handleExchangeCarrotForChats}
        onGiftCarrots={handleGiftCarrots}
        onRedeemCoupon={handleRedeemCoupon}
        onLogout={handleLogout}
        onWithdraw={handleWithdraw}
        onOpenPolicy={(type) => setPolicyModal(type)}
      />
    </>
  );
}
