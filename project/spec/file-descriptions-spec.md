# File descriptions

**Status:** Implemented (ARTSV-21); DSC-001 through DSC-004 verified on the local deployment, December 2, 2026
**Date:** December 2, 2026
**Owner:** Artifact Server product engineering
**Companion documents:** [File management](./file-management-spec.md), [Agent dispatch](./agent-dispatch-spec.md), [Review refinements](./review-refinements-spec.md), [Conformance ledger](./conformance.yml), prototype `project/prototypes/artifact-server-ui-flow.fig` (screens 1, 10, 13, 14)

## 1. What this adds and why

A file name tells a reader what a file is called, not what it is for. Agents publish many files with similar names (`report.html`, `report-v2.html`), and the owner has to open each one to remember why it exists.

This spec adds two descriptions to each artifact:

| Field | Limit | Shown in |
| --- | --- | --- |
| Short description | 1–30 characters, one line | File lists (Home, Files, Projects), the Review action bar, file search |
| Long description | 1–200 characters, line breaks allowed | The Review information panel only |

Owner decisions (Scott, December 1, 2026):

1. There is no separate "display name". The file name stays the agent's identifier; the description says what the file is for.
2. The agent that publishes a file writes the descriptions when it uploads. The skill tells it to.
3. When a file has no description, or its description is out of date, the owner presses **請 Agent 補說明** and an agent writes it. The server never calls an AI model itself; the request travels through the existing agent dispatch (DSP).

## 2. Model

A description belongs to the artifact, not to a version. Publishing a new version does not copy, clear, or rewrite it.

```ts
/** The descriptions written for one artifact. */
export interface ArtifactDescription {
  readonly artifactId: string;
  readonly short: string | null;        // 1..30 graphemes, NFC, no line breaks or control characters
  readonly long: string | null;         // 1..200 graphemes, NFC, "\n" allowed, no other control characters
  readonly versionId: string;           // the version that was current when the text was written or last confirmed
  readonly authorPrincipalId: string;   // who wrote or confirmed it
  readonly updatedAt: string;
}
```

- Lengths count graphemes after NFC normalization and trimming, the way folder names do. Empty after trimming means "no description" (`null`).
- `short` and `long` are independent; either may be `null`. When both are `null` the record is removed.
- **Out of date:** a description is stale when `versionId` is not the artifact's current version. Readers receive `stale: true`; nothing is changed by the server.
- **Still accurate:** the owner can confirm a stale description. Confirming keeps the text and moves `versionId` to the current version, with the confirming principal as the author.
- Restoring an older version makes that version current again; a description anchored to it stops being stale. No special case.
- Moving an artifact across projects keeps its description. Trashing keeps it; purging removes it.

### Storage

Descriptions follow folders and placement (`file-management-spec.md` §3): a local-only port, `ArtifactDescriptionRepository`, implemented by SQLite in `src/storage/`, and wired only in the local application layer. Deployments without it answer `description-unavailable` and do not advertise the capability in `artifact_capabilities`. Postgres and Cloudflare are out of scope for this slice.

One table, keyed by `(installation_id, artifact_id)`, with the project id, the two texts, a search key for the short description, the anchor version id, the author and the update time. The migration adds the table only; existing data needs no backfill.

## 3. Operations

| Operation | Rule |
| --- | --- |
| Read | Anyone who can list the artifact. Artifact reads (`artifact_get`, the file list, file search, the Review bootstrap) include `description` with `stale`. Public share links and raw content never include it. |
| Write | Requires artifact management (same as rename). Sets either field, both, or clears one with `null`. Guarded by `expectedCurrentVersionId`; a stale guard is refused with the publish-style conflict naming the actual current version. Idempotency key: a replay returns the original result, a reused key with different input fails. The new text is anchored to the current version. |
| Confirm | Same permission and guard. Refused with `description-missing` when there is no description. Moves the anchor to the current version, keeps the text. |
| Publish with description | `artifact_commit_upload`, the HTTP upload commit and `artifactserver publish` accept an optional `description: {short?, long?}`. After the version is committed, the description is written and anchored to the new version. If the description is invalid the whole request is refused before anything is committed. If the description write fails after the commit, the version stays published and the response carries `descriptionError`. |
| Search | File search and the file list search also match the short description, with the same normalization as names. The long description is not searched. |

Invalid text (over the limit, a control character, a line break in the short description) is refused with `invalid-description` and a message naming the limit. Nothing is truncated.

## 4. Surfaces

All four surfaces behave the same (`file-management-spec.md` §6 parity rule).

