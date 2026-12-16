import type {
  AvailabilityState,
  EvidenceStatus,
  PlayerReadiness,
  ScoreMode,
  WishEligibility,
} from "@/types";

export type Lang = "vi" | "en";

export const AVAILABILITY_LABELS: Record<AvailabilityState, { vi: string; en: string }> = {
  AVAILABLE_NOW: { vi: "Đang mở bán", en: "Available Now" },
  EVENT_ACTIVE: { vi: "Sự kiện đang chạy", en: "Event Active" },
  ROTATION_ACTIVE: { vi: "Shop xoay vòng", en: "Rotation Active" },
  CONDITIONAL: { vi: "Cần Quest / Điều kiện", en: "Quest / Gate" },
  SCHEDULED: { vi: "Mở ngày 25/12", en: "Unlocks Dec 25" },
  CONFLICTED: { vi: "Cần kiểm chứng thêm", en: "Conflicted Sources" },
  OWNED_ONLY: { vi: "Độc quyền / Có sẵn", en: "Exclusive / Owned" },
  UNOBTAINABLE: { vi: "Đã ngừng mở", en: "Retired" },
  UNKNOWN: { vi: "Chưa rõ thời hạn", en: "Unknown Window" },
};

export const WISH_LABELS: Record<WishEligibility, { vi: string; en: string }> = {
  CONFIRMED_BLACKLISTED: { vi: "Cấm Wish (Blacklist)", en: "Blacklisted (No Wish)" },
  CONFIRMED_ELIGIBLE: { vi: "Có thể Wish", en: "Wish Eligible" },
  PROBABLE_ELIGIBLE: { vi: "Tiềm năng (Chờ chốt)", en: "Probable Pick" },
  UNKNOWN_NOT_TESTED: { vi: "Chưa xác nhận", en: "Untested" },
};

export const EVIDENCE_LABELS: Record<EvidenceStatus, { vi: string; en: string }> = {
  VERIFIED_PRIMARY: { vi: "Chuẩn Wiki chính thức", en: "Official Wiki Verified" },
  VERIFIED_CROSS_SOURCE: { vi: "Khớp nhiều nguồn", en: "Cross-Source Verified" },
  COMMUNITY_TEST: { vi: "Cộng đồng test", en: "Community Test" },
  UNVERIFIED_COMMUNITY_EST: { vi: "Ước lượng tham khảo", en: "Unverified Guide Est." },
  CONFLICTED: { vi: "Nguồn đang lệch", en: "Conflicted Sources" },
  NOT_APPLICABLE_OR_UNKNOWN: { vi: "Chưa có dữ liệu", en: "Missing Data" },
};

export const READINESS_LABELS: Record<PlayerReadiness, { vi: string; en: string }> = {
  NOT_CHECKED: { vi: "Chưa nhập cấp độ", en: "Not Checked" },
  READY: { vi: "Đủ điều kiện lấy", en: "Ready to Obtain" },
  LEVEL_LOCKED: { vi: "Thiếu Level", en: "Level Locked" },
  QUEST_LOCKED: { vi: "Cần làm Quest", en: "Quest Required" },
  CURRENCY_SHORT: { vi: "Chưa đủ tiền / kẹo", en: "Need More Currency" },
  BESTIARY_LOCKED: { vi: "Cần đủ Bestiary", en: "Bestiary Required" },
};

export const MODE_LABELS: Record<ScoreMode, { vi: string; en: string }> = {
  MANUAL_PC: { vi: "Chơi tay (PC)", en: "Manual PC" },
  MANUAL_MOBILE: { vi: "Chơi tay (Mobile)", en: "Manual Mobile" },
  AFK_PC: { vi: "Treo AFK (PC)", en: "AFK PC" },
  AFK_MOBILE: { vi: "Treo AFK (Mobile)", en: "AFK Mobile" },
  BOSS: { vi: "Săn Boss", en: "Boss Hunt" },
};

export function pickText(lang: Lang, vi: string, en: string): string {
  return lang === "vi" ? vi : en;
}
