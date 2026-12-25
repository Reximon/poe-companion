#!/usr/bin/env bash
# Vigila origin/master y reconstruye el contenedor de la web cuando hay commits nuevos.
set -uo pipefail

cd "${DEPLOY_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}" || exit 1

BRANCH="${DEPLOY_BRANCH:-master}"
INTERVAL="${DEPLOY_POLL_INTERVAL:-10}"
RETRY_AFTER="${DEPLOY_RETRY_AFTER:-300}"
HEALTH_TIMEOUT="${DEPLOY_HEALTH_TIMEOUT:-90}"

log() { echo "[deploy $(date -u +%H:%M:%S)] $*"; }

git config --global --add safe.directory "$PWD" 2>/dev/null || true

deployed=$(git rev-parse HEAD)
failed_sha=""
failed_at=0
log "watching origin/$BRANCH; deployed ${deployed:0:7}"

while true; do
  remote=$(git ls-remote origin "refs/heads/$BRANCH" 2>/dev/null | cut -f1)
  if [ -z "$remote" ]; then
    log "origin unreachable; retrying in ${INTERVAL}s"
    sleep "$INTERVAL"
    continue
  fi
  if [ "$remote" != "$deployed" ]; then
    now=$(date +%s)
    if [ "$remote" = "$failed_sha" ] && [ $((now - failed_at)) -lt "$RETRY_AFTER" ]; then
      sleep "$INTERVAL"
      continue
    fi
    log "new commit ${remote:0:7}; deploying"
    prev=$(git rev-parse HEAD)
    if git fetch --quiet origin "$BRANCH" && git reset --hard --quiet "$remote"; then
      if docker compose up -d --build --wait --wait-timeout "$HEALTH_TIMEOUT" >/tmp/deploy-build.log 2>&1; then
        deployed="$remote"
        failed_sha=""
        log "deployed ${remote:0:7}: $(git log -1 --format=%s)"
      else
        log "deploy FAILED for ${remote:0:7}; last lines:"
        tail -n 5 /tmp/deploy-build.log | sed 's/^/    /'
        log "rolling back to ${prev:0:7}"
        git reset --hard --quiet "$prev"
        docker compose up -d --build --wait --wait-timeout "$HEALTH_TIMEOUT" >/tmp/deploy-build.log 2>&1 || log "rollback rebuild failed; check 'docker ps'"
        failed_sha="$remote"
        failed_at="$now"
      fi
    else
      log "git fetch/reset failed for ${remote:0:7}"
      git reset --hard --quiet "$prev" 2>/dev/null || true
    fi
  fi
  sleep "$INTERVAL"
done
