---
id: ARTSV-13
title: 審閱畫面：HTML 未定義的設計變數補預設值
status: Done
assignee: []
created_date: '2026-11-30T17:09:28Z'
updated_date: '2026-11-30T20:37:34Z'
labels:
  - review
dependencies: []
priority: high
type: enhancement
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott 2026-12-01：HTML artifact 用了外部 host 才提供的 CSS 變數（--card、--border、--muted-foreground…）卻沒定義，在審閱畫面框線、色塊、狀態色全消失。選方案 2：由 Artifact Server 補預設值，不改檔案本身。規格：project/spec/review-fallback-tokens-spec.md（UXR-020）。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 只在審閱畫面補，版本原始位元組與原始連結不變
- [x] #2 只補文件用到、沒定義、也沒自帶 fallback 的已知變數；作者定義永遠優先
- [x] #3 UXR-020 單元與瀏覽器測試通過，verify:iteration 通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01 verify:iteration exit 0；UXR-020 單元＋瀏覽器測試通過。等 Scott 確認後合併。

2026-12-01 PR #11 合併（a79d38b），正式版已更新。
<!-- SECTION:NOTES:END -->
