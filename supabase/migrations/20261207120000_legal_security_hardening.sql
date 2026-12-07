-- ============================================================
-- 달토사주 (DaltoSaju) 법적·보안 컴플라이언스 강화 마이그레이션
-- 1) saju_wallets / saju_inquiries 등 모든 개인정보 테이블의 anon/authenticated RLS 정책 일괄 제거
-- 2) carrot_charge_intents에 법적 동의 증빙 보존 컬럼 추가
-- 3) 개인정보 안전성 확보조치 기준 제8조 준수: 관리자 접속기록(admin_audit_logs) 테이블 신설
-- ============================================================

-- 1. saju_inquiries 테이블 누락 방지 (기존 테이블이 있으면 유지)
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

-- 2. carrot_charge_intents 법적 동의 증빙 전용 컬럼 추가 (웹훅 수신 시 덮어쓰기 방지)
alter table if exists public.carrot_charge_intents
  add column if not exists consented_at timestamptz,
  add column if not exists policy_version text,
  add column if not exists consent_snapshot jsonb;

-- 3. 관리자(개인정보취급자) 접속기록 보관 테이블 (개인정보 안전성 확보조치 기준 제8조: 최소 1년 이상 보관)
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

create index if not exists idx_admin_audit_logs_action_created_at
  on public.admin_audit_logs (action, created_at desc);

-- 4. 모든 서비스 테이블 RLS 강제 활성화 + 레거시 anon/authenticated 정책 전량 제거
-- (Next.js 서버 API는 SUPABASE_SERVICE_ROLE_KEY로만 접근하여 RLS를 우회하며, 공개 ANON_KEY 직접 접근은 전면 차단)
do $$
declare
  tbl text;
  pol record;
begin
  foreach tbl in array array[
    'saju_reports',
    'saju_payments',
    'saju_wallets',
    'saju_chat_messages',
    'saju_inquiries',
    'pin_attempts',
    'carrot_charge_intents',
    'groble_webhook_events',
    'phone_otp_codes',
    'saju_ai_usage_logs',
    'admin_audit_logs'
  ]
  loop
    if exists (
      select 1
      from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      execute format('alter table public.%I enable row level security', tbl);

      for pol in
        select policyname
        from pg_policies
        where schemaname = 'public'
          and tablename = tbl
      loop
        execute format('drop policy if exists %I on public.%I', pol.policyname, tbl);
      end loop;
    end if;
  end loop;
end $$;
