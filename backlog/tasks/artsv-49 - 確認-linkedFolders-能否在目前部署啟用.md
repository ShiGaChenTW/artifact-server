---
id: ARTSV-49
title: 確認 linkedFolders 能否在目前部署啟用
status: To Do
assignee: []
created_date: '2026-12-04T17:31:35Z'
labels:
  - deployment
  - linked-folders
dependencies: []
priority: low
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
需求來源：home-repo 想讓本機報告自動進 Artifact Server。目前部署的 artifact_capabilities 回報 linkedFolders、linkedArtifacts 都是 available:false（deployment.mode = remote）；原始碼有 linked-folders 設定頁、folder_link_* MCP 工具、CLI link 指令。伺服器在 Mac Studio（Tailscale）。要查清楚關閉原因，以及在同一台機器上能否開啟、有什麼限制。
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 寫清楚 linkedFolders／linkedArtifacts 在 remote 部署關閉的原因（附程式位置）
- [ ] #2 說明在 Mac Studio 上開啟需要的設定，或為什麼不能開
- [ ] #3 能開的話，在測試資料夾實測一次連結與自動擷取
<!-- AC:END -->
