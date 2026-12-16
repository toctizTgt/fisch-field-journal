export interface SiteChangelogEntry {
  id: string;
  version: string;
  date: string;
  tag: "audit" | "feature" | "hotfix";
  title: { vi: string; en: string };
  summary: { vi: string; en: string };
  highlights: { vi: string[]; en: string[] };
}

export interface GamePatchEntry {
  version: string;
  releasedUtc: string;
  title: { vi: string; en: string };
  changes: { vi: string; en: string };
  impact: { vi: string; en: string };
  evidenceId: string;
}

export const SITE_CHANGELOG: SiteChangelogEntry[] = [
  {
    id: "r2-wiki-ui-overhaul",
    version: "v2.14.2-r2",
    date: "2026-12-16",
    tag: "audit",
    title: {
      vi: "Sửa lỗi theo Wiki chính thức, chuẩn hóa 2 Wish & làm mới giao diện",
      en: "Official Wiki Fact Audit, 2-Wish Fix & Decluttered Bilingual UI",
    },
    summary: {
      vi: "Đối chiếu toàn bộ dữ liệu với Official Fisch Wiki (fischipedia.org), sửa lỗi dư 1 ô Wish, sửa hàng loạt chỉ số cần/enchant/mutation sai lệch và thiết kế lại giao diện gọn, dễ đọc hơn với lựa chọn Tiếng Việt / Tiếng Anh.",
      en: "Audited the full catalog against Official Fisch Wiki (fischipedia.org), fixed the extra hallucinated Wish slot, corrected rod/enchant/mutation/bait data, added this Update Log, and simplified the UI with an instant VI/EN toggle.",
    },
    highlights: {
      vi: [
        "Wish Planner: Sửa đúng công thức 1 Wish từ sự kiện + 1 Wish Ticket từ Q16 (tổng tối đa 2 slot, bỏ slot Core #2 bị dư). Bổ sung NilCaster và Rose Rend vào danh sách cấm Wish (11 cần).",
        "Dữ liệu 285 Cần câu: Sửa Masterline Rod Luck từ 3350% -> 350%; đổi Auric Rod đúng tên và chỉ số; chuyển Soulseamed Felina sang nhóm Cần Quest; điền 625+ ô chỉ số, giá bán, cấp yêu cầu từ Wiki; thay 85 dòng placeholder ẩn bằng 85 cần lịch sử thật từ bảng Wiki.",
        "Enchant & Mutation: Sửa tên Steady Crown, mở số liệu thật cho Twisted (+30% Progress Speed, -0.1 Control), Crested (-15% tốc độ cá), Wise (1.2x XP), Overclocked (+5% FPS), bổ sung đủ 10 Limited Pillar Affixes; điền đủ 24 Priority và sửa 12 phiên bản ra mắt của Mutation.",
        "Build Lab & Santa Quest: Sửa Snail Bait (-20% Lure, +0.1 Control), Northstar Bait (+40% Lure, Priority 1), Hollyfrost Serpent (52,361.1 C$), Northstar Shark (32,550 kg max), và sửa đủ 17 phần thưởng chuỗi quest Santa (Q4 Snowglobe, Q7 Tinsel Timberlands, Q8 Northstar Relic...).",
        "Tài khoản Guest & Database: Thêm trang /account tạo tài khoản Guest chỉ cần Tên + Mật khẩu (không trùng tên, mật khẩu ≥8 ký tự ASCII chuẩn, chặn Unicode lạ), lưu dữ liệu vào SQLite/PostgreSQL và tự động xóa sau 30 ngày không hoạt động.",
        "Giao diện mới: Chuyển mã kỹ thuật khó hiểu sang nhãn tiếng Việt/Anh thân thiện, thu gọn 13 bộ lọc thành bộ lọc nhanh + nâng cao, thêm trang Nhật ký Update.",
      ],
      en: [
        "Wish Planner: Fixed slot math to 1 Event Wish + 1 Quest Wish Ticket (2 total slots max; removed phantom Core Slot #2). Added NilCaster and Rose Rend to the 11-rod Wish Blacklist.",
        "285-Rod Catalog: Fixed Masterline Rod Luck (3350% -> 350%), cleaned Auric Rod markup & stats, reclassified Soulseamed Felina as CONDITIONAL UMV Quest, filled 625+ missing base stats/prices/levels from Wiki Table 17, and replaced all 85 archive placeholders with real retired Wiki rods.",
        "Enchants & Mutations: Updated Steady -> Steady Crown, published verified numbers for Twisted (+30% PS, -0.1 Control), Crested (-15% Fish Speed), Wise (1.2x XP), Overclocked (+5% FPS), Tropical/Grim/Spooky/Beached/Peppermint/Northstar, added 10 real Limited Pillar Affixes, and fixed 24 mutation priorities + 12 release versions.",
        "Build Lab & Santa Quests: Corrected Snail Bait (-20% Lure, +0.1 Control), Northstar Bait (+40% Lure, Priority 1), Hollyfrost Serpent (52,361.1 C$), Northstar Shark (32,550 kg), Northstar Borealis weather mutations, and exact Santa Q1–Q17 objectives/rewards.",
        "Guest Accounts & Database: Added /account for username + password guest registration (unique names, 8+ ASCII-only password blocking weird Unicode), persisted in SQLite/PostgreSQL with automatic 30-day inactivity purge.",
        "UI Overhaul: Added VI / EN language switch, replaced raw enum tokens with plain-language badges, collapsed secondary stat filters, and added this Update Log.",
      ],
    },
  },
  {
    id: "r1-initial-freeze",
    version: "v2.14.2-r1",
    date: "2026-12-15",
    tag: "feature",
    title: {
      vi: "Khởi tạo Sổ Tay Fisch v2.14.2 (Fischmas 3)",
      en: "Initial Harbor Field Journal Snapshot (v2.14.2)",
    },
    summary: {
      vi: "Đóng băng dữ liệu ban đầu gồm 285 cần câu, bộ lọc 13 tiêu chí, Build Lab kiểm tra giới hạn Control/Weight và công cụ kiểm chứng 11 quy tắc QA.",
      en: "Initial snapshot release with 285 documented rods, Build Lab compatibility engine, Rankings OMI matrix, and 11-rule automated data audit.",
    },
    highlights: {
      vi: [
        "Tích hợp mô hình kinh tế Outcome-Tree tránh tính trùng xác suất Mutation.",
        "Lưu trữ 8 tranh chấp nguồn tin (CF-01 đến CF-08) và 45 cần câu mốc kiểm chuẩn.",
      ],
      en: [
        "Implemented non-double-counting Outcome-Tree economy math.",
        "Tracked 8 cross-source conflicts (CF-01 to CF-08) and 45 baseline anchor rods.",
      ],
    },
  },
];

