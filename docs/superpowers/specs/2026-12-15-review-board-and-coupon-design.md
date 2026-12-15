# 달토사주 비공개 후기 게시판 · 홈 별점 슬라이더 · 지인 쿠폰 시스템 설계서

- **작성일**: 2026-12-15
- **상태**: 사용자 승인 완료 (2026-12-15)

---

## 1. 배경 및 목적 (Intent & Why)

초기 서비스 신뢰도와 홍보 자산을 확보하기 위해, 지인들에게 먼저 **`dalto2027` 쿠폰(당근 3개 지급)**을 배포하여 사주 풀이를 직접 체험하게 하고 진솔한 후기를 수집한다.

사주 서비스 특성상 연애·재물·가족·생년월일 등 민감한 개인사가 후기에 담기기 쉬우므로, 후기 게시판은 **작성자 본인과 관리자만 원문을 볼 수 있는 비공개 구조**로 운영해 작성 부담을 낮춘다. 후기를 작성한 이용자에게는 **최초 1회에 한해 당근 1개**를 즉시 보상으로 지급한다.

관리자는 수집된 후기를 검토해 홍보에 활용하며, 사주아이 스타일로 **홈 화면 하단에 별 5개(`★★★★★`)와 후기 내용이 가로로 부드럽게 슬라이딩되는 배너**에 선택한 후기만 익명으로 노출한다. (추후 인스타그램 홍보에도 활용할 수 있도록 관리자에서 홍보용 텍스트·문구 다듬기 및 복사 기능을 함께 제공한다.)

---

## 2. 목표 · 비목표 · 실패 조건 (Goals, Non-Goals, Anti-Goals)

### Goals
1. **안 A 전면 배치 적용**:
   - 홈 상단 탭 바를 4탭(`오늘의 달토` | `정밀 사주` | `후기` | `자주 묻는 질문`)으로 구성해 누구나 후기 게시판을 바로 찾을 수 있게 한다.
   - 쿠폰 입력탭은 상단 **`🥕 당근 충전창`(`WalletChargeModal`) 내부 탭**과 **`마이페이지`(`MyPageDrawer`) 메뉴** 두 곳에 모두 열어 지인이 헤매지 않고 즉시 코드를 입력할 수 있게 한다.
2. **비공개 후기 게시판 & 최초 1회 당근 보상**:
   - 휴대폰 OTP 인증 지갑(`wp_<전화번호>`) 기준으로 후기를 작성하면 **최초 1회 당근 1개**를 즉시 지급한다.
   - 후기 게시판 목록에는 **본인이 작성한 후기만** 표시되며 타인의 후기 원문은 절대 노출되지 않는다. (2회차 이후 후기 작성도 가능하되 추가 보상은 지급하지 않는다.)
3. **홈 하단 별 5개 가로 슬라이딩 후기 바**:
   - 관리자가 `홈 슬라이더 노출 ON`으로 선택한 후기들이 익명(`김**` 등)과 별 5개 디자인으로 홈 하단에서 자동 슬라이딩된다.
4. **지인 쿠폰(`DALTO2027`) 및 관리자 쿠폰 운영 기능**:
   - 기본 쿠폰 `DALTO2027`(대소문자 무관, 당근 3개 지급)을 시드로 등록한다.
   - 관리자 페이지(`/admin` → `쿠폰 관리` 탭)에서 **새 쿠폰 추가**, **쿠폰 ON/OFF 즉시 토글**, **쿠폰 수량 조절(총 사용 가능 인원 한도 및 1회 지급 당근 개수 수정)**, **누가 언제 사용했는지 상세 명단 조회**를 모두 지원한다.
5. **관리자 후기·슬라이더 큐레이션**:
   - 관리자 페이지(`/admin` → `후기·슬라이더` 탭)에서 전체 후기 원문을 모아 보고, `홈 슬라이더 노출 ON/OFF`, 노출용 익명 이름·발췌 문구 편집, 홍보용(인스타 캡션 등) 원클릭 복사를 지원한다.

