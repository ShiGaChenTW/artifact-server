import {defineMessages} from "@/i18n/locale";

export const boardCommentsText = defineMessages({
  en: {
    awaiting: "Awaiting you",
    gateLabel: "Comment workflow",
    nothingToSend: "No comments to send to an agent",
    readyToSend: "Open comments are ready to send to an agent",
    resolveAll: "Resolve all open threads",
    resolving: "Resolving threads…",
    send: "Send to agent",
    sendTo: (name: string) => `Send to ${name}`,
  },
  "zh-TW": {
    awaiting: "待你確認",
    gateLabel: "留言派工與確認",
    nothingToSend: "沒有可交給 Agent 的留言",
    readyToSend: "有未解決的留言可以交給 Agent",
    resolveAll: "全部標為已解決",
    resolving: "正在標為已解決…",
    send: "交給 Agent",
    sendTo: (name) => `交給 ${name}`,
  },
});
