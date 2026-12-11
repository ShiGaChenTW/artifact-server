---
id: ARTSV-48
title: 版本比較：逐行差異
status: To Do
assignee: []
created_date: '2026-12-04T17:31:34Z'
labels:
  - review
  - comparison
dependencies: []
priority: medium
ordinal: 97000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
需求來源：home-repo 把 agent 產出的報告集中到 Artifact Server 審閱（~/Developer/home-repo/docs/artifact-rules.md）。Scott 要在 GUI 看新舊版本改了什麼。現況：src/application/compare-artifact.ts 的 changedLineRegion 只算前後相同行之外的一整塊，多處修改會併成一大塊；apps/web/src/review/comparison-preview.tsx 只有左右並排渲染、同步捲動，沒有標出增刪行。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 文字檔比較回傳多段差異（hunk），每段有新增、刪除行與行號，不再只有一整塊
- [ ] #2 版本比較介面有「差異」檢視，標出新增與刪除行，保留現有並排檢視
- [ ] #3 超過 256KB 或二進位檔維持現有的 text_limit_exceeded／binary 回應
- [ ] #4 MCP artifact_diff 與 HTTP API 回傳新的差異格式，相關型別與測試更新
<!-- AC:END -->
