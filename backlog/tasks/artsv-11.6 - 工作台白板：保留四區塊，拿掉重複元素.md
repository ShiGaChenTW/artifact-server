---
id: ARTSV-11.6
title: 工作台白板：保留四區塊，拿掉重複元素
status: Done
assignee: []
created_date: '2026-11-30T05:24:02Z'
updated_date: '2026-12-04T06:44:16Z'
labels:
  - ui-redesign
dependencies: []
parent_task_id: ARTSV-11
priority: medium
type: task
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-11-30 指示：審閱白板（ARTSV-7）的四個區塊保留，位置不變：畫布控制、文件目錄卡、留言狀態卡、右側留言面板。窄螢幕抽屜、標記連線、縮放與 1040px 可視寬度規則都不改。Scott 2026-11-30 同意的整理（對照圖：~/Documents/-Inbox/2026-11-30_proposal_ui-ux-redesign/b-architecture/9-board-before-after.png）：
- 文件上方從 4 條橫列變 2 條：工具列（隨 ARTSV-11.3）＋白板控制列；底列拿掉。
- 交給 Agent 只留工具列右上一顆；留言面板底部改為「沒有可交給 Agent 的留言／全部標為已解決」。
- 留言數只在「留言狀態」卡出現一次。
- 檔名不常駐：收進版本選單，或點「▸ 脈絡」展開。
- 模式開關只留「閱讀／白板／比較」；標註／互動收進 ⋯。
- Agent 區縮成一行，「連接 Agent」放同一行。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 文件上方只有工具列與白板控制列兩條
- [x] #2 畫面上「交給 Agent」只有一顆、留言數只出現一次、檔名不常駐
- [x] #3 四個區塊位置與既有白板行為測試（ARTSV-7）不變並通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-04：卡片從 feat/artsv-11-workbench-theme 搬進 main。範圍界定：全站頂欄（Artifact Server／審閱／儀表板／檔案）屬 ARTSV-11.2，不在本卡；本卡在白板模式下把文件上方整理成「artifact 工具列＋白板控制列」兩條，拿掉檔名列與底列。配色維持閱讀器，不套工作台配色。

2026-12-04：PR #55 合併（UXR-040）。與卡片差異：main 的標註即白板模式，模式切換為閱讀／標註／比較；全站頂欄不動。critique 24/40 的問題另開 ARTSV-43。
<!-- SECTION:NOTES:END -->
