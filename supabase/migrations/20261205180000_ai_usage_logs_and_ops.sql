-- ============================================================
-- 달토사주 (DaltoSaju) AI 사용량·원가 전용 원장 테이블
-- - 미결제 /api/analyze 호출, 1:1 AI 상담(saju_chat), 관리자 재생성,
--   실패·재시도·품질검증 탈락 시도까지 빠짐없이 기록
-- ============================================================

CREATE TABLE IF NOT EXISTS public.saju_ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL,              -- 'analyze' | 'chat' | 'regenerate'
  provider text NOT NULL,               -- 'gemini' | 'deepseek' | 'fallback'
  model text NOT NULL,
  menu text,
  order_code text,
  user_name text,
  attempt integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'success', -- 'success' | 'validation_failed' | 'error'
  prompt_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  thinking_tokens integer NOT NULL DEFAULT 0,
  cached_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  estimated_cost_usd numeric(12, 6) NOT NULL DEFAULT 0,
  estimated_cost_krw numeric(12, 2) NOT NULL DEFAULT 0,
  latency_ms integer,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saju_ai_usage_logs_created_at
  ON public.saju_ai_usage_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saju_ai_usage_logs_operation_created_at
  ON public.saju_ai_usage_logs (operation, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_saju_ai_usage_logs_order_code
  ON public.saju_ai_usage_logs (order_code)
  WHERE order_code IS NOT NULL;

-- 서비스 롤(서버 API) 전용 접근 보호
ALTER TABLE public.saju_ai_usage_logs ENABLE ROW LEVEL SECURITY;
