-- 달토사주(DaltoSaju) 그로블 부분 환불(partial_refunded) 추적 스키마 확장
-- 기존 결제/충전 원장 데이터는 보존하며, 누적 환불 금액·회수 당근 수량을 정밀 추적합니다.

-- 1. carrot_charge_intents: partial_refunded 상태 + 누적 환불 금액/당근 컬럼 추가
alter table if exists public.carrot_charge_intents
  add column if not exists refunded_amount integer not null default 0,
  add column if not exists refunded_coins integer not null default 0;

do $$
declare
  c_name text;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'carrot_charge_intents'
  ) then
    -- 기존 status 체크 제약(자동 생성명 포함) 안전 제거
    for c_name in
      select conname
      from pg_constraint
      where conrelid = 'public.carrot_charge_intents'::regclass
        and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%status%'
    loop
      execute format('alter table public.carrot_charge_intents drop constraint if exists %I', c_name);
    end loop;

    alter table public.carrot_charge_intents
      add constraint carrot_charge_intents_status_check
      check (status in ('pending', 'completed', 'partial_refunded', 'refunded', 'failed'));

    alter table public.carrot_charge_intents
      drop constraint if exists carrot_charge_intents_refunded_amount_check;
    alter table public.carrot_charge_intents
      add constraint carrot_charge_intents_refunded_amount_check
      check (refunded_amount >= 0);

    alter table public.carrot_charge_intents
      drop constraint if exists carrot_charge_intents_refunded_coins_check;
    alter table public.carrot_charge_intents
      add constraint carrot_charge_intents_refunded_coins_check
      check (refunded_coins >= 0);

    -- 기존 전액 환불(refunded) 건의 refunded_amount / refunded_coins 백필
    update public.carrot_charge_intents
    set
      refunded_amount = coalesce(paid_amount, expected_amount, 0),
      refunded_coins = coalesce(nullif(credited_coins, 0), expected_coins, 0)
    where status = 'refunded'
      and refunded_amount = 0;
  end if;
end $$;

create index if not exists idx_carrot_charge_intents_wallet_created_at
  on public.carrot_charge_intents (wallet_id, created_at desc);

-- 2. saju_payments: partial_refunded 상태 + 누적 환불 금액 컬럼 추가
alter table if exists public.saju_payments
  add column if not exists refunded_amount integer not null default 0;

do $$
declare
  c_name text;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'saju_payments'
  ) then
    for c_name in
      select conname
      from pg_constraint
      where conrelid = 'public.saju_payments'::regclass
        and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%status%'
    loop
      execute format('alter table public.saju_payments drop constraint if exists %I', c_name);
    end loop;

    alter table public.saju_payments
      add constraint saju_payments_status_check
      check (status in ('ready', 'paid', 'partial_refunded', 'cancelled', 'refunded', 'failed'));

    alter table public.saju_payments
      drop constraint if exists saju_payments_refunded_amount_check;
    alter table public.saju_payments
      add constraint saju_payments_refunded_amount_check
      check (refunded_amount >= 0);

    -- 기존 전액 환불(refunded/cancelled) 건 백필
    update public.saju_payments
    set refunded_amount = coalesce(amount, 0)
    where status in ('refunded', 'cancelled')
      and refunded_amount = 0;
  end if;
end $$;
