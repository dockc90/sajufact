-- 달토사주 그로블(Groble) Pro 당근 충전 일원화 + 서버 원장 기반 휴대폰/PIN 지갑 마이그레이션
-- 기존 사주 리포트·결제·지갑 레거시 데이터는 절대 삭제하지 않고 보존합니다.

-- 1. saju_wallets 확장: 휴대폰 번호 + 4자리 PIN 해시 기반 지갑 인증
alter table if exists public.saju_wallets
  add column if not exists phone_digits text,
  add column if not exists keeper_phone text,
  add column if not exists pin_hash text,
  add column if not exists chat_follow_up_credits integer not null default 0;

create unique index if not exists idx_saju_wallets_phone_digits
  on public.saju_wallets (phone_digits)
  where phone_digits is not null;

-- 2. 그로블 결제 대기/완료/환불 원장 테이블 (sellerReference = ref_code)
create table if not exists public.carrot_charge_intents (
  ref_code text primary key,
  wallet_id text not null,
  phone_digits text not null,
  pack_id text not null check (pack_id in ('pack_1', 'pack_3', 'pack_5', 'pack_10', 'pack_30')),
  expected_amount integer not null check (expected_amount >= 0),
  expected_coins integer not null check (expected_coins > 0),
  status text not null default 'pending' check (status in ('pending', 'completed', 'refunded', 'failed')),
  groble_order_id text,
  groble_event_id text,
  groble_buyer_name text,
  groble_buyer_phone text,
  paid_amount integer,
  credited_coins integer not null default 0,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  refunded_at timestamptz
);

create index if not exists idx_carrot_charge_intents_wallet_id
  on public.carrot_charge_intents (wallet_id, created_at desc);

create index if not exists idx_carrot_charge_intents_phone_digits
  on public.carrot_charge_intents (phone_digits, created_at desc);

create unique index if not exists idx_carrot_charge_intents_groble_order_id
  on public.carrot_charge_intents (groble_order_id)
  where groble_order_id is not null;

-- 3. 그로블 웹훅 멱등성 & 감사 로그 테이블
create table if not exists public.groble_webhook_events (
  idempotency_key text primary key,
  event_id text,
  event_type text not null,
  ref_code text,
  groble_order_id text,
  processed_at timestamptz not null default now(),
  payload jsonb
);

create index if not exists idx_groble_webhook_events_processed_at
  on public.groble_webhook_events (processed_at desc);

-- 4. saju_payments 확장: 그로블 당근 충전 매출도 기존 매출 분석에 통합 기록 가능하도록 제약 완화
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'saju_payments'
  ) then
    alter table public.saju_payments drop constraint if exists saju_payments_report_id_fkey;
    alter table public.saju_payments drop constraint if exists saju_payments_plan_check;
    alter table public.saju_payments drop constraint if exists saju_payments_pay_method_check;
    alter table public.saju_payments drop constraint if exists saju_payments_status_check;

    alter table public.saju_payments
      add constraint saju_payments_plan_check
      check (plan in ('single', 'allinone', 'pack_1', 'pack_3', 'pack_5', 'pack_10', 'pack_30'));

    alter table public.saju_payments
      add constraint saju_payments_pay_method_check
      check (pay_method in ('kakao', 'toss', 'naver', 'card', 'groble'));

    alter table public.saju_payments
      add constraint saju_payments_status_check
      check (status in ('ready', 'paid', 'cancelled', 'refunded', 'failed'));
  end if;
end $$;

-- 5. RLS 활성화 (서버 API의 SUPABASE_SERVICE_ROLE_KEY로만 접근)
alter table public.carrot_charge_intents enable row level security;
alter table public.groble_webhook_events enable row level security;
