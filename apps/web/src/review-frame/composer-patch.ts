import {defineMessages, locale} from "@/i18n/locale";

/**
 * Text and placement for Plannotator's comment composer (`CommentPopover`),
 * which the review frame renders from the vendored `@plannotator/ui` package.
 * `vite.config.ts` rewrites that package's source at build time so its
 * literals read from here and its position function is `composerPosition`;
 * the build fails if the vendored source no longer matches, so an upgrade
 * cannot silently bring the English strings back.
 */
export const composerText = defineMessages({
  en: {
    add: "Add",
    addComment: "Add a comment...",
    addGlobalComment: "Add a global comment...",
    close: "Close",
    collapse: "Collapse",
    comment: "Comment",
    dismiss: "Dismiss comment",
    expand: "Expand",
    globalComment: "Global comment",
    openComment: "Open comment",
    removeTarget: "Remove this target",
    save: "Save",
    scrollBack: "Scroll back to your open comment",
    markerLabel: (number: number, excerpt: string) => excerpt === "" ? `Comment ${number}` : `Comment ${number}: ${excerpt}`,
    occurrence: (index: number, count: number) => `occurrence ${index} of ${count}`,
    pageLandmark: "Artifact under review",
    underHeading: (heading: string) => `under “${heading}”`,
    selectComment: (number: number) => `Select comment ${number}`,
    submit: (keys: string) => `${keys} to save`,
    viewerTitle: (path: string) => `Artifact review: ${path}`,
    waiting: "Waiting for the artifact to load.",
  },
  "zh-TW": {
    add: "新增",
    addComment: "寫下留言…",
    addGlobalComment: "寫下整頁留言…",
    close: "關閉",
    collapse: "縮小",
    comment: "留言",
    dismiss: "放棄這則留言",
    expand: "放大",
    globalComment: "整頁留言",
    openComment: "回到未送出的留言",
    removeTarget: "移除這個對象",
    save: "儲存",
    scrollBack: "捲回你正在寫的留言",
    markerLabel: (number: number, excerpt: string) => excerpt === "" ? `留言 ${number}` : `留言 ${number}：${excerpt}`,
    occurrence: (index: number, count: number) => `第 ${index} 處，共 ${count} 處`,
    pageLandmark: "審閱中的 Artifact",
    underHeading: (heading: string) => `在「${heading}」`,
    selectComment: (number: number) => `選取第 ${number} 則留言`,
    submit: (keys: string) => `${keys} 儲存`,
    viewerTitle: (path: string) => `Artifact 審閱：${path}`,
    waiting: "正在載入 Artifact…",
  },
});

const zhChipLabels = new Map<string, string>([
  ["Article", "文章"],
  ["Button", "按鈕"],
  ["Caption", "圖說"],
  ["Cell", "儲存格"],
  ["Code", "程式碼"],
  ["Element", "元素"],
  ["Figure", "圖"],
  ["Footer", "頁尾"],
  ["Form", "表單"],
  ["Header", "頁首"],
  ["Header cell", "表頭儲存格"],
  ["Heading", "標題"],
  ["Image", "圖片"],
  ["Input", "輸入欄"],
  ["Label", "標籤"],
  ["Link", "連結"],
  ["List", "清單"],
  ["List item", "清單項目"],
  ["Main", "主要內容"],
  ["Navigation", "導覽"],
  ["Paragraph", "段落"],
  ["Quote", "引言"],
  ["Row", "列"],
  ["Section", "區塊"],
  ["Sidebar", "側欄"],
  ["Table", "表格"],
]);

/** A target chip's semantic label ("Paragraph", "List item") in the interface language. */
export function composerChipLabel(label: string | undefined): string {
  const name = label === undefined || label === "" ? "Element" : label;
  return locale === "en" ? name : zhChipLabels.get(name) ?? name;
}

/** The hover chip's English names mapped to the interface language, for the frame's bridge script ("null" in English). */
export function pinpointLabelsJson(): string {
  return locale === "en" ? "null" : JSON.stringify(Object.fromEntries(zhChipLabels));
}