### Non-Goals
- 이용자끼리 서로의 후기를 열람하거나 댓글·공감을 남기는 공개 커뮤니티 게시판은 만들지 않는다.
- 인스타그램 API 자동 게시 연동은 이번 범위에 포함하지 않는다(관리자 문구 다듬기 및 클립보드 복사까지만 포함).

### Anti-Goals (절대 발생하면 안 되는 실패 조건)
- 시크릿 창·캐시 삭제·연속 클릭으로 첫 후기 보상(1당근)이나 동일 쿠폰(3당근)을 중복 수령하는 어뷰징.
- 무상으로 지급된 쿠폰·후기 보상 당근이 유료 충전 당근과 섞여, 유료 당근을 이미 소진한 결제건이 환불 계산기(`calculateRefundEstimate`)에서 미사용 환불 대상으로 오판되는 정산 사고.
- 다른 이용자의 비공개 후기 원문이나 연락처가 일반 API 응답에 포함되는 개인정보 노출.
- 쿠폰 코드가 외부 커뮤니티에 유출되었을 때 관리자가 즉시 OFF 하거나 총 수량 한도로 막지 못해 AI 사주 생성 비용이 무한정 지출되는 상황.

---

## 3. 제약 조건 및 기존 시스템 연동 (Constraints)

- **디자인 시스템**: `docs/DESIGN_SYSTEM.md` (*Pastel Moonlight Atelier Refined*)를 엄격히 준수한다.
  - 웜 크림·라벤더 배경, `.glass-card`, 시그니처 그라데이션(`from-[#4e3a8f] via-[#6d42c7] to-[#b54872]`), `font-serif` 제목, 당근 포인트(`#c2410c` / `bg-[#fff4e8]`), 중첩 모달 `z-[60]`.
  - 모든 UI 문구와 문서에서 마크다운 삭제선 및 반각 물결표 구간 표기를 사용하지 않고 하이픈(`-`)이나 한글(`1점부터 5점까지`)로 표기한다.
- **휴대폰 OTP 지갑 인증 연동**:
  - 기존 `getPhoneSessionFromRequest`(HttpOnly 쿠키) 및 `WALLET_TOKEN_HEADER` 인증 체계를 그대로 사용한다.
  - 미인증 상태에서 후기 작성 또는 쿠폰 등록을 시도할 경우, 화면 이탈 없이 기존 `PhoneOtpAuthBox` 인라인 인증을 거쳐 즉시 지갑(`wp_<phoneDigits>`)을 생성·연결한 뒤 처리한다.
- **무상 프로모션 당근(`promo_coins`) 분리 및 환불 정산 보호** *(Builder Call)*:
  - `saju_wallets`에 `promo_coins integer not null default 0` 컬럼을 추가한다.
  - 쿠폰 등록 및 첫 후기 보상으로 지급되는 당근은 `coins`와 `promo_coins`를 동시에 증가시킨다.
  - 당근 차감(`/api/wallet/spend`, `/api/saju/chat` 등 모든 코인 차감 경로) 시에는 이용자에게 유리하고 약관상 명확하도록 **무상 프로모션 당근(`promo_coins`)을 우선 차감**(`spentPromo = Math.min(prevPromoCoins, cost)`)하며, 언제나 `0 <= promo_coins <= coins` 불변식을 유지한다.
  - 환불 계산기(`calculateRefundEstimate`)를 호출하는 모든 서버 경로(`/api/wallet/charges`, `/api/inquiries`, `/api/webhooks/groble`, `/api/admin/refunds/[id]`)에서는 지갑 잔액으로 `Math.max(0, wallet.coins - wallet.promo_coins)`(순수 유료 패키지 잔여분)를 전달해, 유료 당근을 다 쓴 뒤 무료 쿠폰을 등록해 환불을 요청하는 어뷰징을 차단한다.

---

## 4. 검토한 구현 방식 (Approaches Considered)

