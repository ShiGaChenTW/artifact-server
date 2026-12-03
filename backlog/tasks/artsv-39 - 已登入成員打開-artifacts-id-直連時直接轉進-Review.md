---
id: ARTSV-39
title: 已登入成員打開 /artifacts/<id> 直連時直接轉進 Review
status: In Progress
assignee: []
created_date: '2026-12-03T06:23:52Z'
updated_date: '2026-12-03T15:27:55Z'
labels:
  - web
dependencies: []
priority: low
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
2026-12-03 從 ARTSV-34.7（B6）轉來。現在 /artifacts/<id> 不看登入狀態，私人 Artifact 對瀏覽器一律顯示無權限頁，已登入且有權限的成員也要再按「登入並開啟」。改成：有有效瀏覽器 session 且有讀取權時直接 302 到該 Artifact 的 Review。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 已登入且有權限的成員打開直連直接進 Review
- [ ] #2 沒有權限或未登入仍看到無權限頁，API 請求行為不變
<!-- AC:END -->
