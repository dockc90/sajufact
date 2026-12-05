-- 달토사주 휴대폰 6자리 OTP 패스워드리스 로그인 & 180일 HttpOnly 세션 지원 마이그레이션
-- 기존 사주 리포트·당근 지갑·결제 내역은 그대로 보존합니다.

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

alter table public.phone_otp_codes enable row level security;
