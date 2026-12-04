# Primordial Elements 术语表

> 版本：v1.0 / 更新日期：2026-12-05
> 上游：https://github.com/pretorianunit/PrimordialElements @ 19d34a1（2026-12-04）
> 本表是唯一权威。所有分片翻译、字典条目、审校都以此为准；新增词先改本表再改译文。

## 0. 路线

**路线 O（运行时覆盖层）**：不改上游源码，只在 `index.html` 追加 `zh/` 下的脚本。理由见 `docs/汉化方案.md`。

## 1. 绝对保留原文

| 词 | 类型 | 原因 |
|---|---|---|
| Primordial Elements | 游戏名 | 标题保留英文并附中文「原初元素」 |
| HEvipelle / DERPSMITH | 剧情内的专名 | 加载屏伪实体名，保留大写原名 |
| AUTO | 开关标签 | **译作「自动」**（v1.1 起） |
| EXP / exp | 单位 | **译作「经验」**；`exp/sec` → `经验/秒`（v1.1 起不再保留原文） |
| Lv | 等级前缀 | **译作「等级」**，写作 `等级 5`（v1.1 起） |
| e 记数（1.00e3） | 大数格式 | `format_number` 生成，不译 |
| 元素键 fire/water/air/earth | id | 只在**显示层**译为 火/水/风/土 |

## 2. 必译统一表

| 原文 | 译文 | 备注 |
|---|---|---|
| Energy | 能量 | 主货币 |
| Power | 功率 | Power upgrade = 功率升级 |
| ticks/sec | 刻/秒 | tick = 刻；不写「次/秒」 |
| Engine | 引擎 | Focus Engine = 聚焦引擎 |
| Crystal / Crystals | 晶体 | Form A Crystal = 凝结晶体 |
| Crystals cost … | 晶体消耗… | 统一用「消耗」，不用「成本」 |
| Rune / Runes | 符文 | fire/water/air/earth = 火/水/风/土 |
| exp / EXP | 经验 | 数值后缀一律译「经验」，不保留英文 |
| Rune Shard(s) | 符文碎片 | Compress 的产物 |
| Empty Shard(s) | 空符文碎片 | 未附着的碎片 |
| Compress | 压缩 | 第一次重置按钮 |
| Cataclysm | 大灾变 | 第二次重置按钮，全大写 `CATACLYSM` 也译「大灾变」 |
| Alignment | 倾向 | 元素倾向；Fire/Water/Air/Earth alignment = 火/水/风/土倾向 |
| Quintessence | 精粹 | 大灾变产物 |
| Infusion(s) | 灌注 | empower=强化, quicken=加速, expand=扩容, etch=铭刻, recharge=充能, squall=疾风, focus=专注, mound=堆积, prolong=延长 |
| Tribute(s) | 供奉 | 元素核心的长期投入 |
| Elemental Core | 元素核心 | |
| Core Essence | 核心精质 | `core_fill` |
| Unleash | 释放 | |
| Realm Remnant(s) | 界域残迹 | 第三层重置货币 |
| Research | 研究 | |
| Feat(s) | 成就 | 含隐藏成就 |
| Goal(s) | 目标 | 主线引导 |
| Active(s) | 主动 | 主动技能面板 |
| Shard bonus | 碎片加成 | |
| Decrypt / Decrypted | 解密 / 已解密 | 目标与研究的加密显示 |
| Holder | 长按型 | 与 clicker（点击型）对照 |
| hold / holding | 长按 | hover-to-hold = 悬停即长按 |
| upgrade | 升级 | 购买单位 |
| Buy Max | 批量购买 | |
| Save / Export / Import / Hard reset | 存档 / 导出 / 导入 / 彻底重置 | |
| remnant upgrade | 残迹升级 | |

## 3. 标点与排版

- 译文统一用全角冒号 `：`，避免命中 `/^xxx: yyy$/` 兜底模板二次翻译。
- 术语并列用 `、` 不用 `-`。
- 数值与单位之间留半角空格：`+5 能量`、`10 刻/秒`。
- 保留占位符 `${...}`、`%s`、`<br>`、`×`、`+` 的原样与位置。
- 括号：原文半角 `(` `)` 换全角 `（` `）`；纯数字/单位内部不换。
- 游戏内按钮文字尽量 ≤ 原文长度（面板窄），必要时用两字词（压缩、释放、供奉）。

## 4. 审校清单

- [ ] 专名与本表一致
- [ ] 占位符/标签与原文一致（数量与顺序）
- [ ] 无半角冒号导致的模板二次翻译
- [ ] 无单字/虚词词条
- [ ] 字典 key 为去掉首尾空白、内部空白折叠后的英文原串
- [ ] 新词已回写本表