export const GAME_PATCH_LOG: GamePatchEntry[] = [
  {
    version: "v2.14.2",
    releasedUtc: "2026-12-13 07:30 UTC",
    title: {
      vi: "Hotfix cân bằng Fischmas 3 & giới hạn Max Kg boss",
      en: "Fischmas 3 Hotfix: Max Kg Boss Fix & Economy Rebalance",
    },
    changes: {
      vi: "Thêm Penguin Pete Of The North The Third; giảm tỉ lệ rơi Northstar Bait trong Northstar Present (2.03% -> 1.07%; 2-6x -> 1-4x); tăng gấp đôi giá Northstar Borealis Totem (7,500 -> 15,000 Peppermints); giảm 99.5% tỉ lệ kéo Hail Husky; sửa lỗi Krampus Kraken & Hollyfrost Serpent bỏ qua giới hạn Max Kg của cần.",
      en: "Added Penguin Pete Of The North The Third; nerfed Northstar Bait drop from Northstar Present (2.03% -> 1.07%; 2-6x -> 1-4x); doubled Northstar Borealis Totem cost (7,500 -> 15,000 Peppermints); reduced Hail Husky pull rate by 99.5%; fixed Krampus Kraken & Hollyfrost Serpent ignoring rod Max Kg limits.",
    },
    impact: {
      vi: "Chi phí farm Northstar Bait & Borealis cao hơn; các cần Max Kg thấp (Snowman Rod 8,000 kg, Cookie Caster 200 kg) không còn câu được Krampus Kraken.",
      en: "Higher Borealis weather & Northstar Bait costs; low Max Kg rods (Snowman Rod 8,000 kg, Cookie Caster 200 kg) can no longer catch Krampus Kraken (avg 25,000 kg).",
    },
    evidenceId: "EV-WIKI-214",
  },
  {
    version: "v2.14.1.3",
    releasedUtc: "2026-12-12 UTC",
    title: {
      vi: "Mở rộng sức chứa nội thất Personal Aquarium",
      en: "Personal Aquarium Furniture Capacity Buff",
    },
    changes: {
      vi: "Bản vá nóng nâng giới hạn chứa đồ nội thất trong Personal Aquarium từ 50 -> 150.",
      en: "Livepatch expanding Personal Aquarium furniture storage capacity (50 -> 150).",
    },
    impact: {
      vi: "Không ảnh hưởng chỉ số hoặc điều kiện mở khóa cần câu.",
      en: "No changes to fishing rod stats or availability.",
    },
    evidenceId: "EV-WIKI-214",
  },
  {
    version: "v2.14.0",
    releasedUtc: "2026-12-12 17:00 UTC",
    title: {
      vi: "Ra mắt sự kiện Fischmas 3 (12/12/2026 – 09/01/2027)",
      en: "Fischmas 3 Event Launch (12 Dec 2026 – 09 Jan 2027)",
    },
    changes: {
      vi: "Mở Fischmas 3 với 7 cần câu giới hạn (Candy Cane-Clobber, Cookie Caster, Krampus-Kutter, Milk Rod, Northstar Line, Santa's Wishkeeper, Snowman Rod), 3 vũ khí không phải cần (2 Harpoon Gun + 1 Spear), 14 mutation, 3 relic (Holiday, Ribboned, Northstar), tiền tệ Peppermints, 47 loài cá và chuỗi 17 quest Santa kèm Wish Ticket.",
      en: "Launched Fischmas 3: 7 limited rods (Candy Cane-Clobber, Cookie Caster, Krampus-Kutter, Milk Rod, Northstar Line, Santa's Wishkeeper, Snowman Rod), 3 non-rod weapons, 14 mutations, 3 relics (Holiday, Ribboned, Northstar), Peppermints currency, 47 fish, and Wish Ticket.",
    },
    impact: {
      vi: "Đóng khóa vĩnh viễn Black Fairy, D.R.E.D. và Oppressor (UMV).",
      en: "Closed obtainability (retired) for Black Fairy, D.R.E.D., and Oppressor.",
    },
    evidenceId: "EV-WIKI-214",
  },
  {
    version: "v2.13.0",
    releasedUtc: "2026-12-05 UTC",
    title: {
      vi: "Sự kiện Live Concert 2hollis & đếm ngược Northstar",
      en: "2hollis Live Concert & Northstar Countdown Quests",
    },
    changes: {
      vi: "Mở sự kiện 2hollis Live Concert và chuỗi nhiệm vụ đếm ngược Northstar Crash / Retrieval.",
      en: "2hollis Live Concert event and Northstar Crash / Retrieval countdown quests.",
    },
    impact: {
      vi: "Thêm skin Hook of the Lamb cho cần Oppressor.",
      en: "Added Hook of the Lamb skin for Oppressor.",
    },
    evidenceId: "EV-WIKI-212",
  },
  {
    version: "v2.12.1",
    releasedUtc: "2026-12-01 17:00 UTC",
    title: {
      vi: "Mở Advent Calendar (01–31/12) & kết thúc Fischgiving 3",
      en: "Advent Calendar (Dec 1–31) & End of Fischgiving 3",
    },
    changes: {
      vi: "Mở Advent Calendar tại Moosewood (Tom Elf) thêm Nutcracker Caster (Ngày 5), Gift Rod (Ngày 25), 4 loại mồi lễ hội và 4 mutation (Gifted, Holly, Northstar, Nutty); ngừng bán Turkey-Leg Line.",
      en: "Opened Advent Calendar at Moosewood (Tom Elf) adding Nutcracker Caster (Day 5), Gift Rod (Day 25), 4 festive baits, and 4 mutations (Gifted, Holly, Northstar, Nutty); retired Turkey-Leg Line.",
    },
    impact: {
      vi: "Làm rõ bản v2.12.1 là Advent Calendar, tách biệt với Fischmas 3 ở v2.14.0.",
      en: "Clarifies CF-03: v2.12.1 was Advent Calendar, whereas Fischmas 3 arrived in v2.14.0.",
    },
    evidenceId: "EV-WIKI-212",
  },
  {
    version: "v2.12.0",
    releasedUtc: "2026-11-28 17:00 UTC",
    title: {
      vi: "Black Fairy Mastery, nerf Control & đếm ngược đóng UMV",
      en: "Black Fairy Mastery, Control Nerf & UMV Timers",
    },
    changes: {
      vi: "Thêm Rod Mastery cho Black Fairy & Record Breaker; nerf Control của Black Fairy 0.18 -> 0.08; đặt đếm ngược 21 ngày cho Felina (~19/12) và 15 ngày cho 6 NPC ở UMV.",
      en: "Added Rod Mastery for Black Fairy & Record Breaker; nerfed Black Fairy Control 0.18 -> 0.08; added 21-day timer on Felina and 15-day timer on 6 UMV NPCs.",
    },
    impact: {
      vi: "Cập nhật mức Control 0.08 cho Black Fairy và dự báo lịch đóng của nhóm UMV.",
      en: "Confirmed Black Fairy 0.08 Control and scheduled Dec 12–13 UMV retirements.",
    },
    evidenceId: "EV-WIKI-212",
  },
];
