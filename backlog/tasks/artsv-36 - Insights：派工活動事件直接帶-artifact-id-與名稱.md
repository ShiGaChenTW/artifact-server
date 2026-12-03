---
id: ARTSV-36
title: Insights：派工活動事件直接帶 artifact id 與名稱
status: Done
assignee: []
created_date: '2026-12-03T01:56:33Z'
updated_date: '2026-12-03T19:41:12Z'
labels:
  - enhancement
dependencies: []
priority: low
ordinal: 85000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ARTSV-34.4（PR #34）為了在首頁活動列顯示派工對象，前端從事件 id 格式 dispatch:<id>:<狀態> 解析派工 id，再從「需要你處理」的資料反查 artifact 名稱。這依賴 id 格式。改成後端在 insights 活動事件直接回 artifactId 與名稱，前端移除反查。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 insights 的派工事件帶 artifactId 與 artifact 名稱，HTTP 測試涵蓋
- [x] #2 前端改用事件欄位，移除 id 解析與反查；UXR-001-B 仍通過
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #52 merged (ab22e13, 2026-12-04). DSH-009: dispatch activity rows carry artifactId and current name of the first bundled thread on a live artifact; trashed or purged gives null (shown as an artifact). Frontend id parsing and attention reverse lookup removed; UXR-001-B passes. Note: artifact.deleted rows still show the deleted name (unchanged).
<!-- SECTION:NOTES:END -->
