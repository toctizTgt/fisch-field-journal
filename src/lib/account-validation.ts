export const USERNAME_REGEX = /^[A-Za-z0-9_-]{3,24}$/;
export const ASCII_PASSWORD_REGEX = /^[\x21-\x7E]{8,128}$/;

export interface ValidationResult {
  valid: boolean;
  errorCode?:
    | "USERNAME_INVALID"
    | "PASSWORD_TOO_SHORT"
    | "PASSWORD_TOO_LONG"
    | "PASSWORD_WHITESPACE"
    | "PASSWORD_UNICODE_NOT_ALLOWED";
  errorVi?: string;
  errorEn?: string;
}

export interface PasswordChecks {
  minLength: boolean;
  maxLength: boolean;
  noSpaces: boolean;
  asciiOnly: boolean;
  valid: boolean;
}

export interface GuestAccountData {
  savedBuilds?: unknown[];
  completedQuests?: number[];
  ownedWishRods?: string[];
  playerProfile?: {
    level?: number;
    currency?: number;
    peppermints?: number;
  };
  wishPicks?: {
    slot1?: string;
    ticket?: string;
  };
  lang?: "vi" | "en";
}

export interface GuestAccountPublic {
  id: string;
  username: string;
  accountData: GuestAccountData;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

export function validateUsername(raw: string): ValidationResult {
  const trimmed = raw.trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      errorCode: "USERNAME_INVALID",
      errorVi:
        "Tên tài khoản phải dài 3–24 ký tự, chỉ dùng chữ không dấu (A-Z, a-z), số (0-9), '_' hoặc '-' (không dấu cách, không Unicode lạ).",
      errorEn:
        "Username must be 3–24 characters using only ASCII letters, digits, '_' or '-' (no spaces or special Unicode).",
    };
  }
  return { valid: true };
}

export function inspectPassword(raw: string): PasswordChecks {
  const minLength = raw.length >= 8;
  const maxLength = raw.length <= 128;
  const noSpaces = raw.length > 0 && !/\s/.test(raw);
  // Strictly printable ASCII 0x21..0x7E: A-Z, a-z, 0-9, and standard ASCII special symbols only
  let asciiOnly = raw.length > 0 && raw === raw.normalize("NFC");
  if (asciiOnly) {
    for (let i = 0; i < raw.length; i += 1) {
      const code = raw.charCodeAt(i);
      if (code < 0x21 || code > 0x7e) {
        asciiOnly = false;
        break;
      }
    }
  }
  return {
    minLength,
    maxLength,
    noSpaces,
    asciiOnly,
    valid: minLength && maxLength && noSpaces && asciiOnly && ASCII_PASSWORD_REGEX.test(raw),
  };
}

export function validatePassword(raw: string): ValidationResult {
  const checks = inspectPassword(raw);
  if (!checks.minLength) {
    return {
      valid: false,
      errorCode: "PASSWORD_TOO_SHORT",
      errorVi: "Mật khẩu phải từ 8 ký tự trở lên.",
      errorEn: "Password must be at least 8 characters long.",
    };
  }
  if (!checks.maxLength) {
    return {
      valid: false,
      errorCode: "PASSWORD_TOO_LONG",
      errorVi: "Mật khẩu tối đa 128 ký tự.",
      errorEn: "Password must be 128 characters or fewer.",
    };
  }
  if (!checks.noSpaces) {
    return {
      valid: false,
      errorCode: "PASSWORD_WHITESPACE",
      errorVi: "Mật khẩu không được chứa khoảng trắng.",
      errorEn: "Password cannot contain spaces.",
    };
  }
  if (!checks.asciiOnly || !ASCII_PASSWORD_REGEX.test(raw)) {
    return {
      valid: false,
      errorCode: "PASSWORD_UNICODE_NOT_ALLOWED",
      errorVi:
        "Mật khẩu chỉ được dùng chữ không dấu (A-Z, a-z), số (0-9) và ký tự đặc biệt chuẩn (!@#$%...); không dùng chữ có dấu, emoji hay ký tự lạ Unicode.",
      errorEn:
        "Password may only contain standard ASCII letters (A-Z, a-z), digits (0-9), and ASCII symbols; weird Unicode, accents, and emoji are blocked.",
    };
  }
  return { valid: true };
}
