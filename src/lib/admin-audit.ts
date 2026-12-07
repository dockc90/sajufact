import { after } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/order-db";

export interface AdminAuditEntry {
  action: string;
  actor?: string;
  targetType?: string;
  targetId?: string | null;
  detail?: Record<string, unknown>;
}

export function getRequestClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  return "unknown";
}

async function persistAdminAuditLog(payload: {
  action: string;
  actor: string;
  client_ip: string;
  user_agent: string;
  target_type: string | null;
  target_id: string | null;
  detail: Record<string, unknown> | null;
}): Promise<void> {
  // 표준 출력에도 구조화 로그를 남겨 DB 마이그레이션 이전·장애 시에도 감사 추적 가능
  console.info(
    `[AdminAudit] action=${payload.action} ip=${payload.client_ip} target=${payload.target_type ?? "-"}:${payload.target_id ?? "-"}`
  );

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    await fetch(`${supabaseUrl}/rest/v1/admin_audit_logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch {
    // 감사 로그 DB 오류가 관리자 업무를 중단시키지 않도록 방어 (stdout 로그로 보완)
  }
}

/**
 * 개인정보의 안전성 확보조치 기준 제8조(접속기록 보관 및 점검) 준수용 관리자 감사 로그 기록.
 * Next.js after()를 통해 응답 지연 없이 비동기로 admin_audit_logs에 저장합니다.
 */
export function scheduleAdminAuditLog(
  req: NextRequest,
  entry: AdminAuditEntry
): void {
  const payload = {
    action: entry.action.slice(0, 80),
    actor: (entry.actor || "admin").slice(0, 64),
    client_ip: getRequestClientIp(req),
    user_agent: (req.headers.get("user-agent") || "").slice(0, 240),
    target_type: entry.targetType ? entry.targetType.slice(0, 60) : null,
    target_id: entry.targetId ? String(entry.targetId).slice(0, 120) : null,
    detail: entry.detail ?? null,
  };

  try {
    after(async () => {
      await persistAdminAuditLog(payload);
    });
  } catch {
    void persistAdminAuditLog(payload);
  }
}
