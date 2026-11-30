# 🐇 [달토사주 (DaltoSaju)] 고도화 MVP 개발 명세서 (PRD v2.0)

> **기준일:** 2026-11-30 · **기준 커밋:** `1a147d1` · **저장소:** `sajufact` · **배포 URL:** `https://daltosaju.vercel.app`
> 본 문서는 초기 v1.0 「사주팩트(SajuFact)」 PRD 이후 실제 구현·고도화된 **달토사주(DaltoSaju)** 프로덕트의 최신 명세를 반영한 v2.0 개발 명세서입니다.

---

## 1. v1.0 → v2.0 주요 변경 요약

| 구분 | v1.0 초기 명세 (SajuFact) | v2.0 현재 구현 (DaltoSaju) |
| --- | --- | --- |
| **서비스명 / 브랜드** | 사주팩트 (`sajufact.kr`), 위로 대신 팩폭 | **달토사주 (DaltoSaju)**, 자연 물상 비유 + 현실 처방전 |
| **디자인 컨셉** | 오라(Aura) 글래스모피즘 | **파스텔 문라이트 아틀리에 (Pastel Moonlight Atelier)** ([DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)) |
| **메뉴 / IA 구조** | 5종 단일 메뉴 나열 | **홈 3탭(`오늘 운세` · `정밀 사주` · `FAQ`) + 매일 데일리 허브 + 정밀 사주 8종 카탈로그** (총 12개 `MenuCategory`) |
| **수익화 / 결제** | 단건 990원 / 올인원 2,900원 | **당근 지갑 경제(1당근 = 990원, 4종 충전 패키지)** + **30% 부분 무료 미리보기 & 블러 페이월** + **23:00 KST 무료 수다권** |
| **공유 카드 엔진** | `html-to-image` + 5오행 일러스트 | **Canvas 2D HD 렌더러(`renderDaltoCardPng`)** + 10천간 3D 달토끼 풍경 + 20단계 조선 계급 행운카드 + iPhone Safari 저장 모달 |
| **신규 핵심 기능** | 단발성 결과 조회 | **4인 페르소나·6대 주제·리포트 연동 1:1 AI 상담실**, **다중 프로필 관리**, **마이페이지 드로어**, **고객센터 모달**, **보관함** |

---

## 2. 서비스 비전, 브랜드 & 디자인 시스템

### 2.1 핵심 컨셉
- **자연 물상 스토리텔링:** 딱딱한 전문 한자·명리 용어를 앞세우기보다 **타고난 자연 물상 비유(큰 소나무, 태양, 보석 등) + 현실 처방전**으로 다정하고 직관적인 풀이를 제공합니다.
- **마스코트 모티프:** 달토끼(`🐇`), 달(`🌕`), 당근(`🥕`), 은하수(`✨`)를 중심으로 친근한 리텐션 경험을 설계합니다.
- **타겟층:** 2030 여성 및 직장인, 매일 가볍게 운세를 확인하고 인스타그램 스토리/피드(`9:16`·`4:5`)로 카드를 공유하는 유저층.

### 2.2 디자인 시스템 요약
상세 규칙은 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)를 따릅니다.
- **기본 캔버스:** 웜 크림-라벤더 그라데이션 (`from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3]`)
- **서피스:** `.glass-card` (`rgba(255, 252, 249, 0.78)`, `backdrop-filter: blur(22px)`) 및 집중 영역용 문라이트 딥 인디고 `.moonlight-atelier-bg` (`#1b1334 → #2a1d4f → #3a245f`)
- **브랜드 CTA 그라데이션:** `from-[#5c489b] via-[#8b5cf6] to-[#d96b8a]`
- **당근 · 달빛 골드 포인트:** `#f97316`, `#f59e0b`, `#fbcf84`
- **타이포그래피:** 제목 `Noto Serif KR` (`font-serif font-black`), 본문 `Noto Sans KR` (`word-break: keep-all`)
- **레이어 Z-Index 규칙:** 상단 고정 GNB(`z-40`) < 1차 드로어/모달(`z-50`: `SajuChatDrawer`, `ArchiveModal`, `SupportCenterModal`, `MyPageDrawer`) < 2차 중첩 모달(`z-[60]`: `WalletChargeModal`, 확인 팝업 — 하단 드로어를 닫지 않고 작업 컨텍스트 보존)

