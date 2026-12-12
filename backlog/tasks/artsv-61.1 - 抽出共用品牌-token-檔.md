---
id: ARTSV-61.1
title: 抽出共用品牌 token 檔
status: To Do
assignee: []
created_date: '2026-12-12T12:00:53Z'
labels:
  - design
dependencies: []
parent_task_id: ARTSV-61
priority: medium
ordinal: 125000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
新增 workspace 套件（例如 packages/brand/brand.css），值取自產品 reader 主題的亮暗兩組：主色與 hover、淡色、focus，中性色各階，成功、警告、錯誤、資訊，Geist 與 Geist Mono 字體堆疊（含中文 fallback），圓角 8/6/4px。深色選擇器同時支援產品的 .dark 和官網的 [data-mode=dark]。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 共用檔存在且只放品牌層變數，值和 reader 主題一致
- [ ] #2 兩個 app 都能 import 它，各自的 build 通過
<!-- AC:END -->
