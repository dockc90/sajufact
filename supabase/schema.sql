-- 사주팩트(SajuFact / 달토사주) Supabase 전체 스키마
-- 비로그인 '휴대폰 번호 + 4자리 PIN' 주문/결과지/상담 관리 시스템 포함

create extension if not exists "pgcrypto";

-- 1. 사주 주문 · 리포트 영구 보관 테이블
create table if not exists public.saju_reports (
  id text primary key,
  order_code text unique,
  user_name text not null,
  gender text not null check (gender in ('female', 'male')),
  birth_date text not null,
  calendar_type text not null check (calendar_type in ('solar', 'lunar')),
  birth_hour text not null,
  worry text not null,
  menu text not null,
  dominant_element text not null,
  report_json jsonb not null,
  paid_plan text check (paid_plan in ('single', 'allinone')),
  keeper_phone text,
  phone_digits text,
  pin_hash text, -- NULL: PIN 도입 전 레거시 주문 (하위 호환)
  parent_order_code text,
  order_status text not null default 'paid',
  amount integer,
  pay_method text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saju_reports_utm_created_at
  on public.saju_reports (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;

create index if not exists idx_saju_reports_created_at
  on public.saju_reports (created_at desc);

create unique index if not exists idx_saju_reports_order_code
  on public.saju_reports (order_code);

create index if not exists idx_saju_reports_phone_digits
  on public.saju_reports (phone_digits);

create index if not exists idx_saju_reports_parent_order_code
  on public.saju_reports (parent_order_code);

-- 2. 결제 내역 테이블 (그로블 Pro 당근 충전 + 레거시 결제 기록)
create table if not exists public.saju_payments (
  id uuid primary key default gen_random_uuid(),
  report_id text not null,
  merchant_uid text unique not null,
  plan text not null check (plan in ('single', 'allinone', 'pack_1', 'pack_3', 'pack_5', 'pack_10', 'pack_30')),
  amount integer not null check (amount >= 0),
  refunded_amount integer not null default 0 check (refunded_amount >= 0),
  pay_method text not null check (pay_method in ('kakao', 'toss', 'naver', 'card', 'groble')),
  status text not null default 'paid' check (status in ('ready', 'paid', 'partial_refunded', 'cancelled', 'refunded', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_saju_payments_report_id
  on public.saju_payments (report_id);

-- 3. 당근 지갑 테이블 (휴대폰 번호 + 4자리 PIN 기반 서버 원장)
create table if not exists public.saju_wallets (
  wallet_id text primary key,
  phone_digits text,
  keeper_phone text,
  pin_hash text,
  user_name text not null,
  birth_date text not null,
  gender text not null default 'female',
  calendar_type text not null default 'solar',
  birth_hour text not null default '10',
  coins integer not null default 0 check (coins >= 0),
  promo_coins integer not null default 0 check (promo_coins >= 0),
  review_reward_claimed boolean not null default false,
  review_reward_claimed_at timestamptz,
  free_chat_tickets integer not null default 1 check (free_chat_tickets >= 0),
  chat_follow_up_credits integer not null default 0 check (chat_follow_up_credits >= 0),
  last_free_reset_key text not null default '',
  unlocked_themes text[] not null default '{}',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saju_wallets_utm_created_at
  on public.saju_wallets (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;

create unique index if not exists idx_saju_wallets_phone_digits
  on public.saju_wallets (phone_digits)
  where phone_digits is not null;

-- 3-1. 그로블 Pro 당근 충전 의도/완료/환불 원장
create table if not exists public.carrot_charge_intents (
  ref_code text primary key,
  wallet_id text not null,
  phone_digits text not null,
  pack_id text not null check (pack_id in ('pack_1', 'pack_3', 'pack_5', 'pack_10', 'pack_30')),
  expected_amount integer not null check (expected_amount >= 0),
  expected_coins integer not null check (expected_coins > 0),
  status text not null default 'pending' check (status in ('pending', 'completed', 'partial_refunded', 'refunded', 'failed')),
  groble_order_id text,
  groble_event_id text,
  groble_buyer_name text,
  groble_buyer_phone text,
  paid_amount integer,
  credited_coins integer not null default 0,
  refunded_amount integer not null default 0 check (refunded_amount >= 0),
  refunded_coins integer not null default 0 check (refunded_coins >= 0),
  consented_at timestamptz,
  policy_version text,
  consent_snapshot jsonb,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  refunded_at timestamptz
);

create index if not exists idx_carrot_charge_intents_utm_created_at
  on public.carrot_charge_intents (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;

create index if not exists idx_carrot_charge_intents_utm_content
  on public.carrot_charge_intents (utm_content)
  where utm_content is not null;

create index if not exists idx_carrot_charge_intents_wallet_created_at
  on public.carrot_charge_intents (wallet_id, created_at desc);

create unique index if not exists idx_carrot_charge_intents_groble_order_id
  on public.carrot_charge_intents (groble_order_id)
  where groble_order_id is not null;

-- 3-2. 그로블 웹훅 멱등성 & 감사 로그
create table if not exists public.groble_webhook_events (
  idempotency_key text primary key,
  event_id text,
  event_type text not null,
  ref_code text,
  groble_order_id text,
  processed_at timestamptz not null default now(),
  payload jsonb
);

-- 4. 1:1 상담(채팅) 영구 보관 테이블 (order_code 기준)
create table if not exists public.saju_chat_messages (
  id uuid primary key default gen_random_uuid(),
  wallet_id text not null,
  order_code text,
  persona_id text not null default 'fact',
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  suggestions jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_saju_chat_messages_order_code
  on public.saju_chat_messages (order_code, created_at asc);

create index if not exists idx_saju_chat_messages_wallet_id
  on public.saju_chat_messages (wallet_id, created_at desc);

-- 5. PIN 브루트포스 방어 테이블 (5회 연속 오입력 시 10분 잠금)
create table if not exists public.pin_attempts (
  scope_key text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  last_failed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_pin_attempts_locked_until
  on public.pin_attempts (locked_until);

-- 5-1. 휴대폰 6자리 OTP 패스워드리스 인증 테이블
create table if not exists public.phone_otp_codes (
  phone_digits text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  verify_attempts integer not null default 0,
  send_count_today integer not null default 1,
  send_day_key text not null,
  last_sent_at timestamptz not null default now(),
  last_ip text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_phone_otp_codes_expires_at
  on public.phone_otp_codes (expires_at);

-- 5-2. 고객 1:1 문의·리뷰·환불 요청 테이블
create table if not exists public.saju_inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  user_email text,
  type text not null,
  title text not null,
  content text not null,
  status text not null default '접수 완료',
  admin_reply text,
  rating integer,
  marketing_agreed boolean not null default false,
  contact text,
  selected_report_labels jsonb,
  images jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saju_inquiries_created_at
  on public.saju_inquiries (created_at desc);

create index if not exists idx_saju_inquiries_contact
  on public.saju_inquiries (contact)
  where contact is not null;

-- 5-3. 관리자(개인정보취급자) 접속기록 감사 테이블 (개인정보 안전성 확보조치 기준 제8조)
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  actor text not null default 'admin',
  client_ip text,
  user_agent text,
  target_type text,
  target_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs (created_at desc);

-- 5-4. 비공개 이용자 후기 및 홈 슬라이더 큐레이션 테이블
create table if not exists public.saju_reviews (
  id uuid primary key default gen_random_uuid(),
  wallet_id text not null,
  phone_digits text,
  author_name text not null,
  public_author text not null,
  rating integer not null default 5 check (rating >= 1 and rating <= 5),
  service_tag text not null default '종합 사주',
  content text not null,
  public_excerpt text,
  marketing_agreed boolean not null default true,
  reward_coins integer not null default 0 check (reward_coins >= 0),
  is_featured boolean not null default false,
  featured_order integer not null default 0,
  admin_memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_saju_reviews_single_reward
  on public.saju_reviews (wallet_id)
  where reward_coins > 0;

create index if not exists idx_saju_reviews_wallet_created
  on public.saju_reviews (wallet_id, created_at desc);

create index if not exists idx_saju_reviews_featured
  on public.saju_reviews (is_featured, featured_order asc, created_at desc)
  where is_featured = true;

-- 5-5. 쿠폰 마스터 및 사용 이력 테이블
create table if not exists public.saju_coupons (
  code text primary key,
  label text not null default '',
  reward_coins integer not null default 3 check (reward_coins >= 1 and reward_coins <= 100),
  max_uses integer check (max_uses is null or max_uses >= 0),
  used_count integer not null default 0 check (used_count >= 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.saju_coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_code text not null references public.saju_coupons(code) on update cascade,
  wallet_id text not null,
  phone_digits text not null,
  user_name text not null default '달토회원',
  credited_coins integer not null check (credited_coins > 0),
  redeemed_at timestamptz not null default now()
);

create unique index if not exists idx_coupon_redemptions_wallet
  on public.saju_coupon_redemptions (coupon_code, wallet_id);

create unique index if not exists idx_coupon_redemptions_phone
  on public.saju_coupon_redemptions (coupon_code, phone_digits);

create index if not exists idx_coupon_redemptions_code_time
  on public.saju_coupon_redemptions (coupon_code, redeemed_at desc);

-- 6. Row Level Security (RLS)
-- 모든 테이블은 RLS 활성화 상태로 유지하고, Next.js 서버 API가 SUPABASE_SERVICE_ROLE_KEY로만 접근합니다.
alter table public.saju_reports enable row level security;
alter table public.saju_payments enable row level security;
alter table public.saju_wallets enable row level security;
alter table public.saju_chat_messages enable row level security;
alter table public.saju_inquiries enable row level security;
alter table public.pin_attempts enable row level security;
alter table public.carrot_charge_intents enable row level security;
alter table public.groble_webhook_events enable row level security;
alter table public.phone_otp_codes enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.saju_reviews enable row level security;
alter table public.saju_coupons enable row level security;
alter table public.saju_coupon_redemptions enable row level security;

drop policy if exists "Allow anon read reports" on public.saju_reports;
drop policy if exists "Allow anon upsert reports" on public.saju_reports;
drop policy if exists "Allow anon update reports" on public.saju_reports;
drop policy if exists "Allow anon insert payments" on public.saju_payments;
drop policy if exists "Allow anon read payments" on public.saju_payments;
drop policy if exists "Allow anon read wallets" on public.saju_wallets;
drop policy if exists "Allow anon insert wallets" on public.saju_wallets;
drop policy if exists "Allow anon update wallets" on public.saju_wallets;
drop policy if exists "Allow anon read chat messages" on public.saju_chat_messages;
drop policy if exists "Allow anon insert chat messages" on public.saju_chat_messages;
