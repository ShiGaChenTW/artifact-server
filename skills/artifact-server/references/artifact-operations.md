# Artifact operations

Use the CLI for local files and MCP for server-only work. Both enforce the same Artifact Server permissions. Invoke the installed `artifactserver` program normally. Inside the Artifact Server source checkout, use `pnpm artifactserver` when the installed program is unavailable.

## CLI publication

Inspect the installed command when compatibility is uncertain:

```sh
artifactserver --version
artifactserver publish --help
artifactserver auth status
```

The publish command always returns structured JSON. Do not add a `--json` flag.

### Create an artifact

```sh
artifactserver publish "<path>" --profile "<profile>" --server "<origin>" --project "<project-id>" --name "<name>"
```

Optional creation flags are repeatable `--tag`, `--public`, and `--entry`. Account-required access is the default. Add `--short "<what the file is>"` and `--long "<why it exists and what to look at>"` to write its descriptions with the first version (see [Descriptions](#descriptions)).

### Publish a new version

Obtain `artifact.currentVersionId` with `artifact_get`, then run:

```sh
artifactserver publish "<path>" --profile "<profile>" --server "<origin>" --project "<project-id>" --artifact "<artifact-id>" --expected-version "<current-version-id>"
```

`--short` and `--long` work here too; pass them when the new version changes what the file is for. Omit them to keep the existing text.

The CLI owns local file inspection, symlink policy, media types, SHA-256 hashing, upload planning, transfer retries, and commit verification. Do not reproduce those steps in a skill script.

## MCP reads

- `artifact_capabilities`: inspect limits, sharing modes, project rules, and deployment mode.
- `project_list`: resolve a project when more than one exists.
- `artifact_list`: list artifacts; use `projectId`, exact `tag`, cursor, and bounded limit when relevant.
- `artifact_get`: obtain current metadata, manifest, current version ID, tags, access, `current.links.review` for exact full-screen Review, and `links.artifact` for moving latest in one call.
- `artifact_open`: obtain `reviewUrl` for exact full-screen Review and `browserUrl` for raw immutable content for the current or an exact saved version. Prefer `reviewUrl` for human handoff. Never describe `browserUrl` as Review.
- `artifact_version_list`: list immutable versions newest first.
- `artifact_diff`: compare two exact version IDs.

Prefer `artifact_get` over several discovery calls when the artifact ID is already known.

## MCP writes

Call `artifact_get` immediately before a write to obtain the current version ID. Generate a new opaque idempotency key for the action and reuse it only for an exact retry.

- `artifact_set_visibility`: set `account_required` or `public_link` without changing file bytes.
- `artifact_set_tags`: replace the complete tag set. Preserve existing tags the user did not ask to remove.
- `artifact_restore_version`: make an existing saved version current. This restores an artifact version; it does not restore a server backup. When the user identifies the target relatively, such as "the older of the latest two," run `artifact_version_list` again immediately before the restore and confirm that the chosen version still has that relationship to the current version. An optimistic current-version guard alone does not preserve a relative description.
- `artifact_set_description` and `artifact_confirm_description`: write or confirm an artifact's descriptions; see [Descriptions](#descriptions).
- `artifact_delete`: use only for an explicit request to delete one artifact. Repeat the artifact name, server, and project before the destructive call. This does not delete the installation.

Project creation, rename, archive, or unarchive are ordinary product actions but must be explicit. Use `project_create`, `project_rename`, `project_archive`, or `project_unarchive`. Archiving a project preserves readable history and stops new publication until it is unarchived.

## Descriptions

Each artifact has two optional descriptions. They belong to the artifact, not to a version, and writing them never creates a version.

- **Short**: what the file is, 1–30 characters on one line. It appears under the file name in Home, Files, and project lists, and file search matches it.
- **Long**: why the file exists and what to look at first, 1–200 characters; line breaks are allowed. It appears in Review's information panel.

Write both in the language the user works in. Over-limit text, a line break in the short description, or a control character is refused with `INVALID_DESCRIPTION`; nothing is truncated, so shorten the text and retry. Descriptions exist only where `artifact_capabilities` reports `descriptions.available`; elsewhere a description is refused with `DESCRIPTION_UNAVAILABLE`, so publish without one.

- **New file**: always write both. With the CLI pass `--short` and `--long` to `artifactserver publish`. Over MCP pass `description: {short, long}` to `artifact_commit_upload`. An invalid description refuses the whole publication before anything is committed. If the version commits but saving the description fails, the result carries `descriptionError`; the version is published, so fix the cause and call `artifact_set_description` instead of publishing again.
- **New version**: artifact reads return `description` with `stale: true` once the text was written for an older version. If the text no longer fits, write new text with the publication or with `artifact_set_description`. If it still fits, call `artifact_confirm_description` (CLI: `artifactserver describe <artifact-id> --confirm`).
- **Changing one text**: `artifact_set_description` takes the artifact's current version ID as `expectedCurrentVersionId` and a new idempotency key. Omit a field to keep it; pass `null` to clear it. CLI: `artifactserver describe <artifact-id> --short "<text>" --long "<text>"`, or `--clear-short` / `--clear-long`.
- **Description request**: when a dispatched comment thread asks you to describe a file (the owner pressed 請 Agent 補說明), open the file, write both descriptions with `artifact_set_description`, reply to the thread with what you wrote, then resolve it with `comment_resolve`.

## MCP file upload

Do not use MCP upload tools when the files exist on the user's machine and the CLI is available. The CLI provides the one-step authenticated experience.

Use `artifact_create_upload` and `artifact_commit_upload` only when the current agent environment can actually read the file bytes and execute the returned authenticated HTTP uploads. Call `artifact_capabilities` first. Never place file bytes, base64, or a local path in MCP arguments, and never expose the MCP bearer credential to the model or output.

## Final result

For publication, collect these fields from the structured result:

- server origin;
- project ID;
- artifact ID;
- exact version ID;
- full-screen review link, stable artifact link, and exact-version raw link;
- access setting.

Present the full-screen review link first because it is the primary human link
for viewing and commenting on the exact published version. Present the raw
immutable link second when direct artifact content is useful.

For comparisons, summarize added, removed, renamed, and changed files and link the compared versions. For a mutation, report the new current version ID or confirm that the current immutable version did not change, as appropriate.
