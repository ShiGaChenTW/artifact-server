import {defineMessages} from "../locale.ts";

/** Review's read-only banner over an archived file (ARV-008, archive-spec.md section 10). */
export const archiveBannerText = defineMessages({
  en: {
    label: "Archived file",
    message: "This file is archived and can only be read.",
    unarchive: "Unarchive",
    unarchiving: "Unarchiving…",
    failed: "The file stayed archived.",
  },
  "zh-TW": {
    label: "已歸檔檔案",
    message: "這個檔案已歸檔，只能閱讀。",
    unarchive: "解除歸檔",
    unarchiving: "正在解除歸檔…",
    failed: "檔案仍是已歸檔狀態。",
  },
});
