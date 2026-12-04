#!/usr/bin/env bash
# 跟版检查：拉取上游最新版到 upstream/，再跑差异报告。
# 用法： bash tools/upgrade_check.sh [目标目录]
set -euo pipefail
REPO="https://github.com/pretorianunit/PrimordialElements.git"
DEST="${1:-upstream}"
if [ -d "$DEST/.git" ]; then
  git -C "$DEST" fetch --depth 1 origin
  git -C "$DEST" reset --hard FETCH_HEAD
else
  git clone --depth 1 "$REPO" "$DEST"
fi
echo "上游版本: $(git -C "$DEST" log -1 --format='%h %ci %s')"
node tools/upstream_diff.mjs "$DEST"
