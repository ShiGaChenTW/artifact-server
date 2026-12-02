---
id: ARTSV-31
title: UI：每一頁的頁首都用同一種設計
status: In Progress
assignee: []
created_date: '2026-12-02T21:17:09Z'
updated_date: '2026-12-02T21:37:34Z'
labels:
  - ui
dependencies: []
ordinal: 73000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Scott (2026-12-03): after ARTSV-30 the row under the top bar still differed. Home and Files had a title-and-tabs head on a 24px gutter, Settings centred its content with tabs above a large title block, and Review had a compact 16px tool bar. Every page now uses one page head (same height, gutter, inset rule, title face, the page's only h1); only what it holds differs by function. Spec section 13, UXR-028.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Normal: Review, Home, Files, Projects and a settings page share one page head under the top bar: same top, 24px gutter, height and title face, one h1; settings tabs in the head
- [ ] #2 Hostile: at 390 pixels each of those heads stays under the top bar with its title in view and no sideways scrolling
<!-- AC:END -->
