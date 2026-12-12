import {defineMessages} from "@/i18n/locale";

/**
 * Text for file descriptions (file-descriptions-spec.md §5): the muted second
 * line in file lists, the Review information panel, and the request an agent
 * receives to write or update a description.
 */
export const descriptionText = defineMessages({
  en: {
    stale: "May be outdated",
    trigger: "Info",
    /** The inspector's first tab: the file's short and long description (Q11). */
    tab: "Info",
    openPanel: "Open info panel",
    panel: {
      title: "Info",
      close: "Close info",
      name: "File name",
      short: "Short description",
      long: "Long description",
      written: (version: number | null, author: string, time: string) =>
        `Written for ${version === null ? "an earlier version" : `v${version}`} by ${author}, ${time}`,
      staleNotice: (written: number | null, current: number) =>
        `This description was written for ${written === null ? "an earlier version" : `v${written}`}; the current version is v${current}. It may be outdated.`,
      stillAccurate: "Still accurate",
      askUpdate: "Ask an agent to update",
      empty: "No description yet",
      askDescribe: "Ask an agent to describe",
      writeYourself: "Write it yourself",
      edit: "Edit",
      save: "Save",
      saving: "Saving…",
      saveFailed: "The description was not saved.",
      cancel: "Cancel",
      overLimit: (limit: number) => `Keep it to ${limit} characters or fewer.`,
      versionConflict: "This file has a new version. Reopen the info panel.",
      noAgent: "No agent connected",
      requested: (agent: string) => `Asked ${agent} to write the description`,
      requestFailed: (agent: string) => `The request to ${agent} did not go through.`,
      you: "You",
    },
    request: {
      describe:
        "Please write descriptions for this file: a short description (one line, at most 30 characters) saying what the file is, and a long description (at most 200 characters) saying why it exists and what to look at. Save both with the artifact_set_description tool, then resolve this thread.",
      update:
        "This file's description may no longer fit the current version. Please rewrite the short description (one line, at most 30 characters) and the long description (at most 200 characters), save both with the artifact_set_description tool, then resolve this thread.",
    },
  },
  "zh-TW": {
    stale: "可能過時",
    trigger: "檔案資訊",
    tab: "簡介",
    openPanel: "開啟資訊面板",
    panel: {
      title: "檔案資訊",
      close: "關閉檔案資訊",
      name: "檔名",
      short: "摘要",
      long: "詳述",
      written: (version: number | null, author: string, time: string) =>
        `寫於 ${version === null ? "較早的版本" : `v${version}`}，${author}，${time}`,
      staleNotice: (written: number | null, current: number) =>
        `這段說明寫於 ${written === null ? "較早的版本" : `v${written}`}，目前是 v${current}，可能已過時`,
      stillAccurate: "仍然適用",
      askUpdate: "請 Agent 更新",
      empty: "還沒有說明",
      askDescribe: "請 Agent 補說明",
      writeYourself: "自己寫",
      edit: "編輯",
      save: "儲存",
      saving: "儲存中…",
      saveFailed: "說明沒有儲存。",
      cancel: "取消",
      overLimit: (limit: number) => `最多 ${limit} 字。`,
      versionConflict: "檔案已有新版本，請重新開啟資訊面板",
      noAgent: "沒有連線中的 Agent",
      requested: (agent: string) => `已請 ${agent} 補說明`,
      requestFailed: (agent: string) => `請 ${agent} 補說明沒有送達。`,
      you: "你",
    },
    request: {
      describe:
        "請為這個檔案寫說明：簡短說明（一行，最多 30 字）說它是什麼，詳細說明（最多 200 字）說它為什麼存在、該看哪裡。用 artifact_set_description 工具寫入兩段說明，完成後解決這則留言。",
      update:
        "這個檔案的說明可能已不符合目前的版本。請重寫簡短說明（一行，最多 30 字）與詳細說明（最多 200 字），用 artifact_set_description 工具寫入，完成後解決這則留言。",
    },
  },
});