const quoteMarks = /["“”「」]/gu;
const excerptLimit = 50;

/**
 * The composer's header: the quoted passage, cut at 50 characters. The quote
 * marks are ours and always come as a pair; any the passage carried are
 * dropped so a cut never leaves one unmatched.
 */
export function composerHeaderLabel(isGlobal: boolean, contextText: string): string {
  if (isGlobal) return composerText.globalComment;
  const plain = contextText.replace(quoteMarks, "").replace(/\s+/gu, " ").trim();
  if (plain === "") return composerText.comment;
  const cut = Array.from(plain);
  const excerpt = cut.length > excerptLimit ? `${cut.slice(0, excerptLimit).join("")}…` : plain;
  const quoted = locale === "en" ? `“${excerpt}”` : `「${excerpt}」`;
  const cue = selectionCue !== null && selectionCue.text === contextText ? passageCue(selectionCue.context) : "";
  return cue === "" ? quoted : `${quoted} ${cue}`;
}

/** Where a passage sits, for a phrase the page repeats: what the bridge measured when it was selected. */
export interface PassagePlace {
  readonly heading?: string | undefined;
  readonly occurrence?: number | undefined;
  readonly occurrences?: number | undefined;
}

let selectionCue: {readonly context: PassagePlace; readonly text: string} | null = null;

/** The frame records each selection's place, so the composer that opens on it can name it. */
export function rememberSelectionPlace(text: string, context: PassagePlace): void {
  selectionCue = {context, text};
}

/**
 * "第 2 處，共 2 處，在「Risks」": which occurrence a repeated phrase is and the
 * heading it sits under, shown on the composer and the saved card (Q5). A
 * phrase the page has once names only its heading; nothing known, nothing shown.
 */
export function passageCue(place: PassagePlace | undefined): string {
  if (place === undefined) return "";
  const parts: string[] = [];
  if (place.occurrence !== undefined && place.occurrences !== undefined && place.occurrences > 1) {
    parts.push(composerText.occurrence(place.occurrence, place.occurrences));
  }
  if (place.heading !== undefined && place.heading !== "") parts.push(composerText.underHeading(place.heading));
  return parts.join(locale === "en" ? ", " : "，");
}

/** A comment's first words for its marker's label: one line, 40 characters at most (Q7). */
export function commentExcerpt(body: string): string {
  const plain = Array.from(body.replace(/\s+/gu, " ").trim());
  return plain.length > 40 ? `${plain.slice(0, 40).join("")}…` : plain.join("");
}

interface AnchorRect {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly width: number;
}

interface Bounds {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly width: number;
}

interface ComposerPosition {
  readonly flipAbove: boolean;
  readonly left: number;
  readonly maxHeight: number;
  readonly requiresExpanded: boolean;
  readonly top: number;
  readonly width: number;
}

const gap = 8;
const maximumWidth = 384;
/** The least height the composer needs to show its field and Save. */
const comfortableHeight = 280;

/**
 * Where the composer sits against the passage. It prefers the side of the
 * selection, so the lines under it stay readable; with no room beside, above;
 * only with no room either does it open below the selection, as the vendored
 * placement always did.
 */
export function composerPosition(anchorRect: AnchorRect, bounds: Bounds): ComposerPosition {
  const width = Math.min(maximumWidth, bounds.width);
  const spaceBelow = Math.max(0, bounds.bottom - anchorRect.bottom - gap);
  const spaceAbove = Math.max(0, anchorRect.top - bounds.top - gap);
  const spaceRight = bounds.right - anchorRect.right - gap;
  const spaceLeft = anchorRect.left - bounds.left - gap;
  const place = (left: number, top: number, flipAbove: boolean, maxHeight: number): ComposerPosition => ({
    flipAbove,
    left: Math.max(bounds.left, Math.min(left, bounds.right - width)),
    maxHeight,
    requiresExpanded: maxHeight < comfortableHeight,
    top,
    width,
  });
  const beside = spaceRight >= width || spaceLeft >= width;
  if (beside && bounds.bottom - bounds.top >= comfortableHeight) {
    const top = Math.max(bounds.top, Math.min(anchorRect.top, bounds.bottom - comfortableHeight));
    const left = spaceRight >= width ? anchorRect.right + gap : anchorRect.left - gap - width;
    return place(left, top, false, bounds.bottom - top);
  }
  const centred = anchorRect.left + anchorRect.width / 2 - width / 2;
  if (spaceAbove >= comfortableHeight || (spaceAbove > spaceBelow && spaceBelow < comfortableHeight)) {
    return place(centred, anchorRect.top - gap, true, spaceAbove);
  }
  return place(centred, anchorRect.bottom + gap, false, spaceBelow);
}