---

## 3. 홈 IA 및 전체 메뉴 구성

### 3.1 홈 3탭 구조 (`homeTab`)
1. **`오늘 운세` (`today`)**
   - **2-up 새 카드 프리뷰 히어로:** 오늘의 행운카드 + 내 사주 카드 2종 프리뷰 제공 (기존 카드 재뽑기/가챠 UI 제거로 히어로 단순화)
   - **온보딩 가이드:** 처음 방문 사용자를 위한 이용 흐름 안내
   - **매일 데일리 허브:**
     - **오늘 일진:** 오늘 운세 총평·오행 흐름 무료 확인 + 오늘의 행운카드
     - **오늘의 직감 타로 (`TarotModal`):** 3장 카드 스캔 기반 오늘의 메시지 (부분 무료 + 페이월)
     - **2027 12개월 운세 흐름 허브:** 월별 상승·주의 그래프 무료 확인 + 상세 풀이 연결
     - **달토 1:1 상담실:** 4인 페르소나 선택 및 즉시 상담 진입
2. **`정밀 사주` (`reports`)**
   - `basic` (기본/신년), `love` (연애/궁합), `timing` (대운/택일/합격) 3개 카테고리로 구성된 8종 카탈로그
3. **`FAQ` (`faq`)**
   - 서비스 소개, 990원 가격 정책, 만세력·빅데이터 분석 근거, 시간 모름(삼주 분석) 지원, 무료 범위, 수다권·당근 차감 및 환불(고객센터 연결) 안내

### 3.2 정밀 사주 8종 카탈로그 (`SAJU_CATALOG_ITEMS`)

| ID (`MenuCategory`) | 메뉴명 | 카테고리 | 당근 비용 | 배지 | 핵심 제공 가치 |
| --- | --- | --- | --- | --- | --- |
| `lifetime` | **990원 사주** | `basic` | 1개 (990원) | `BEST` | 타고난 자연 물상·기질·재물·개운 사물 총정리 |
| `newyear2027` | **2027 정미년 신년운세** | `basic` | 1개 (990원) | `NEW` | 월별 상승·주의 흐름과 올해 황금 타이밍 |
| `love` | **연애·도화살 운세** | `love` | 1개 (990원) | - | 끌리는 인연 유형, 썸·결혼·재회 흐름 |
| `compatibility` | **너와 나의 오행 궁합** | `love` | 1개 (990원) | `인기` | 상대방·관계별 궁합 점수, 오늘·내일 케미 & 추천 행동 |
| `daeun` | **인생 10년 대운** | `timing` | 2개 (1,980원) | - | 10년 주기 인생 전성기와 전환점 스캔 |
| `yeonun` | **2026~2028 3년 흐름** | `timing` | 1개 (990원) | - | 3개년 커리어·재물 상승곡선 비교 |
| `taekil` | **계약·이직·고백 길일** | `timing` | 1개 (990원) | - | 내 일주와 합이 맞는 대박 날짜 3선 |
| `exam` | **시험·합격운** | `timing` | 1개 (990원) | `NEW` | 수능·자격증·공무원·이직 면접 합격 타이밍 스캔 |

- **추가 `MenuCategory` (총 12종):** `today` (오늘 일진), `tarot` (오늘의 직감 타로), `wealth` (재물운 내부 분석), `health` (건강·번아웃 내부 분석).

