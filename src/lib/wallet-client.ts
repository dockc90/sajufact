/**
 * 클라이언트(브라우저) 당근 지갑 토큰 & 대기 충전 세션 저장소
 * - 보안 원칙: 4자리 PIN 원문은 절대 localStorage / sessionStorage에 저장하지 않습니다.
 * - 서버가 서명한 X-Wallet-Token과 마스킹된 휴대폰 번호, 대기 중인 그로블 refCode만 저장합니다.
 */

const WALLET_SESSION_KEY = "sajufact_wallet_session_v1";
const PENDING_CHARGE_REF_KEY = "sajufact_pending_charge_ref_v1";

export interface StoredWalletSession {
  walletId: string;
  walletToken: string;
  phoneMasked: string;
  savedAt: string;
}

export interface PendingChargeRef {
  refCode: string;
  packId: string;
  packName: string;
  expectedCoins: number;
  expectedAmount: number;
  createdAt: string;
  returnPath?: string;
}

export function loadWalletSession(): StoredWalletSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WALLET_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWalletSession>;
    if (!parsed.walletId || !parsed.walletToken) return null;
    return {
      walletId: parsed.walletId,
      walletToken: parsed.walletToken,
      phoneMasked: parsed.phoneMasked || "",
      savedAt: parsed.savedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveWalletSession(session: {
  walletId: string;
  walletToken: string;
  phoneMasked?: string;
}): void {
  if (typeof window === "undefined") return;
  if (!session.walletId || !session.walletToken) return;
  try {
    const data: StoredWalletSession = {
      walletId: session.walletId,
      walletToken: session.walletToken,
      phoneMasked: session.phoneMasked || "",
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(WALLET_SESSION_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function clearWalletSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(WALLET_SESSION_KEY);
    window.localStorage.removeItem(PENDING_CHARGE_REF_KEY);
  } catch {
    // ignore
  }
}

export function buildWalletAuthHeaders(
  extra?: Record<string, string>
): Record<string, string> {
  const session = loadWalletSession();
  const headers: Record<string, string> = { ...(extra || {}) };
  if (session?.walletToken) {
    headers["X-Wallet-Token"] = session.walletToken;
  }
  return headers;
}

export function savePendingChargeRef(item: PendingChargeRef): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_CHARGE_REF_KEY, JSON.stringify(item));
  } catch {
    // ignore
  }
}

export function loadPendingChargeRef(): PendingChargeRef | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_CHARGE_REF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingChargeRef>;
    if (!parsed.refCode) return null;
    return {
      refCode: parsed.refCode,
      packId: parsed.packId || "",
      packName: parsed.packName || "",
      expectedCoins: Number(parsed.expectedCoins ?? 0),
      expectedAmount: Number(parsed.expectedAmount ?? 0),
      createdAt: parsed.createdAt || new Date().toISOString(),
      returnPath:
        typeof parsed.returnPath === "string" &&
        parsed.returnPath.startsWith("/") &&
        !parsed.returnPath.startsWith("//")
          ? parsed.returnPath
          : undefined,
    };
  } catch {
    return null;
  }
}

export function clearPendingChargeRef(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_CHARGE_REF_KEY);
  } catch {
    // ignore
  }
}
