---
id: ARTSV-30
title: UI：每一頁的頂部列都一樣（登出放進共用頂部列）
status: In Progress
assignee: []
created_date: '2026-12-02T20:30:03Z'
updated_date: '2026-12-02T20:49:18Z'
labels:
  - ui
dependencies: []
ordinal: 72000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott (2026-12-03) asked for every page's top bar to match the Projects page's version, which is the only one that shows Sign out (登出). Home, Files, Trash, Linked folders and Review pass no sign-out, so their top bars end at Settings. Move Sign out into the shared AppTopBar so every page shows the same right-hand controls: language, palette, theme, Settings, Sign out.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Normal: Review, Files, Home and the settings pages all end the top bar with Settings then Sign out, and Sign out from Home ends the session and returns to sign-in
- [ ] #2 Hostile: at 390 pixels the top bar still fits with Sign out on Review and Home, without sideways scrolling
<!-- AC:END -->