### 3.3 프로필·계정·보관함·고객센터·마이페이지
- **다중 프로필 관리 (`ProfileManagerModal`):** `본인`, `배우자`, `연인`, `부모`, `자녀`, `친구`, `직장동료`, `직접 입력` 관계별 프로필 저장 및 원터치 전환. 양력/음력 및 `시간 모름(삼주 분석)` / `WheelTimePicker` 시진 입력 지원.
- **소셜 로그인 (`SocialLoginModal`):** 네이버·카카오·구글·간편 프로필 로그인 세션 관리.
- **내 보관함 (`ArchiveModal`):** 1회 열람한 정밀 사주 리포트를 무료로 평생 보관 및 재열람.
- **고객센터 (`SupportCenterModal`):** 상단 우측 도움말 버튼에서 진입, 이용 FAQ 및 환불·오류 문의 안내.
- **마이페이지 드로어 (`MyPageDrawer`):** 프로필 전환, 당근 지갑 잔액/무료 수다권 확인, 결제·이용 내역(`charge`, `exchange`, `gift`, `coupon`), 당근 선물하기, 쿠폰 등록, 당근→수다권 교환, 약관/개인정보처리방침, 로그아웃/탈퇴.

---

## 4. 수익화 구조, 페이월 & 당근(Carrot) 지갑 정책

### 4.1 당근 충전 패키지 (`WalletChargeModal`)
결제는 **PortOne V2 (`EASY_PAY`)**를 통해 카카오페이·토스페이·네이버페이 간편결제로 연동됩니다.

| 패키지 ID | 패키지명 | 기본 당근 | 보너스 | 총 지급 | 가격 | 배지 / 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| `pack_1` | 맛보기 달토 | 1개 | 0 | **1당근** | **990원** | 정밀 사주 1편 또는 수다 9회 |
| `pack_3` | 초보 달토 | 3개 | 0 | **3당근** | **2,970원** | `BEST!` 인기 패키지 |
| `pack_5` | 단골 달토 | 5개 | 0 | **5당근** | **4,950원** | 정밀 사주·수다 교환용 |
| `pack_10` | 애착 달토 | 10개 | **+2개** | **12당근** | **9,900원** | `최고혜택` (보너스는 `pack_10`에만 한정 지급) |

### 4.2 30% 부분 무료 미리보기 & 블러 페이월 (`PAYWALL_SCHEMA_VERSION = 2`)
- **일관된 페이월 적용:** 정밀 사주 리포트, 내 사주 카드, 오늘의 행운카드, 궁합 리포트, 타로 스캔, 심층 서브탭, 보관함 전반에 **앞부분 30% 무료 미리보기 + 블러 잠금**을 적용합니다.
- **해금 방식:**
  - 지갑 내 **당근 해금(1~2당근)**을 기본으로 하며,
  - `PaymentModal` 기반 단건(`single`, 990원) / 올인원(`allinone`, 2,900원) 및 차액 업그레이드(`1,910원`)도 병행 지원합니다.

### 4.3 1:1 상담실 수다권 경제
- **매일 23:00 KST 무료 리셋 (`getKst23ResetCycleKey`):** 매일 밤 11시마다 무료 수다권 **1장(= 수다 3회)** 자동 충전.
- **당근 → 수다권 교환:** 무료 수다권 소진 시 당근 **1개(990원) = 수다 9회**로 즉시 교환 가능.
- **자동 반환(롤백) 안전장치:** 네트워크 오류나 AI 응답 실패 시 차감된 수다권·당근은 `ChatConsumptionReceipt`를 통해 즉시 자동 반환됩니다.
- **컨텍스트 보존:** 채팅 중 당근 부족 시 `z-[60]` `WalletChargeModal`이 드로어 위에 중첩되어 충전 후에도 기존 대화 내역이 유지됩니다.

---

## 5. 핵심 기능 상세 명세

### 5.1 정밀 사주 리포트 (`ResultView`)
- **5개 메인 탭 (`MainTab`):** `deep`(심층 풀이), `today`(오늘 일진), `core`(원국·오행 요약), `card`(카드 스튜디오), `flow`(2027 월별 흐름)
- **11개 심층 서브탭 (`DeepSubTab`):** `risk`(2027 주의/횡재), `temperament`(타고난 기질/소비/대인), `health`(건강/번아웃), `flow`(월별 흐름), `talisman`(결핍 오행 행운 부적), `compat`(궁합), `daeun`(10년 대운), `yeonun`(3년 연운), `taekil`(택일 길일), `exam`(시험·합격운), `love`(연애·도화살)
- **결핍 오행 행운 부적 (`LuckyTalisman`):** 부족한 오행을 보완하는 행운 컬러, 아이템, 방위, 숫자, 부적 타이틀 및 만트라 제공.

