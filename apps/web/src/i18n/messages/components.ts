import {joinZh} from "../cjk-spacing.ts";
import {defineMessages} from "../locale.ts";

function commentsWord(count: number): string {
  return count === 1 ? "1 comment" : `${count} comments`;
}

/**
 * Text in shared components: the comment composer, the send-to-agent
 * control and its undo toast, agent presence, the shared screen states
 * (loading, empty, error, forbidden, confirm, undo), and shadcn primitives.
 *
 * Copy pinned by project/spec/send-all-spec.md (`noAgentConnected`,
 * `nothingOpen`, `disconnectedPickAnother`, `queuedFor`, `sendWithNoteMenu`)
 * must stay word for word in English.
 */
export const componentsText = defineMessages({
  en: {
    comments: {
      draft: "Draft",
      discard: "Discard",
      placeholder: "Describe what should change and why.",
      tooLong: (maximum: number, over: number) =>
        `A comment holds at most ${maximum} characters. Remove ${over}.`,
      saving: "Saving…",
    },
    dispatch: {
      state: {
        addressed: "Addressed",
        canceled: "Canceled",
        claimed: "Claimed",
        delivered: "Delivered",
        failed: "Failed",
        queued: "Queued",
      },
      nothingOpen: "Nothing open to send.",
      disconnectedPickAnother: (name: string) => `${name} disconnected — pick another`,
      noAgentConnected: "No agent connected — connect one to send.",
      sending: "Sending…",
      chooseAgentOrNote: "Choose agent or send with a note",
      sendWithNoteMenu: "Send with a note…",
      sendWithNoteTitle: "Send with a note",
      sendWithNoteDescription:
        "The comments in this dispatch leave the Open list once it is queued. Undo can call them back until the agent has completed the dispatch.",
      readingAgents: "Reading connected agents…",
      connectedAgents: "Connected agents",
      registeredAgents: "Agents",
      connected: "Connected",
      notConnected: (lastSeen: string) => `Offline, last seen ${lastSeen} — waits in its inbox until it checks in`,
      offlineInbox: "Offline — waits in its inbox",
      offlineQueues: (name: string) => `${name} is offline — the comments wait in its inbox until it checks in.`,
      noteLabel: "Note for the agent",
      notePlaceholder: "Optional context for the whole bundle.",
      noteTooLong: (maximum: number, over: number) =>
        `A note holds at most ${maximum} characters. Remove ${over}.`,
      cancel: "Cancel",
      sendCount: (count: number) => `Send ${commentsWord(count)}`,
      toast: {
        queuedFor: (name: string) => `Queued for ${name} — it picks this up when it next checks in.`,
        sent: (count: number, name: string) => `Dispatched ${commentsWord(count)} to ${name}.`,
        sentPartially: (count: number, name: string, unsent: number) =>
          `Dispatched ${commentsWord(count)} to ${name}; ${commentsWord(unsent)} could not be dispatched.`,
        undone: (count: number, name: string) => `Canceled the dispatch to ${name}: ${commentsWord(count)} back in Open.`,
        tooLate: (name: string) =>
          `Too late to undo — ${name} already carried this dispatch past the point of canceling.`,
        partlyUndone: (back: number, kept: number, name: string) =>
          `Canceled part of the dispatch to ${name}: ${commentsWord(back)} back in Open, ${kept} could not be called back.`,
        partlyUndoneDelivered: (back: number, kept: number, name: string) =>
          `Canceled part of the dispatch to ${name}: ${commentsWord(back)} back in Open, ${kept} already delivered and could not be called back.`,
        waiting: (count: number) => count === 1 ? "1 more notice waiting: show it" : `${count} more notices waiting: show the next`,
        undo: "Undo",
        undoing: "Undoing…",
        canceled: (count: number, name: string) =>
          `Canceled the dispatch to ${name}: ${commentsWord(count)} back in Open.`,
        canceledClaimed: (count: number, name: string) =>
          `Canceled the dispatch to ${name}: ${commentsWord(count)} back in Open. Dispatch again queues them for the agent anew.`,
        canceledMany: (dispatches: number, count: number, name: string) =>
          `Canceled ${dispatches} dispatches to ${name}: ${commentsWord(count)} back in Open.`,
        canceledManyClaimed: (dispatches: number, count: number, name: string) =>
          `Canceled ${dispatches} dispatches to ${name}: ${commentsWord(count)} back in Open. Dispatch again queues them for the agent anew.`,
        close: "Close notice",
        sendAgain: "Dispatch again",
        sendingAgain: "Dispatching again…",
        resent: (count: number, name: string) => `Dispatched ${commentsWord(count)} to ${name} again.`,
      },
    },
    presence: {
      ring: {
        disconnected: "Disconnected",
        idle: "Idle",
        replying: "Replying",
        working: "Working",
      },
      idleSentence: "Connected and idle — a send reaches it as one message.",
      workingSentence: (when: string) => `Working — took a bundle ${when}.`,
      replyingSentence: "Replying — writing back to the comments it was dispatched.",
      disconnectedSentence: (lastSeen: string) =>
        `Not connected — last seen ${lastSeen}. Restart the agent in its working directory to reconnect.`,
      isReplying: (name: string) => `${name} is replying…`,
      isWorking: (name: string) => `${name} is working…`,
      avatarLabel: (name: string, state: string) => `${name} — ${state}`,
      caption: (name: string, state: string) => `${name}, ${state.toLowerCase()}`,
      moreAgents: (count: number, names: string) => `${count} more: ${names}`,
      agent: "Agent",
      lastSeen: "Last seen",
      workingDirectory: "Working directory",
    },
    ui: {
      close: "Close",
    },
    states: {
      loading: "Loading",
      forbidden: "Permission required",
      artifactChanged: "Artifact changed",
      requestFailed: "Request failed",
      reloadArtifact: "Reload artifact",
      tryAgain: "Try again",
      cancel: "Cancel",
      undo: "Undo",
      undoing: "Undoing…",
      dismiss: "Dismiss",
    },
  },
  "zh-TW": {
    comments: {
      draft: "草稿",
      discard: "捨棄",
      placeholder: "說明要改什麼、為什麼要改。",
      tooLong: (maximum: number, over: number) =>
        `留言最多 ${maximum} 個字元，目前多了 ${over} 個，刪減後再儲存。`,
      saving: "儲存中…",
    },
    dispatch: {
      state: {
        addressed: "已處理",
        canceled: "已取消",
        claimed: "處理中",
        delivered: "處理中",
        failed: "失敗",
        queued: "排隊中",
      },
      nothingOpen: "沒有未解決的留言可以交給 Agent。",
      disconnectedPickAnother: (name: string) => joinZh(name, "已中斷連線，改選其他 Agent"),
      noAgentConnected: "沒有已連線的 Agent，請先連線一個再交給 Agent。",
      sending: "正在交給 Agent…",
      chooseAgentOrNote: "選擇 Agent 或附上備註",
      sendWithNoteMenu: "附上備註交給 Agent…",
      sendWithNoteTitle: "附上備註交給 Agent",
      sendWithNoteDescription:
        "交出之後，這批留言會離開未解決清單。在 Agent 完成這次派工之前，都可以用「復原」收回。",
      readingAgents: "正在讀取已連線的 Agent…",
      connectedAgents: "已連線的 Agent",
      registeredAgents: "Agent",
      connected: "已連線",
      notConnected: (lastSeen: string) => `離線，最後出現於 ${lastSeen}，留言會在收件匣等它收件`,
      offlineInbox: "離線，留言在收件匣等它收件",
      offlineQueues: (name: string) => joinZh(name, "目前離線，留言會在收件匣等它收件。"),
      noteLabel: "給 Agent 的備註",
      notePlaceholder: "選填，給整批留言的補充說明。",
      noteTooLong: (maximum: number, over: number) =>
        `備註最多 ${maximum} 個字元，目前多了 ${over} 個，刪減後再交給 Agent。`,
      cancel: "取消",
      sendCount: (count: number) => `交給 Agent（${count} 則）`,
      toast: {
        queuedFor: (name: string) => joinZh("已排入", name, "的佇列，它下次報到時就會接手。"),
        sent: (count: number, name: string) => joinZh(`已把 ${count} 則留言交給`, name, "。"),
        sentPartially: (count: number, name: string, unsent: number) =>
          joinZh(`已把 ${count} 則留言交給`, name, `，另有 ${unsent} 則沒能交出。`),
        undone: (count: number, name: string) =>
          joinZh("已取消交給", name, `的派工，${count} 則留言回到未解決。`),
        tooLate: (name: string) =>
          joinZh("來不及復原：", name, "已經處理到無法取消的階段。"),
        partlyUndone: (back: number, kept: number, name: string) =>
          joinZh("已取消交給", name, `的部分派工：${back} 則留言回到未解決，${kept} 則沒能撤回。`),
        partlyUndoneDelivered: (back: number, kept: number, name: string) =>
          joinZh("已取消交給", name, `的部分派工：${back} 則留言回到未解決，${kept} 則已送達、無法撤回。`),
        waiting: (count: number) => `還有 ${count} 則通知在排隊，按下顯示下一則`,
        undo: "復原",
        undoing: "正在復原…",
        canceled: (count: number, name: string) =>
          joinZh("已取消交給", name, `的派工，${count} 則留言回到未解決。`),
        canceledClaimed: (count: number, name: string) =>
          joinZh("已取消交給", name, `的派工，${count} 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。`),
        canceledMany: (dispatches: number, count: number, name: string) =>
          joinZh("已取消交給", name, `的 ${dispatches} 次派工，${count} 則留言回到未解決。`),
        canceledManyClaimed: (dispatches: number, count: number, name: string) =>
          joinZh("已取消交給", name, `的 ${dispatches} 次派工，${count} 則留言回到未解決。重新派工會把它們重新排進 Agent 的佇列。`),
        close: "關閉通知",
        sendAgain: "重新派工",
        sendingAgain: "正在重新派工…",
        resent: (count: number, name: string) => joinZh(`已重新把 ${count} 則留言交給`, name, "。"),
      },
    },
    presence: {
      ring: {
        disconnected: "已中斷連線",
        idle: "閒置",
        replying: "回覆中",
        working: "工作中",
      },
      idleSentence: "已連線，目前閒置。送出的內容會以一則訊息送達。",
      workingSentence: (when: string) => `工作中，${when}領取了一批留言。`,
      replyingSentence: "回覆中，正在回覆交給它的標註。",
      disconnectedSentence: (lastSeen: string) =>
        `未連線，最後出現於 ${lastSeen}。在它的工作目錄重新啟動這個 Agent 就能重新連線。`,
      isReplying: (name: string) => `${name} 回覆中…`,
      isWorking: (name: string) => `${name} 工作中…`,
      avatarLabel: (name: string, state: string) => `${name}：${state}`,
      caption: (name: string, state: string) => `${name}，${state}`,
      moreAgents: (count: number, names: string) => `另外 ${count} 個：${names}`,
      agent: "Agent",
      lastSeen: "最後出現",
      workingDirectory: "工作目錄",
    },
    ui: {
      close: "關閉",
    },
    states: {
      loading: "載入中",
      forbidden: "需要權限",
      artifactChanged: "Artifact 已變更",
      requestFailed: "要求失敗",
      reloadArtifact: "重新載入 Artifact",
      tryAgain: "再試一次",
      cancel: "取消",
      undo: "復原",
      undoing: "復原中…",
      dismiss: "關閉",
    },
  },
});
