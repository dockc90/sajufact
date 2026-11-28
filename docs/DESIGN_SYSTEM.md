# DaltoSaju (달토사주) 공식 톤앤매너 & 디자인 시스템

> **컨셉**: **파스텔 문라이트 아틀리에 (Pastel Moonlight Atelier)** — 신비로운 보랏빛 밤하늘과 따뜻한 달빛 크림·피치·당근 골드가 어우러진 동양 명리 스토리텔링

---

## 1. 컬러 시스템 (Color Tokens)

- **배경 아우라 (Base Canvas)**
  - 페이지/모달 바탕 그라데이션: `bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3]`
  - 글래스 서피스(`.glass-card`): `rgba(255, 252, 249, 0.78)` + `backdrop-filter: blur(22px)` + `border-white/85` + 보라빛 소프트 그림자
- **문라이트 딥 인디고 (Moonlight Spotlight, `.moonlight-atelier-bg`)**
  - 핵심 요약·히어로·MENU 카드 등 집중 영역 배경: `#1b1334 → #2a1d4f → #3a245f` + 상단 은은한 골드/라벤더 글로우
  - 위 배경 텍스트: 화이트(`text-white`), 강조 배지/포인트(`text-amber-200`, `text-pink-200`)
- **브랜드 시그니처 그라데이션 (Primary CTA)**
  - 메인 액션 버튼 & 활성 탭: `bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a]` (딥 바이올렛 → 라벤더 → 로즈 핑크)
- **당근 · 달빛 골드 포인트 (Reward / Carrot Accent)**
  - 당근 배지/포인트: `#f97316` (오렌지), `#f59e0b` (앰버 골드), `#fbcf84` (문라이트 골드), 웜 피치 배경 `bg-[#fff8f0]` / `border-orange-200/80`
- **보조 시맨틱 배지**
  - 긍정/정상: `emerald-50~700`
  - 주의/경고: `rose-50~700`
  - 기본 잉크 텍스트: 제목 `#2b2242` / `slate-900`, 본문 `slate-600~700`, 보조캡션 `slate-400~500`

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