### 5.2 궁합 UX 고도화 (`CompatibilityReport`)
- **상세 궁합 스캔:** 상대방 생년월일·관계(`relationLabel`) 기반 궁합 점수·등급, 본인×상대 오행 조합, 에너지 역학(`dynamicRole`), 갈등 포인트(`conflictPoint`), 솔루션(`solutionTip`) 제공.
- **실행 미션 & 데일리 케미:** 관계 개선 추천 행동 미션(`actionMissions`) 및 **오늘·내일 궁합 케미(`todayCompat`, `tomorrowCompat`)** 제공.
- **바이럴 초대 링크:** 친구/연인에게 공유 링크를 전송해 궁합 점수 확인 및 상대방 유입 유도.

### 5.3 달토 1:1 AI 상담실 (`SajuChatDrawer` + `/api/saju/chat`)
- **4인 상담 페르소나 (`CHAT_PERSONAS`):**
  1. `fact` (**뼈때리는 팩트 달토**): 직설적 팩폭 + 오늘 당장 바꿀 현실 처방
  2. `master` (**35년 경력 달도사**): 정통 명리·일주·십성·대운/세운 해석
  3. `warm` (**달빛 공감 힐러 달토**): 감정 공감과 부드러운 일상 회복 루틴
  4. `strategist` (**연애·재물 전략가 달토**): 타이밍·Do & Don't 실행 코칭
- **6대 상담 주제 & 4문항 사전 인테이크 (`CHAT_TOPIC_CATEGORIES`):**
  - `love`(연애·결혼·재회), `wealth`(재물·투자·횡재), `career`(이직·진로·사업), `relationship`(인간관계·직장·가족), `health`(건강·멘탈·번아웃), `overall`(종합 운세·2027 흐름)
  - 각 주제별 세부 토픽(5종) 및 4단계 객관식 사전 질문으로 상담 정확도 극대화
- **리포트 연동 상담 (`buildReportDbSummary`):** 방금 본 정밀 리포트/궁합 리포트의 핵심 데이터를 AI 컨텍스트에 자동 주입하여 리포트 맥락에 맞춘 1:1 후속 질문 처리.
- **의도 감지 & 추천 질문:** 10종 `ChatIntent` 분류 및 답변 하단 후속 추천 질문 칩(`suggestions`) 제공.

### 5.4 카드 스튜디오 & 이미지 저장 (`ShareCardStudio` + `card-canvas-renderer.ts`)
- **내 사주 카드:** 일간(10천간)별 **3D AI 풀블리드 달토끼 풍경 일러스트**(`public/images/bg/` 10종) + 자연 물상 매칭. 카드 내부 사용자 이름 노출을 제거해 SNS 공유 프라이버시 및 심미성 강화.
- **오늘의 행운카드:** 오늘 일진 점수(0~100점)에 따른 **20단계 조선 계급 달토끼 일러스트**(`public/images/ranks/` 20종: 1위 임금 95~100점 ~ 20위 노비 0~4점) 자동 매칭.
- **HD 이미지 저장 엔진:** 기존 `html-to-image`를 **Canvas 2D HD 렌더러(`renderDaltoCardPng`)**로 교체하여 폰트/레이아웃 깨짐 제거.
  - 버튼 라벨: `9:16 사진 저장` (스토리·릴스) / `4:5 사진 저장` (피드)
  - iOS Safari 환경 대응을 위한 **iPhone Safari 갤러리 저장 프리뷰 모달** 제공
- **소셜 공유 OG:** `1200x630` 전용 오픈그래프 이미지(`/og/dalto-og-v2.jpg`) 적용.

---

## 6. 기술 아키텍처, API & DB 스키마

