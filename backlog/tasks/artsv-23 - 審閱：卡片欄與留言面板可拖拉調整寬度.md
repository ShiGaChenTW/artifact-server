---
id: ARTSV-23
title: 審閱：卡片欄與留言面板可拖拉調整寬度
status: Done
assignee: []
created_date: '2026-12-01T17:12:21Z'
updated_date: '2026-12-01T18:16:54Z'
labels:
  - enhancement
dependencies: []
priority: medium
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-02 要求：標註模式白板左側的卡片欄（文件目錄、留言狀態）右緣，以及右側留言面板左緣，要能拖拉調整寬度。做法：共用的分隔把手（role=separator），支援滑鼠拖拉、鍵盤方向鍵、雙擊恢復預設；寬度記在瀏覽器（localStorage，讀寫失敗照常運作）。窄螢幕（≤760px）面板改為覆蓋，不顯示把手。規格 UXR-026。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Normal: 拖拉或用方向鍵可以調整卡片欄與留言面板寬度，重新整理後保留
- [x] #2 Hostile: 寬度限制在最小與最大值之間；儲存值無效或 localStorage 不能用時，回到預設寬度且頁面照常運作；窄螢幕不出現把手
<!-- AC:END -->
