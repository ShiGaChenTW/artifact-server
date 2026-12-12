import {defineMessages} from "@/i18n/locale";

/**
 * Text added by the design critique: the one inspector, the catalog's review
 * marker and filter, the A and U shortcuts, and the tooltips on controls that
 * had none.
 */
export const critiqueText = defineMessages({
  en: {
    addPageComment: "Add a page comment",
    inspectorTitle: "Info and versions",
    infoTabs: "Artifact panels",
    sendTooltip: "Hand the open comments to your agent",
    reloadObject: "Reload artifact",
    reloadTitle: "Reload this artifact's comments and versions",
    shortcutsTooltip: "Keyboard shortcuts (?)",
    needsReviewFilter: "Needs review",
    needsReviewHint: "A version you have not opened, or an unresolved comment",
    newVersion: "New version",
    unread: "Unread",
    openComments: (count: number) => `${count} to resolve`,
    modeShortcut: "Switch between Reading and Annotate",
    nextReviewShortcut: "Go to the next artifact that needs review",
    nextReviewCommand: "Next artifact that needs review",
    nextReviewTitle: "Next artifact that needs review (U)",
    noneToReview: "Nothing else needs review",
    toggleModeTitle: (label: string) => label,
  },
  "zh-TW": {
    addPageComment: "新增整頁留言",
    inspectorTitle: "檔案資訊",
    infoTabs: "Artifact 面板",
    sendTooltip: "把還沒交出去的留言交給 Agent",
    reloadObject: "重新載入 Artifact",
    reloadTitle: "重新載入這個 Artifact 的留言與版本",
    shortcutsTooltip: "鍵盤快捷鍵（?）",
    needsReviewFilter: "待審閱",
    needsReviewHint: "有還沒打開的新版本，或還沒解決的留言",
    newVersion: "新版本",
    unread: "未讀",
    openComments: (count) => `${count} 則待處理`,
    modeShortcut: "切換閱讀與標註",
    nextReviewShortcut: "跳到下一個待審閱的 Artifact",
    nextReviewCommand: "下一個待審閱的 Artifact",
    nextReviewTitle: "下一個待審閱的 Artifact（U）",
    noneToReview: "沒有其他待審閱的 Artifact",
    toggleModeTitle: (label) => label,
  },
});