1. **방식 1: 후기·쿠폰 전용 테이블 분리형 (`saju_reviews`, `saju_coupons`, `saju_coupon_redemptions`) — [채택]**
   - 고객센터 문의(`saju_inquiries`)와 분리된 전용 스키마와 관리자 전용 탭(`후기·슬라이더`, `쿠폰 관리`)을 구축한다.
   - **장점**: DB Unique Index로 지갑당 최초 1회 후기 보상과 쿠폰 1인 1회 사용을 원자적으로 보장하며, 쿠폰 수량 조절·신규 쿠폰 추가·사용자 명단 추적·슬라이더 노출 관리가 명확하다.
   - **트레이드오프**: 신규 테이블 3개와 지갑 컬럼 확장을 위한 Supabase SQL 마이그레이션 적용이 필요하다.
2. **방식 2: 기존 문의 테이블(`saju_inquiries`) 확장 + 쿠폰 테이블 추가형 — [기각]**
   - **트레이드오프**: 오류 문의·환불 요청 데이터와 비공개 후기·슬라이더 큐레이션 필드가 한 테이블에 뒤섞여 권한 분리와 유지보수가 복잡해지므로 기각했다.

---

## 5. 상세 설계 (Detailed Design)

### 5.1 데이터베이스 스키마 (`supabase/migrations/` & `supabase/schema.sql`)

1. **`public.saju_wallets` 컬럼 추가**
   - `promo_coins integer not null default 0 check (promo_coins >= 0)`
   - `review_reward_claimed boolean not null default false`
   - `review_reward_claimed_at timestamptz`

2. **`public.saju_reviews` (신규)**
   - `id uuid primary key default gen_random_uuid()`
   - `wallet_id text not null`
   - `phone_digits text`
   - `author_name text not null` (작성자 입력명 원문 — 본인·관리자 전용)
   - `public_author text not null` (슬라이더 노출용 익명 표기, 예: `김**`)
   - `rating integer not null default 5 check (rating >= 1 and rating <= 5)`
   - `service_tag text not null default '종합 사주'` (예: `2027 신년운세`, `연애·궁합`, `달토 1:1 상담실`, `종합 사주`, `재물·사업운`)
   - `content text not null` (10자 이상 1,000자 이하)
   - `public_excerpt text` (관리자가 다듬은 슬라이더·홍보 노출용 문구; `null`이면 `content` 사용)
   - `marketing_agreed boolean not null default true`
   - `reward_coins integer not null default 0 check (reward_coins >= 0)`
   - `is_featured boolean not null default false` (홈 하단 슬라이더 노출 여부)
   - `featured_order integer not null default 0`
   - `admin_memo text`
   - `created_at timestamptz not null default now()`
   - `updated_at timestamptz not null default now()`
   - **제약/인덱스**:
     - `create unique index idx_saju_reviews_single_reward on public.saju_reviews (wallet_id) where reward_coins > 0;` (지갑당 보상 후기 최대 1건 강제)
     - `create index idx_saju_reviews_wallet_created on public.saju_reviews (wallet_id, created_at desc);`
     - `create index idx_saju_reviews_featured on public.saju_reviews (is_featured, featured_order asc, created_at desc) where is_featured = true;`

3. **`public.saju_coupons` (신규)**
   - `code text primary key` (공백 제거 후 대문자 정규화, 영문 대문자·숫자·하이픈·언더스코어 3-32자, 예: `'DALTO2027'`)
   - `label text not null default ''` (쿠폰 이름·메모)
   - `reward_coins integer not null default 3 check (reward_coins >= 1 and reward_coins <= 100)`
   - `max_uses integer check (max_uses is null or max_uses >= 0)` (`null` = 무제한, 숫자 = 최대 사용 인원 한도)
   - `used_count integer not null default 0 check (used_count >= 0)`
   - `is_active boolean not null default true`
   - `expires_at timestamptz`
   - `created_at timestamptz not null default now()`
   - `updated_at timestamptz not null default now()`
   - **초기 시드**: `code = 'DALTO2027'`, `label = '지인 초대 후기 이벤트 쿠폰'`, `reward_coins = 3`, `max_uses = 30` *(Builder Call: 초기 유출 방지를 위해 기본 30명으로 시드하되 관리자가 언제든 숫자를 늘리거나 무제한으로 변경 가능)*, `is_active = true` (`on conflict (code) do nothing`).

