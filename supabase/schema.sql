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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_saju_reports_created_at
  on public.saju_reports (created_at desc);

create unique index if not exists idx_saju_reports_order_code
  on public.saju_reports (order_code);

create index if not exists idx_saju_reports_phone_digits
  on public.saju_reports (phone_digits);

create index if not exists idx_saju_reports_parent_order_code
  on public.saju_reports (parent_order_code);

-- 2. 결제 내역 테이블 (포트원 / 토스페이먼츠 연동용)
create table if not exists public.saju_payments (
  id uuid primary key default gen_random_uuid(),
  report_id text not null references public.saju_reports(id) on delete cascade,
  merchant_uid text unique not null,
  plan text not null check (plan in ('single', 'allinone')),
  amount integer not null check (amount >= 0),
  pay_method text not null check (pay_method in ('kakao', 'toss', 'naver', 'card')),
  status text not null default 'paid' check (status in ('ready', 'paid', 'cancelled', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_saju_payments_report_id
  on public.saju_payments (report_id);

-- 3. 당근 지갑 테이블
create table if not exists public.saju_wallets (
  wallet_id text primary key,
  user_name text not null,
  birth_date text not null,
  gender text not null default 'female',
  calendar_type text not null default 'solar',
  birth_hour text not null default '10',
  coins integer not null default 1 check (coins >= 0),
  free_chat_tickets integer not null default 1 check (free_chat_tickets >= 0),
  last_free_reset_key text not null default '',
  unlocked_themes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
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

-- 6. Row Level Security (RLS)
-- 모든 테이블은 RLS 활성화 상태로 유지하고, Next.js 서버 API가 SUPABASE_SERVICE_ROLE_KEY로만 접근합니다.
alter table public.saju_reports enable row level security;
alter table public.saju_payments enable row level security;
alter table public.saju_wallets enable row level security;
alter table public.saju_chat_messages enable row level security;
alter table public.pin_attempts enable row level security;

drop policy if exists "Allow anon read reports" on public.saju_reports;
drop policy if exists "Allow anon upsert reports" on public.saju_reports;
drop policy if exists "Allow anon update reports" on public.saju_reports;
drop policy if exists "Allow anon insert payments" on public.saju_payments;
drop policy if exists "Allow anon read payments" on public.saju_payments;
drop policy if exists "Allow anon read chat messages" on public.saju_chat_messages;
drop policy if exists "Allow anon insert chat messages" on public.saju_chat_messages;
