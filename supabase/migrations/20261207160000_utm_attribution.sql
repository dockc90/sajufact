-- 달토사주(DaltoSaju) 7일 보존 UTM 어트리뷰션 추적 스키마 확장
-- Project Postflow 및 /admin SNS 오가닉 성과(필라별·게시물별 매출) 집계용

-- 1. 그로블 당근 충전 의도/완료 테이블 UTM 컬럼 추가
alter table public.carrot_charge_intents
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text,
  add column if not exists utm_term text;

create index if not exists idx_carrot_charge_intents_utm_created_at
  on public.carrot_charge_intents (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;

create index if not exists idx_carrot_charge_intents_utm_content
  on public.carrot_charge_intents (utm_content)
  where utm_content is not null;

-- 2. 사주 주문 · 리포트 영구 보관 테이블 UTM 컬럼 추가
alter table public.saju_reports
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text;

create index if not exists idx_saju_reports_utm_created_at
  on public.saju_reports (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;

-- 3. 당근 지갑(신규 가입) 테이블 UTM 컬럼 추가
alter table public.saju_wallets
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text;

create index if not exists idx_saju_wallets_utm_created_at
  on public.saju_wallets (utm_source, utm_campaign, created_at desc)
  where utm_source is not null;
