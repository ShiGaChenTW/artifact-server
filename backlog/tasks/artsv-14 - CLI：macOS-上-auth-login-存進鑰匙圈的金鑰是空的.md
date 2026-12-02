---
id: ARTSV-14
title: CLI：macOS 上 auth login 存進鑰匙圈的金鑰是空的
status: Done
assignee: []
created_date: '2026-12-01T05:42:14Z'
updated_date: '2026-12-02T20:15:18Z'
labels:
  - bug
dependencies: []
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On macOS, `artifactserver auth login --api-key-stdin` reports status authenticated, but the keychain entry (service artifactserver.com/cli) holds an empty password. `src/cli/system-credential-store.ts` macOsCredentialStore.write pipes the secret to `security add-generic-password -U -w` on stdin; security reads the password from the tty, not stdin, so a non-tty run stores an empty string. Every later command then fails with 'The saved Artifact Server CLI credential is invalid.' Found 2026-12-01 while switching to team mode; worked around by writing the entry by hand. Fix: pass the secret in a way security accepts without a tty (for example -w <value> or -X hex), and make login read the entry back before reporting authenticated.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Normal: auth login --api-key-stdin on macOS without a tty, then auth status reports authenticated
- [x] #2 Hostile: if the stored secret cannot be read back, login fails instead of reporting authenticated
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
PR #26: macOS write via security -i with -X hex on stdin; login reads the credential back before saving the profile. verify:iteration EXIT=0.
<!-- SECTION:NOTES:END -->
