# DaltoSaju (달토사주) 공식 톤앤매너 & 디자인 시스템

> **컨셉**: **파스텔 문라이트 아틀리에 (Pastel Moonlight Atelier)** — 신비로운 보랏빛 밤하늘과 따뜻한 달빛 크림·피치·당근 골드가 어우러진 동양 명리 스토리텔링

---

## 1. 컬러 시스템 (Color Tokens — Moonlight Atelier Refined, WCAG 2.1 AA~AAA)

- **배경 아우라 (Base Canvas)**
  - 페이지/모달 바탕 그라데이션: `bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3]` (`.dalto-canvas-bg`)
  - 글래스 서피스(`.glass-card`): `rgba(255, 252, 249, 0.86)` + `backdrop-filter: blur(22px)` + `border-[#e9dff2]` + 딥 바이올렛 소프트 그림자
- **문라이트 딥 인디고 (Moonlight Spotlight, `.moonlight-atelier-bg`)**
  - 핵심 요약·히어로·MENU 카드 등 집중 영역 배경: `#1b1334 → #291c4d → #3a2560` + 상단 달빛 골드(`#f7d78c`)·라벤더 글로우
  - 위 배경 텍스트: 화이트(`text-white`, 15.36:1 AAA), 강조 배지/포인트(`text-amber-200`/`#f7d78c` 11.01:1 AAA, `text-pink-200`)
- **브랜드 시그니처 그라데이션 (Primary CTA)**
  - 메인 액션 버튼 & 활성 탭: `bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872]` (전 구간 흰 글자 5.08~9.03:1 AA~AAA 통과)
- **당근 · 달빛 골드 포인트 (Reward / Carrot Accent)**
  - 당근 텍스트/배지: `#c2410c` (4.77:1 AA on `#fff4e8`), 라이트 골드 잉크 `#925b0c`, 다크 골드 `#f7d78c`, 웜 피치 배경 `bg-[#fff4e8]` / `border-orange-200/80`
- **웜 플럼-모브 잉크 계층 (차가운 청회색 대체)**
  - `globals.css` `@theme inline`에서 `slate` 스케일을 웜 플럼-모브 톤으로 재매핑:
  - 제목 `#261e3c` (`slate-900`, 14.82:1 AAA), 본문 `#4c435e` (`slate-600`, 8.70:1 AAA), 보조/캡션 `#6a5f7d` (`slate-400`, 5.57:1 AA)
- **시맨틱 역할 분리**
  - 긍정/길(吉): `#047857` (`emerald-700`) / `#ecfdf5`
  - 주의/경고/에러: `#be123c` (`rose-700`) / `#fff1f2`
  - 연애/궁합 포인트: `#9f2d5e` → `#b54872` (더스티 플럼 로즈, 에러 크림슨과 시각적 분리)
- **오행(木·火·土·金·水) 통일 배지 (`src/lib/elementVisuals.ts` · `ELEMENT_BADGE_STYLES`)**
  - 목(木): Soft `#14532d` on `#dcfce7` (8.30:1 AAA) / Solid `#ffffff` on `#15803d` (5.02:1 AA)
  - 화(火): Soft `#9f1239` on `#ffe4e6` (6.68:1 AA) / Solid `#ffffff` on `#be123c` (6.29:1 AA)
  - 토(土): Soft `#78350f` on `#fef3c7` (8.15:1 AAA) / Solid `#ffffff` on `#a16207` (4.92:1 AA)
  - 금(金): Soft `#334155` on `#eef2f7` (9.21:1 AAA) / Solid `#ffffff` on `#475569` (7.58:1 AAA)
  - 수(水): Soft `#1e3a8a` on `#e0eaff` (8.57:1 AAA) / Solid `#ffffff` on `#1d4ed8` (6.70:1 AA)

---

## 2. 타이포그래피 & 문구 톤 (Typography & Voice)

- **제목 서체**: `font-serif` (`Noto Serif KR`) + `font-black` + `text-wrap: balance`
- **본문 서체**: `Noto Sans KR`, `word-break: keep-all`, `leading-relaxed`
- **달토 목소리 톤앤매너**:
  - 딱딱한 전문 한자·명리 용어를 앞세우기보다 **자연 물상 비유(큰 소나무, 영롱한 보석 등) + 현실 처방전**으로 다정하고 직관적으로 말합니다.
  - 마스코트 모티프: `🐇` (달토끼), `🌕` (달), `🥕` (당근), `✨` (은하수 포인트)

---

## 3. 형태 & 레이아웃 (Shape & Elevation)

- **모달/드로어 컨테이너**: `rounded-t-[32px] sm:rounded-[32px]`, 따뜻하고 두툼한 화이트 유리 테두리 `border border-white/90`, 바이올렛 그림자 `shadow-[0_24px_60px_rgba(42,29,79,0.22)]`
- **내부 카드**: `rounded-2xl` ~ `rounded-3xl`, `p-3.5` ~ `p-5`
- **배지/칩**: `rounded-full` 알약형 (`text-[10px]`~`text-[11px] font-extrabold`)
- **레이어 Z-Index 규칙**:
  - 상단 고정 GNB: `z-40`
  - 1차 모달/드로어 (`SajuChatDrawer`, `ArchiveModal`, `SupportCenterModal`, `MyPageDrawer`): `z-50`
  - 2차 중첩 모달 (`WalletChargeModal`, 확인 팝업 등): `z-[60]` (하단 드로어를 닫지 않고 위로 띄워 작업 컨텍스트 보존)

---

## 4. 피해야 할 안티패턴 (Anti-Patterns)

- 원색 형광 핑크 깅엄 체크나 과도한 키치 스티커 스타일을 달토사주 모달에 그대로 복제하지 않습니다.
- 순백(#ffffff) 단색 + 검은 1px 테두리 같은 차가운 기본 폼 UI 대신, 항상 웜 크림·라벤더-로즈 그라데이션과 `.glass-card`/`.moonlight-atelier-bg`로 브랜드 일관성을 유지합니다.