4. **`public.saju_coupon_redemptions` (신규)**
   - `id uuid primary key default gen_random_uuid()`
   - `coupon_code text not null references public.saju_coupons(code) on update cascade`
   - `wallet_id text not null`
   - `phone_digits text not null`
   - `user_name text not null`
   - `credited_coins integer not null check (credited_coins > 0)`
   - `redeemed_at timestamptz not null default now()`
   - **제약/인덱스**:
     - `create unique index idx_coupon_redemptions_wallet on public.saju_coupon_redemptions (coupon_code, wallet_id);`
     - `create unique index idx_coupon_redemptions_phone on public.saju_coupon_redemptions (coupon_code, phone_digits);`
     - `create index idx_coupon_redemptions_code_time on public.saju_coupon_redemptions (coupon_code, redeemed_at desc);`

5. **원자적 트랜잭션 RPC 함수 & RLS**:
   - 모든 신규 테이블에 `alter table ... enable row level security;`를 적용하고 서버(`SUPABASE_SERVICE_ROLE_KEY`) 전용으로 접근한다.
   - PostgreSQL PL/pgSQL 함수 `public.redeem_saju_coupon(p_code text, p_wallet_id text, p_phone_digits text, p_user_name text)`를 생성하여 `FOR UPDATE` 행 잠금 하에:
     1) 쿠폰 존재·`is_active`·만료일·`max_uses` 잔여 수량 검증
     2) 중복 사용 여부(`saju_coupon_redemptions`) 검증
     3) 사용 이력 insert + `saju_coupons.used_count + 1` + `saju_wallets`의 `coins` 및 `promo_coins` 증액을 단일 트랜잭션으로 처리한다.
   - PostgreSQL PL/pgSQL 함수 `public.submit_saju_review_with_reward(...)`를 생성하여 `saju_wallets` 행 잠금 하에 `review_reward_claimed = false`인 경우에만 `reward_coins = 1` 지급 및 `coins`/`promo_coins` `+1`, 이미 수령한 경우 `reward_coins = 0`으로 후기만 저장하도록 단일 트랜잭션으로 처리한다. (무제한 테스트 계정 세션은 기존 정책에 맞춰 어뷰징 로그 방지를 위해 실제 DB 보상은 스킵하거나 동일하게 1회만 기록한다.)

### 5.2 API 엔드포인트

1. **이용자 후기 API (`/api/reviews`)**
   - `GET /api/reviews?scope=featured`: 홈 하단 별점 슬라이더용 공개 피드. `is_featured = true`인 후기의 `id`, `public_author`, `rating`, `service_tag`, `excerpt`(`public_excerpt || content`), `created_at`(날짜만)만 반환하며, `wallet_id`·`phone_digits`·실명 원문은 절대 포함하지 않는다.
   - `GET /api/reviews?scope=mine`: 인증된 휴대폰 지갑 세션 필수. 본인 `wallet_id`의 후기 목록과 `reviewRewardClaimed` 여부를 반환한다.
   - `POST /api/reviews`: 인증된 휴대폰 지갑 세션 필수 + IP/지갑 레이트리밋. 별점(1-5), 풀이 태그, 작성자명, 본문(10-1,000자), 홍보 동의 여부를 검증하고 `submit_saju_review_with_reward`를 호출해 저장 후 `{ ok: true, review, rewardedCoins, wallet }`을 반환한다.

2. **쿠폰 등록 API (`POST /api/coupons/redeem`)**
   - 인증된 휴대폰 지갑 세션 필수 + IP/지갑 브루트포스 방어 레이트리밋(오입력 반복 제한).
   - 입력 코드를 `trim().toUpperCase()`로 정규화(`dalto2027` → `DALTO2027`)하여 `redeem_saju_coupon` 호출.
   - 상태별 명확한 한국어 안내 메시지 반환:
     - 미존재: `"등록되지 않은 쿠폰 코드입니다. 철자를 다시 확인해 주세요."`
     - 비활성(`is_active = false`): `"현재 사용이 중지된 쿠폰입니다."`
     - 수량 소진(`used_count >= max_uses`): `"선착순 준비된 쿠폰 수량이 모두 소진되었습니다."`
     - 중복 사용: `"이미 사용하신 쿠폰입니다. (쿠폰당 1인 1회 사용 가능)"`
     - 성공: `{ ok: true, creditedCoins, couponCode, wallet, message: "쿠폰 등록 완료! 당근 3개가 지급되었어요 🥕" }`

