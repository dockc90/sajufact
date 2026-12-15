-- 달토사주 비공개 후기 게시판 · 홈 별점 슬라이더 · 지인 쿠폰(DALTO2027) 시스템 마이그레이션
-- 1) saju_wallets 무상 프로모션 당근(promo_coins) 분리 및 첫 후기 보상 수령 플래그 추가
alter table if exists public.saju_wallets
  add column if not exists promo_coins integer not null default 0 check (promo_coins >= 0),
  add column if not exists review_reward_claimed boolean not null default false,
  add column if not exists review_reward_claimed_at timestamptz;

-- 2) 비공개 이용자 후기 및 홈 슬라이더 큐레이션 테이블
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

-- 3) 쿠폰 마스터 테이블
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

-- 기본 시드 쿠폰: DALTO2027 (당근 3개 지급, 초기 한도 30명 — 관리자 페이지에서 수량·무제한·ON/OFF 실시간 조절 가능)
insert into public.saju_coupons (code, label, reward_coins, max_uses, used_count, is_active)
values ('DALTO2027', '지인 초대 후기 이벤트 쿠폰', 3, 30, 0, true)
on conflict (code) do nothing;

-- 4) 쿠폰 사용 이력 원장 테이블 (누가 언제 몇 개를 지급받았는지 추적)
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

-- 5) RLS 활성화 및 클라이언트 직접 접근 차단 (서버 service_role 전용)
alter table public.saju_reviews enable row level security;
alter table public.saju_coupons enable row level security;
alter table public.saju_coupon_redemptions enable row level security;

drop policy if exists "deny_public_saju_reviews" on public.saju_reviews;
create policy "deny_public_saju_reviews"
  on public.saju_reviews
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_saju_coupons" on public.saju_coupons;
create policy "deny_public_saju_coupons"
  on public.saju_coupons
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "deny_public_saju_coupon_redemptions" on public.saju_coupon_redemptions;
create policy "deny_public_saju_coupon_redemptions"
  on public.saju_coupon_redemptions
  for all
  to anon, authenticated
  using (false)
  with check (false);

-- 6) 원자적 쿠폰 등록 RPC (FOR UPDATE 행 잠금으로 동시 초과 사용 및 중복 적립 원천 차단)
create or replace function public.redeem_saju_coupon(
  p_code text,
  p_wallet_id text,
  p_phone_digits text,
  p_user_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_coupon public.saju_coupons%rowtype;
  v_wallet public.saju_wallets%rowtype;
  v_already boolean;
  v_now timestamptz := now();
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_code');
  end if;

  select * into v_coupon
  from public.saju_coupons
  where code = v_code
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if not v_coupon.is_active then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;

  if v_coupon.expires_at is not null and v_coupon.expires_at <= v_now then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  select exists (
    select 1
    from public.saju_coupon_redemptions
    where coupon_code = v_code
      and (wallet_id = p_wallet_id or phone_digits = p_phone_digits)
  ) into v_already;

  if v_already then
    return jsonb_build_object('ok', false, 'reason', 'already_redeemed');
  end if;

  if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
    return jsonb_build_object('ok', false, 'reason', 'exhausted');
  end if;

  select * into v_wallet
  from public.saju_wallets
  where wallet_id = p_wallet_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'wallet_not_found');
  end if;

  insert into public.saju_coupon_redemptions (
    coupon_code,
    wallet_id,
    phone_digits,
    user_name,
    credited_coins,
    redeemed_at
  ) values (
    v_code,
    p_wallet_id,
    p_phone_digits,
    coalesce(nullif(btrim(p_user_name), ''), '달토회원'),
    v_coupon.reward_coins,
    v_now
  );

  update public.saju_coupons
  set
    used_count = used_count + 1,
    updated_at = v_now
  where code = v_code;

  update public.saju_wallets
  set
    coins = coalesce(coins, 0) + v_coupon.reward_coins,
    promo_coins = least(coalesce(coins, 0), greatest(0, coalesce(promo_coins, 0))) + v_coupon.reward_coins,
    updated_at = v_now
  where wallet_id = p_wallet_id
  returning * into v_wallet;

  return jsonb_build_object(
    'ok', true,
    'coupon_code', v_code,
    'credited_coins', v_coupon.reward_coins,
    'coins', v_wallet.coins,
    'promo_coins', v_wallet.promo_coins
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already_redeemed');
end;
$$;

-- 7) 원자적 비공개 후기 등록 + 최초 1회 당근 1개 보상 RPC
create or replace function public.submit_saju_review_with_reward(
  p_wallet_id text,
  p_phone_digits text,
  p_author_name text,
  p_public_author text,
  p_rating integer,
  p_service_tag text,
  p_content text,
  p_marketing_agreed boolean,
  p_skip_reward boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.saju_wallets%rowtype;
  v_review public.saju_reviews%rowtype;
  v_has_rewarded_review boolean;
  v_reward integer := 0;
  v_now timestamptz := now();
begin
  select * into v_wallet
  from public.saju_wallets
  where wallet_id = p_wallet_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'wallet_not_found');
  end if;

  select exists (
    select 1
    from public.saju_reviews
    where wallet_id = p_wallet_id
      and reward_coins > 0
  ) into v_has_rewarded_review;

  if not coalesce(p_skip_reward, false)
     and not coalesce(v_wallet.review_reward_claimed, false)
     and not v_has_rewarded_review then
    v_reward := 1;
  end if;

  insert into public.saju_reviews (
    wallet_id,
    phone_digits,
    author_name,
    public_author,
    rating,
    service_tag,
    content,
    marketing_agreed,
    reward_coins,
    is_featured,
    created_at,
    updated_at
  ) values (
    p_wallet_id,
    nullif(btrim(coalesce(p_phone_digits, '')), ''),
    btrim(p_author_name),
    btrim(p_public_author),
    greatest(1, least(5, coalesce(p_rating, 5))),
    coalesce(nullif(btrim(p_service_tag), ''), '종합 사주'),
    btrim(p_content),
    coalesce(p_marketing_agreed, true),
    v_reward,
    false,
    v_now,
    v_now
  ) returning * into v_review;

  if v_reward > 0 then
    update public.saju_wallets
    set
      coins = coalesce(coins, 0) + v_reward,
      promo_coins = least(coalesce(coins, 0), greatest(0, coalesce(promo_coins, 0))) + v_reward,
      review_reward_claimed = true,
      review_reward_claimed_at = v_now,
      updated_at = v_now
    where wallet_id = p_wallet_id
    returning * into v_wallet;
  end if;

  return jsonb_build_object(
    'ok', true,
    'rewarded_coins', v_reward,
    'review', to_jsonb(v_review),
    'coins', v_wallet.coins,
    'promo_coins', v_wallet.promo_coins,
    'review_reward_claimed', coalesce(v_wallet.review_reward_claimed, v_reward > 0 or v_has_rewarded_review)
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'reward_conflict');
end;
$$;

revoke all on function public.redeem_saju_coupon(text, text, text, text) from public, anon, authenticated;
revoke all on function public.submit_saju_review_with_reward(text, text, text, text, integer, text, text, boolean, boolean) from public, anon, authenticated;