### 6.1 기술 스택
- **프론트엔드:** Next.js `16.4.6` (App Router), React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3`, Framer Motion `14.14.0`, Lucide React
- **만세력 계산:** `lunar-javascript` `1.7.8` + 자체 명리 엔진 (`src/lib/sajuCalculator.ts`, `src/lib/saju-engine.ts`, `src/lib/nature-story.ts`)
- **백엔드 & DB:** Next.js Route Handlers + Supabase (PostgreSQL + RLS)
- **배포:** Vercel (`daltosaju.vercel.app`)

### 6.2 AI 분석 파이프라인 및 모델 폴백
1. **1단계 (만세력 0원 계산):** 서버/로컬에서 정확한 4기둥(또는 삼주)·오행 비율·십성·대운·세운·오늘 일진 산출. (`today` 메뉴는 Gemini 대기 없이 즉시 응답)
2. **2단계 (AI 스토리텔링 고도화):**
   - `/api/analyze` & `/api/saju/chat`: `gemini-3.5-flash-lite` → `gemini-3.8-flash` → `gemini-3.1-flash-lite` 순차 폴백 (JSON Structured Output, 5초 타임아웃 폴백 및 메모리 캐시 `REPORT_CACHE`)
   - `/api/saju/analyze`: `process.env.GEMINI_MODEL || "gemini-4-hydrogen"` → `gemini-3.8-flash` → `gemini-3.5-flash-lite`

### 6.3 API 엔드포인트
- `POST /api/analyze`: 메인 사주 리포트 생성, 캐시 조회, Supabase `saju_reports` 저장
- `POST /api/saju/analyze`: `free` / `paid` 모드별 구조화 사주 분석
- `POST /api/saju/chat`: 페르소나·주제·리포트 컨텍스트 기반 1:1 AI 상담
- `GET / POST /api/wallet`: `saju_wallets` 조회·동기화 및 23:00 KST 리셋 사이클 처리
- `GET / POST /api/reports`: 리포트 조회 및 보관
- `GET /api/health`: 헬스체크

### 6.4 Supabase 데이터베이스 스키마 (`supabase/schema.sql` 및 마이그레이션)
- `public.saju_reports`: 리포트 ID, 사용자 입력, 최강 오행, `report_json`, 결제 플랜(`single` | `allinone`), 보관 연락처
- `public.saju_payments`: `merchant_uid`, `plan`, 결제 금액(`990`, `1910`, `2900`), 결제 수단(`kakao`, `toss`, `naver`, `card`), 상태
- `public.saju_wallets`: `wallet_id`, 기본 프로필, 당근(`coins`), 무료 수다권(`free_chat_tickets`), 리셋 키(`last_free_reset_key`), 해금 테마(`unlocked_themes`)
- `public.saju_chat_messages`: `wallet_id`, `role`, `content`, 생성 시각
- 전 테이블 Row Level Security(RLS) 활성화

### 6.5 정적 에셋 현황 (`public/`)
- `public/images/bg/` (10종): 10천간 3D 달토끼 풍경 일러스트
- `public/images/ranks/` (20종): 20단계 조선 계급 달토끼 일러스트
- `public/cards/` (20종): SSR/SR/S/A 티어별 달토 카드 에셋
- `public/mascot/` (18종): 달토사주 메뉴 커버 및 마스코트 일러스트
- `public/guardians/` (10종): 오행·수호신 일러스트
- `public/og/` (1종): `dalto-og-v2.jpg` (`1200x630`)

---

## 7. 향후 고도화 백로그 (Post-MVP)

1. **PortOne V2 실운영 결제 및 서버 웹훅 검증:** 테스트 스킵/클라이언트 결제 이후 서버 측 결제 검증 및 `saju_payments` 원장 자동 기록 고도화
2. **소셜 OAuth 실연동 및 서버 원장화:** 현재 클라이언트 세션/로컬 스토리지 기반인 결제 내역·쿠폰·선물 내역의 Supabase 서버 동기화 확대
3. **리텐션 알림 연동:** 23:00 KST 무료 수다권 리셋 알림 및 매일 아침 오늘의 일진·행운카드 리마인더 연동
