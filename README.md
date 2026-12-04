# Primordial Elements · 简体中文汉化

上游项目：[pretorianunit/PrimordialElements](https://github.com/pretorianunit/PrimordialElements)
汉化基线：`19d34a1`（2026-12-04，Water rework / Earth late-game rebalance）
本仓库内容：**运行时汉化层**（路线 O，不改游戏逻辑），可直接覆盖到原版目录上使用。

---

## 上游项目（原文说明）

Primordial Elements 是一款元素主题的网页增量游戏（idle / incremental）：为引擎充能、雕刻符文、经历压缩与大灾变、在界域中灌注元素核心并释放精粹。原版是纯静态站点：`index.html` + `scripts/*.js` + `style.css`，直接双击 `index.html` 或用任意静态服务器打开即可游玩。

- 原版仓库：https://github.com/pretorianunit/PrimordialElements
- 原版许可与素材版权归原作者所有；本汉化层仅新增 `zh/` 目录与入口的 7 行 script 引用。

---

## 简体中文汉化

### 用法

1. 直接用浏览器打开 `index.html`（`file://` 亦可），默认即为简体中文。
2. 语言切换：**游戏内「设置」标签页顶部**一行「语言：中文 / English」，点 English 即回到原版英文（逐字一致，可直接对照原文）。
3. 也可用链接参数强制语言：`index.html?lang=zh` / `index.html?lang=en`。
4. 语言偏好存在独立键 `pe_zh_lang`，与游戏存档键 `primordial_elements_*` 完全隔离，切换语言不影响存档与进度。

### 在线游玩（GitHub Pages）

https://linlei0102.github.io/PrimordialElements/

静态站点直接从仓库根目录部署，打开即是简体中文；语言可在游戏内切换。

### 目录

```
index.html                游戏入口（尾部追加 12 行：兼容层 + 汉化层脚本引用）
scripts/ assets/ style.css 游戏本体（上游原样，未改动）
zh/zh-overlay.js          覆盖层引擎：扫描、补翻、语言切换入口
zh/zh-patterns.js         手写规则（含数值兜底）
zh/zh-patterns-merged.js  由译稿模板自动生成的规则（勿手改）
zh/zh-patterns-pre.js     前置规则（纯数字/符号片段）
zh/zh-fragments.js        词组层（渲染后长句兜底）
zh/zh-compat*.js          兼容层（脚本版本不一致时兜底，见验收报告 2.17）
zh/dict/                  词典：01 界面 / 02 通用 / 03 符文 / 04 升级 / 09 合并 / 10 块级 / 11 加载屏 / 99 补丁
zh/draft/                 分片译稿（合并的源文件，可继续补译）
docs/glossary.md          术语表（唯一权威）
docs/汉化方案.md          路线判定、引擎分层、验收门槛
docs/验收报告.md          逐轮验收数据
save/                     残局存档 + 免安装导入页
tools/                    提取、分片、合并、覆盖率审计、残留扫描、跟版 diff
userscript/pe-speedhack.user.js  加速脚本（油猴，不改游戏文件）
```

### 重新生成词典

```bash
python tools/extract_strings.py      # 从仓库根目录的游戏源码提取候选字符串 -> work/strings.json
python tools/make_slices.py          # 置信度过滤 + 按模块分片 -> work/slices/
python tools/merge_draft.py          # zh/draft/*.json -> zh/dict/09-merged-drafts.js + zh-patterns-merged.js
node   tools/audit_coverage.mjs      # 静态覆盖率审计 -> work/coverage.json
```

### 验收（无头浏览器）

```bash
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
"$EDGE" --headless=new --disable-gpu --virtual-time-budget=6000 \
  --dump-dom "file:///<路径>/index.html" > /tmp/zh.html
python tools/leftover.py /tmp/zh.html
```

### 全流程面板扫描（解锁到残局再扫）

首屏扫描只覆盖开局界面。深层面板（符文/元素/残迹/研究树）需要进度才会渲染，用 CDP 驱动真实游戏：

```bash
node tools/scan_panels.mjs     # 点 ACTIVATE → 注入残局状态 → 逐个标签页采集 → work/panel-scan.json
```

脚本自己拉起无头 Edge（每次唯一临时 profile `pe-scan-<时间戳>`），跑完回收自己的进程树。
若中途异常残留，用定向清理脚本（**只杀 `pe-scan-` 的实例，不会动你自己开的浏览器**）：

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File tools/cleanup_scan_edges.ps1
```

> 禁止使用 `taskkill /F /IM msedge.exe` 之类按镜像名批量结束的命令。

### 残局存档（不想从头打就看后期内容）

`save/` 里是一份进度已推到大灾变/灌注阶段的存档，两种用法：

- **免安装**：双击 `save/import.html` → 点「写入存档并进入游戏」。已有存档会先被复制到备份键
  `primordial_elements_save_backup_pezh`，页面里还有「还原我原来的存档」。
- **游戏内**：设置 → Import → 选 `save/endgame-19d34a1.txt`。

细节、存档内容清单与恢复方式见 [save/README.md](save/README.md)。

### 加速脚本（可选，油猴）

`userscript/pe-speedhack.user.js` 劫持运行期的 `run_logic` 与 `now_ms`，把整局时间流速调到 0–500×，面板可拖动。

- 装 Tampermonkey 并打开 **允许访问文件网址**，粘贴脚本即可；`@match` 已覆盖 `file://` 与本地静态服务器。
- 两种倍速：**逻辑倍速**（dt × N）与**全时钟倍速**（冷却/时间锁一起加速，默认开）。
- 存档安全：`encode_save` 输出前把状态时间戳按偏移扣回真实时间轴，`saved_at` 不漂移；离线追赶默认按 1× 结算。
- 验证：`node tools/test_speedhack.mjs`（无头 Edge + CDP，倍速/冻结/时钟/存档完整性 10 项）。

挂钩分析、快捷键、边界与实测数据见 [docs/加速脚本.md](docs/加速脚本.md)。

### 跟版（上游更新后）

```bash
bash tools/upgrade_check.sh          # 拉上游最新版到 upstream/ 并出差异报告
# 报告: work/upstream-diff.md
```

报告会列出：新增字符串里**已覆盖 / 半翻 / 完全未覆盖 / 含插值模板**四类，加上游删掉的字符串和**已失效的词典键**。
补译顺序：未覆盖 → 半翻 → 模板（模板必须进游戏渲染态复验，见上面的面板扫描）。

手工步骤（不用脚本时）：

1. `cd PE && git stash` 或直接重新克隆上游；只保留 `zh/` 与 `index.html` 的 7 行 script 引用。
2. `python tools/extract_strings.py && python tools/make_slices.py` 看新增了哪些 string。
3. 新条目补进 `zh/draft/*.json` 或 `zh/dict/99-patches.js`，重跑 `merge_draft.py`。
4. 重跑上面的无头浏览器扫描，残留回到白名单以内即可发布。

### 已知限制

- 极少数「未解密目标」的原始模板串（含未求值占位符）保持英文，引擎带输出侧守卫，不会把源码翻进界面。
- 公式类长句由「词典 → 模板规则 → 词组层」三级兜底，个别句子可能出现中英混排，持续通过补丁与本表收敛。
- 图像内文字（元素图标、成就贴图）不做处理。
