#!/usr/bin/env bash
# Proves that two `pnpm verify:helm` runs on one machine do not interfere.
# Runs this checkout and a temporary second worktree at HEAD side by side,
# requires both to exit 0, and then checks that neither run left a kind
# cluster, provider container, volume, image, or run record behind.
set -euo pipefail

artifactserver_repository=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
readonly artifactserver_repository
artifactserver_scratch=$(mktemp -d "${TMPDIR:-/tmp}/artifact-server-helm-parallel.XXXXXX")
readonly artifactserver_scratch
readonly artifactserver_second_worktree="$artifactserver_scratch/worktree"
readonly artifactserver_runs=(node --import tsx "$artifactserver_repository/scripts/helm-lock-status.ts")

cleanup() {
  if [[ -d "$artifactserver_second_worktree" ]]; then
    git -C "$artifactserver_repository" worktree remove --force "$artifactserver_second_worktree" >/dev/null 2>&1 || true
  fi
  case "$artifactserver_scratch" in
    "${TMPDIR:-/tmp}"/artifact-server-helm-parallel.*) rm -rf -- "$artifactserver_scratch" ;;
    *) echo "Refusing to remove unexpected scratch path: $artifactserver_scratch" >&2 ;;
  esac
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ -n "$(git -C "$artifactserver_repository" status --porcelain --untracked-files=no)" ]]; then
  echo "Note: the second worktree runs committed HEAD; this checkout runs its working tree." >&2
fi

git -C "$artifactserver_repository" worktree add --detach "$artifactserver_second_worktree" HEAD >/dev/null
(cd "$artifactserver_second_worktree" && pnpm install --frozen-lockfile --prefer-offline >/dev/null)

readonly artifactserver_first_log="$artifactserver_scratch/first.log"
readonly artifactserver_second_log="$artifactserver_scratch/second.log"
(cd "$artifactserver_repository" && pnpm verify:helm) >"$artifactserver_first_log" 2>&1 &
artifactserver_first_pid=$!
(cd "$artifactserver_second_worktree" && pnpm verify:helm) >"$artifactserver_second_log" 2>&1 &
artifactserver_second_pid=$!

artifactserver_first_status=0
artifactserver_second_status=0
wait "$artifactserver_first_pid" || artifactserver_first_status=$?
wait "$artifactserver_second_pid" || artifactserver_second_status=$?

for artifactserver_log in "$artifactserver_first_log" "$artifactserver_second_log"; do
  echo "===== $(basename "$artifactserver_log") (last 20 lines)"
  tail -n 20 "$artifactserver_log"
done

artifactserver_leftovers=0
for artifactserver_log in "$artifactserver_first_log" "$artifactserver_second_log"; do
  artifactserver_run_id=$(sed -n 's/^Helm integration run \([a-z0-9]*\) .*/\1/p' "$artifactserver_log" | head -n 1)
  if [[ -z "$artifactserver_run_id" ]]; then
    echo "Could not find the run id in $artifactserver_log" >&2
    artifactserver_leftovers=1
    continue
  fi
  artifactserver_cluster="artifact-server-helm-${artifactserver_run_id}"
  artifactserver_remaining=$(
    {
      docker ps --all --format '{{.Names}}' --filter "name=${artifactserver_cluster}"
      docker volume ls --format '{{.Name}}' --filter "name=${artifactserver_cluster}"
      docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -- "-${artifactserver_run_id}\$" || true
    } | sed '/^$/d'
  )
  if [[ -n "$artifactserver_remaining" ]]; then
    echo "Run $artifactserver_run_id left resources behind:" >&2
    echo "$artifactserver_remaining" >&2
    artifactserver_leftovers=1
  else
    echo "Run $artifactserver_run_id: no cluster, container, volume, or image left behind."
  fi
done
echo "===== helm run registry"
"${artifactserver_runs[@]}"
echo "===== kind clusters"
docker ps --all --filter label=io.x-k8s.kind.cluster --format '{{.Label "io.x-k8s.kind.cluster"}}' | sort -u

echo "first exit: $artifactserver_first_status, second exit: $artifactserver_second_status"
if [[ "$artifactserver_first_status" -ne 0 || "$artifactserver_second_status" -ne 0 || "$artifactserver_leftovers" -ne 0 ]]; then
  exit 1
fi