3. **관리자 쿠폰 API (`/api/admin/coupons`, `/api/admin/coupons/[code]`)**
   - 관리자 쿠키(`verifyAdminCookieToken`) 검증 및 `scheduleAdminAuditLog` 기록 필수.
   - `GET /api/admin/coupons`: 전체 쿠폰 목록 + 각 쿠폰별 최근/전체 사용 내역(`saju_coupon_redemptions`: 사용자 이름, 포맷된 휴대폰 번호, 지갑 ID, 지급 당근, 사용 시각) 반환.
   - `POST /api/admin/coupons`: 새 쿠폰 추가 (`code`, `label`, `rewardCoins`, `maxUses` null 또는 정수, `isActive`).
   - `PATCH /api/admin/coupons/[code]`: `isActive` ON/OFF 전환, `maxUses` 수량 조절(현재 `used_count`보다 작은 값으로도 설정 시 즉시 마감 효과), `rewardCoins` 조절, `label` 수정.

4. **관리자 후기·슬라이더 API (`/api/admin/reviews`, `/api/admin/reviews/[id]`)**
   - 관리자 쿠키 검증 및 감사 로그 기록 필수.
   - `GET /api/admin/reviews`: 전체 후기 목록(원문, 작성자, 휴대폰 번호, 지갑 ID, 보상 수령 여부, 홍보 동의 여부, 슬라이더 노출 상태) + 요약 통계 반환. (참고로 기존 `saju_inquiries`에 남아 있던 레거시 `type = 'review'` 건이 있을 경우 관리자 참고용으로 함께 조회하거나 마이그레이션 백필을 지원한다.)
   - `PATCH /api/admin/reviews/[id]`: `isFeatured`(홈 슬라이더 노출 ON/OFF), `publicAuthor`, `publicExcerpt`, `featuredOrder`, `adminMemo` 수정.

### 5.3 프론트엔드 UI 구성

1. **홈 상단 4탭 네비게이션 (`src/app/page.tsx`)**
   - 기존 3탭(`오늘의 달토`, `정밀 사주`, `자주 묻는 질문`)을 **`오늘의 달토` | `정밀 사주` | `후기` | `자주 묻는 질문`**(모바일 좁은 폭에서는 `FAQ` 축약 라벨 또는 컴팩트 패딩 적용으로 1줄 유지) 4탭으로 확장한다.
   - `후기` 탭(`ReviewBoardSection.tsx`):
     - 상단 리워드 카드: 첫 후기 작성 시 `🥕 당근 1개 즉시 지급` 안내 및 비공개 안심 문구(`"작성하신 후기 원문은 본인과 달토 운영자만 볼 수 있어요"`).
     - 미인증 이용자에게는 카드 내부에 `PhoneOtpAuthBox`를 바로 노출해 인증 즉시 작성 폼과 내 후기 목록이 열리게 한다.
     - 후기 작성 폼 + 하단 `내가 작성한 후기` 타임라인 리스트.

2. **홈 하단 별 5개 슬라이딩 후기 바 (`HomeReviewMarquee.tsx`)**
   - 홈 화면 하단(각 탭 콘텐츠 아래 공통 영역)에 배치한다.
   - `GET /api/reviews?scope=featured`로 노출 승인된 후기를 불러와, 별점(`★★★★★`), 풀이 태그 배지, 익명 작성자(`김**`), 후기 본문(2-3줄) 카드를 가로 무한 마키 슬라이더로 부드럽게 흘려보낸다.
   - 우측 상단 또는 하단에 `"후기 쓰고 당근 받기 →"` 버튼을 두어 클릭 시 `후기` 탭으로 바로 이동시킨다.
   - 노출 승인된 후기가 아직 0건일 때는 허위·가짜 후기를 임의로 띄우지 않고, `"첫 후기 작성 시 당근 1개 즉시 지급 · 솔직한 후기를 들려주세요"` 초대 배너만 깔끔하게 표시한다 *(Builder Call: 표시광고법 준수 및 정직한 운영을 위해 승인된 실제 후기가 1건 이상일 때 슬라이딩 트랙이 활성화되도록 구성하되, 관리자에서 직접 외부/기존 실제 후기를 슬라이더 카드로 수동 등록하는 버튼도 함께 제공해 초기 오픈 직후에도 바로 슬라이더를 채울 수 있게 한다)*.

