-- 달토사주(SajuFact) 비로그인 '휴대폰 번호 + 4자리 PIN' 주문/결과지/상담 관리 마이그레이션
-- 기존 회원/레거시 주문 데이터는 절대 삭제하지 않고 pin_hash IS NULL 로 안전하게 보존합니다.

-- 1. saju_reports (주문/결과지 테이블) 확장
alter table public.saju_reports
  add column if not exists order_code text,
  add column if not exists pin_hash text,
  add column if not exists phone_digits text,
  add column if not exists parent_order_code text,
  add column if not exists order_status text not null default 'paid',
  add column if not exists amount integer,
  add column if not exists pay_method text;

-- 기존 레거시 주문에 order_code 백필 (pin_hash는 NULL 유지 -> 주문번호 단독 하위 호환 열람 가능)
update public.saju_reports
set order_code = id
where order_code is null;

update public.saju_reports
set phone_digits = nullif(regexp_replace(coalesce(keeper_phone, ''), '\D', '', 'g'), '')
where phone_digits is null and keeper_phone is not null;

create unique index if not exists idx_saju_reports_order_code
  on public.saju_reports (order_code);

create index if not exists idx_saju_reports_phone_digits
  on public.saju_reports (phone_digits);

create index if not exists idx_saju_reports_parent_order_code
  on public.saju_reports (parent_order_code);

-- 2. saju_payments 금액 제약 확장 (단건/올인원/교차판매/당근 패키지 등 대응)
alter table public.saju_payments
  drop constraint if exists saju_payments_amount_check;

alter table public.saju_payments
  add constraint saju_payments_amount_check
  check (amount >= 0);

-- 3. saju_chat_messages: order_code 기준 1:1 상담 내역 영구 보관
alter table public.saju_chat_messages
  add column if not exists order_code text,
  add column if not exists persona_id text not null default 'fact',
  add column if not exists suggestions jsonb;

create index if not exists idx_saju_chat_messages_order_code
  on public.saju_chat_messages (order_code, created_at asc);

-- 4. pin_attempts: 브루트포스 방어 테이블 (5회 연속 오입력 시 10분 잠금)
create table if not exists public.pin_attempts (
  scope_key text primary key,
  failed_count integer not null default 0,
  locked_until timestamptz,
  last_failed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_pin_attempts_locked_until
  on public.pin_attempts (locked_until);

alter table public.pin_attempts enable row level security;

-- 5. RLS 보안 강화: anon 키 직접 조회/수정 차단 (서버 API + SUPABASE_SERVICE_ROLE_KEY 전용)
drop policy if exists "Allow anon read reports" on public.saju_reports;
drop policy if exists "Allow anon upsert reports" on public.saju_reports;
drop policy if exists "Allow anon update reports" on public.saju_reports;
drop policy if exists "Allow anon insert payments" on public.saju_payments;
drop policy if exists "Allow anon read payments" on public.saju_payments;
drop policy if exists "Allow anon read chat messages" on public.saju_chat_messages;
drop policy if exists "Allow anon insert chat messages" on public.saju_chat_messages;
