---
id: ARTSV-58
title: Agent 離線時仍可派工（收件匣排隊）
status: Done
assignee: []
created_date: '2026-12-08T13:18:00Z'
updated_date: '2026-12-08T14:38:52Z'
labels:
  - web
  - dispatch
dependencies: []
priority: high
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
現況（UXR-041）：90 秒內沒有已連線 Agent 時，「交給 Agent」被換成「連接 Agent」，收件匣型 Agent（plain MCP，只在呼叫 dispatch_inbox 時算在線）平常都離線，所以留言根本送不出。Server 端不擋離線派工。改成：有已登記 Agent 時，離線也顯示「交給 Agent」、可選離線 Agent 送出，留言串顯示「等 Agent 收件」；完全沒有已登記 Agent 才顯示「連接 Agent」。對應 agent-presence-and-bridge-spec §4.5 mailbox tier 'queued for agent'。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 有已登記但離線的 Agent 時，留言面板（一般與白板模式）顯示「交給 Agent」而非「連接 Agent」
- [x] #2 送出對話框可選離線 Agent，標示離線、送出後成功建立派工
- [x] #3 派給離線 Agent 的留言串顯示等待收件狀態，Agent 呼叫 dispatch_inbox claim 後照常領取
- [x] #4 完全沒有已登記 Agent 時仍顯示「連接 Agent」
- [x] #5 spec 新增 UXR 節與 conformance 條目、瀏覽器測試涵蓋三種狀態，pnpm verify:iteration 全過
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
PR #68 merged (56edc14). Registered offline agents take sends; Connect agent only with zero registered agents. Spec §37/UXR-053, send-all-spec table aligned. verify:iteration green; macOS CI job got no runner (standing rule).
<!-- SECTION:FINAL_SUMMARY:END -->