3. **쿠폰 입력 탭 (`WalletChargeModal.tsx` & `MyPageDrawer.tsx`)**
   - `WalletChargeModal.tsx`: 모달 상단에 `[🥕 당근 충전 | 🎫 쿠폰 입력]` 탭 전환 바를 추가한다. `쿠폰 입력` 탭 선택 시:
     - 휴대폰 미인증 상태면 기존 모달 내 `PhoneOtpAuthBox`를 그대로 사용해 먼저 인증하고,
     - 인증 완료 상태면 코드 입력창(예: `dalto2027`, 자동 대문자 표시)과 `[쿠폰 등록하고 당근 받기]` 버튼을 노출한다.
     - 성공 시 지갑 잔액(`onWalletSynced`)과 로컬 결제/적립 내역(`kind: "coupon"`)을 즉시 갱신한다.
   - `MyPageDrawer.tsx`: 메인 메뉴 리스트에 `🎫 쿠폰 등록하기` 항목을 노출하고, 기존 `view === "coupon"` 뷰의 더미 안내 문구를 제거한 뒤 동일한 `POST /api/coupons/redeem` API(미인증 시 인라인 `PhoneOtpAuthBox` 포함)와 연결한다.

4. **기존 고객센터 리뷰 진입점 정리 (`SupportCenterModal.tsx`)**
   - 고객센터 모달 안의 기존 `리뷰 남기기` 버튼을 누르면 중복 경로로 헷갈리지 않도록 새 홈 `후기` 탭(보상 지급 연동 후기 게시판)으로 바로 이동시켜 경로를 일원화한다.

5. **관리자 페이지 (`src/app/admin/page.tsx` + 전용 탭 컴포넌트)**
   - `AdminCouponsTab.tsx` (`쿠폰 관리` 탭):
     - 신규 쿠폰 생성 카드 (코드, 설명, 지급 당근 수, 선착순 총 수량 또는 무제한).
     - 쿠폰 목록 및 실시간 제어 (ON/OFF 스위치, 총 수량 인라인 증감/무제한 전환, 지급 당근 수 조정).
     - 쿠폰별 **`사용 명단 (N명)`** 아코디언/테이블: 사용자 이름 · 휴대폰 번호 · 지갑 ID · 지급 당근 · 사용 일시(KST) 표시 및 검색.
   - `AdminReviewsTab.tsx` (`후기·슬라이더` 탭):
     - 수집 후기 통계 + 필터(`전체` / `슬라이더 노출중` / `홍보 동의`) + 관리자 수동 후기 카드 추가(카톡 등으로 받은 지인 실제 후기 등록용).
     - 후기별 **`홈 슬라이더 노출 ON/OFF`** 스위치, 익명 작성자명·노출 발췌문 수정 저장, 홍보·인스타용 텍스트 복사 버튼.

---

## 6. 구현자에게 위임된 세부 사항 (Left to the Builder)

- 익명 작성자 기본 마스킹 규칙 세부 구현 (한글 성씨 첫 글자 + `**`, 1글자/영문 닉네임 예외 처리).
- CSS 마키 슬라이더 속도, 카드 간격, 호버/터치 일시정지 및 `prefers-reduced-motion` 접근성 세부 스타일링.
- 쿠폰 오입력 레이트리밋 임계치 세부값 (예: IP/지갑당 10분 내 10회 실패 시 일시 제한).
- 관리자 탭 배지(`admin-tab-badges.ts`)에 신규 미확인 후기 카운트 연동 여부.
