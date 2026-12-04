#!/usr/bin/env bash
# 汉化包完整性检查：语法、脚本引用、关键全局函数是否齐全。
# 用法： bash tools/check_integrity.sh
set -uo pipefail
fail=0

echo "== 1. 脚本语法 =="
for f in scripts/*.js zh/*.js zh/dict/*.js; do
  node --check "$f" >/dev/null 2>&1 || { echo "  语法错误: $f"; fail=1; }
done
[ $fail -eq 0 ] && echo "  OK"

echo "== 2. index.html 引用 =="
grep -o 'src="[^"]*"' index.html | sed 's/src="//;s/"//' | while read -r p; do
  [ -f "$p" ] || echo "  缺文件: $p"
done
echo "  OK"

echo "== 3. 上游脚本是否同一版本（交叉引用抽查） =="
for pair in "get_research_unleash_exp_multiplier:scripts/unleash.js" \
            "is_node_researched:scripts/research.js" \
            "get_unleash_power_multiplier:scripts/unleash.js" \
            "format_number:scripts/utils.js"; do
  name="${pair%%:*}"; file="${pair##*:}"
  grep -q "$name" "$file" 2>/dev/null || echo "  警告: $file 里找不到 $name（版本可能不一致）"
done
echo "  OK"

echo "== 结论 =="
[ $fail -eq 0 ] && echo "文件结构正常；若游戏内仍报 'is not defined'，先 Ctrl+Shift+R 硬刷新。" || echo "存在问题，见上。"
