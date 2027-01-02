import type { SourcePack } from "../types";

/** Vietnamese-language source pack (verified working RSS endpoints). */
export const vnPack: SourcePack = {
  region: "VN",
  language: "vi",
  sources: [
    { id: "vnexpress", name: "VnExpress", url: "https://vnexpress.net/rss/tin-moi-nhat.rss" },
    { id: "tuoitre", name: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/tin-moi-nhat.rss" },
    { id: "dantri", name: "Dân Trí", url: "https://dantri.com.vn/rss/home.rss" },
    { id: "thanhnien", name: "Thanh Niên", url: "https://thanhnien.vn/rss/home.rss" },
    { id: "tienphong", name: "Tiền Phong", url: "https://tienphong.vn/rss/home.rss" },
    { id: "vietnamnet", name: "VietnamNet", url: "https://vietnamnet.vn/rss/thoi-su.rss" },
  ],
};