| Surface | Write | Confirm |
| --- | --- | --- |
| HTTP | `PUT /api/v1/artifacts/:artifactId/description` `{projectId?, expectedCurrentVersionId, idempotencyKey, short, long}` | `POST /api/v1/artifacts/:artifactId/description/confirm` `{projectId?, expectedCurrentVersionId, idempotencyKey}` |
| MCP | `artifact_set_description` (`short`/`long` omitted = unchanged, `null` = clear) | `artifact_confirm_description` |
| CLI | `artifactserver describe <artifact> --short <text> --long <text>` (`--clear-short`, `--clear-long`) | `artifactserver describe <artifact> --confirm` |
| Publish | `description` on commit; `artifactserver publish --short <text> --long <text>` | — |

The bundled skill (`skills/artifact-server/`) tells agents: when you publish a new file, give a short description (what the file is, ≤30 characters) and a long description (why it exists and what to look at, ≤200 characters), written in the language the user works in; when you publish a new version and the description no longer fits, update it; when you receive a description request (§6), write both and resolve the thread.

## 5. Web application

### 5.1 Lists

Home, Files and the project file lists show the short description as a second, muted line under the file name, cut to one line with an ellipsis. A file without one shows nothing (no placeholder). A stale short description carries a small 「可能過時」 mark.

### 5.2 Information panel

The Review action bar gains **資訊** (keyboard `I`, ignored while typing in a field). It opens a right-side panel, in Reading and Annotate alike, and does not reload the preview. The panel shows:

- the file name, the short description and the long description;
- 「寫於 v<number> · <author> · <time>」;
- when stale, a notice 「這段說明寫於 v<n>，目前是 v<m>，可能已過時」 with **仍然適用** (confirm) and **請 Agent 更新**;
- **編輯** for readers who can manage the artifact: two fields with live counters (`12 / 30`, `80 / 200`), save and cancel; an over-limit field disables save and shows the limit;
- when there is no description, the empty state 「還沒有說明」 with **請 Agent 補說明** and **自己寫**.

Readers without management permission see the text and the stale notice, without the buttons. A save that hits the version guard shows 「檔案已有新版本，請重新開啟資訊面板」 and reloads the description.

### 5.3 請 Agent 補說明

The button opens the existing agent picker used to send annotations (`agent-dispatch-spec.md` §9). Choosing an agent creates one comment thread on the current version whose body is a fixed request in the interface language, naming both limits and the tool to call (`artifact_set_description`), and sends it as a one-thread bundle. The panel then shows 「已請 <agent> 補說明」 until the description changes or the dispatch fails; a failed dispatch shows the existing failure state and the thread returns, as DSP specifies.

With no registered agent the button is disabled with the hint 「沒有連線中的 Agent」. This request does not depend on Reading or Annotate: it is not a reader comment, so Reading mode's no-comment rule (UXR-023) does not block it.

## 6. Proposed ledger entries

| ID | Behavior (B) | Failure (F) | Owner |
| --- | --- | --- | --- |
| DSC-001 | Set, change and clear the short and long descriptions over HTTP, MCP and CLI; every artifact read and the file list return them with the author, anchor version and `stale: false`; file search finds an artifact by its short description; no version, content token, comment or link changes. | Over-limit text, a line break in the short description, a control character, a stale `expectedCurrentVersionId`, a principal without management permission, and a reused idempotency key with different input are each refused without a change; a public share link and raw content never expose a description. | artifact-core |
| DSC-002 | Publishing with a description anchors it to the new version; publishing a new version without one keeps the old text and reports `stale: true`; confirming moves the anchor and clears `stale`; restoring the anchored version clears `stale`. | An invalid description on publish refuses the publication before any version is committed; confirming with no description returns `description-missing`; a deployment without the description store answers `description-unavailable` and does not advertise the capability. | artifact-core |
| DSC-003 | Home and Files show the short description under the file name; the Review **資訊** button and `I` open the information panel with both texts, the anchor version and author; editing saves both with live counters; a stale description shows the notice and **仍然適用** clears it. | Over-limit input disables save; a version-guard conflict shows the reload message and keeps the user's text out of the stored record; a reader without management permission sees no edit, confirm or request buttons; `I` typed into a field does not open the panel. | web-application |
| DSC-004 | **請 Agent 補說明** sends one request thread to the chosen registered agent through the dispatch mailbox; when that agent calls `artifact_set_description`, the panel shows the new text. | With no registered agent the button is disabled with its hint; a failed dispatch shows the failure and returns the thread; the server never calls a model. | web-application |

All four entries name the `local` deployment only.

## 7. Non-goals

- Descriptions on folders or projects (ARTSV-18 may add project descriptions separately).
- Postgres and Cloudflare storage.
- Description history or diffs. The latest text, its author and its anchor version are kept; older text is not.
- Machine translation, summarization, or any model call by the server.

## 8. Implementation order

1. Core model, port, application service, SQLite store and migration, HTTP routes, search, artifact reads (DSC-001, DSC-002 server half).
2. MCP tools, publish with description, CLI, skill and docs (DSC-001, DSC-002 surfaces).
3. Web lists and information panel (DSC-003), then the agent request (DSC-004).
