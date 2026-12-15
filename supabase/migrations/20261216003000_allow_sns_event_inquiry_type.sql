-- ============================================================
-- 달토사주 (DaltoSaju) 인스타 스토리 SNS 인증 문의 유형(sns_event) 허용 마이그레이션
-- 기존 saju_inquiries_type_check 제약이 error/feedback/review/refund만 허용하는
-- 환경에서도 sns_event 유형을 직접 저장할 수 있도록 제약을 갱신합니다.
-- ============================================================

alter table if exists public.saju_inquiries
  drop constraint if exists saju_inquiries_type_check;

alter table if exists public.saju_inquiries
  add constraint saju_inquiries_type_check
  check (type in ('error', 'feedback', 'review', 'refund', 'sns_event'));
