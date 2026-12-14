export interface AuthAccount {
  maskedEmail: string;
}

export interface AuthMeta {
  account: AuthAccount | null;
  turnstileSiteKey: string | null;
  passwordResetAvailable: boolean;
  accountAvailable: boolean;
}

export type AuthStatus = "loading" | "guest" | "authenticated" | "offline";

export type AuthMode = "login" | "register" | "forgot";

export type AuthActionResult =
  | {
      ok: true;
      account?: AuthAccount | null;
      retryAfter?: number;
    }
  | {
      ok: false;
      error: string;
      code: string;
      retryAfter?: number;
      status?: number;
    };

export const EMAIL_SUGGESTION_DOMAINS = [
  "qq.com",
  "163.com",
  "gmail.com",
  "icloud.com",
] as const;

export const MIN_PASSWORD_LENGTH = 8;

export const ME_FLASH_TOAST_KEY = "stock-news:me-flash-toast";

export function setMeFlashToast(message: string) {
  try {
    sessionStorage.setItem(ME_FLASH_TOAST_KEY, message);
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

export function consumeMeFlashToast(): string | null {
  try {
    const msg = sessionStorage.getItem(ME_FLASH_TOAST_KEY);
    if (msg) sessionStorage.removeItem(ME_FLASH_TOAST_KEY);
    return msg;
  } catch {
    return null;
  }
}
