# 残局存档（Endgame Save）

> 游戏：Primordial Elements @ `19d34a1`
> 存档格式：`base64(JSON.stringify({version:1, saved_at, player}))`，与游戏自带 Export 完全一致
> 生成时间：2026-12-05

## 文件

| 文件 | 用途 |
|---|---|
| `endgame-19d34a1.txt` | 游戏原生导出格式（base64 文本），可直接用游戏内 设置 → Import 导入 |
| `import.html` | 免安装导入页：双击打开，一键写入并跳进游戏（存档已内联，离线可用） |

## 存档里有什么

- 6 个目标全部解锁并解密（目标面板不再显示密文）
- 四元素符文各 12 级、已揭示效果 8 条；供奉 4 条全开、进度 10/12
- 大灾变 3 次，倾向锁定为「火」；灌注五项各 5 级；精粹 4200、核心精质 95K
- 8 个研究节点全部揭示并解密；8 个成就全部揭示；12 项残迹升级已购
- 元素碎片 火140 / 土110 / 风95 / 水85；空符文碎片 2600；压缩 6 次

（存档在进入游戏后仍会随游玩成长，上面的数字是导入瞬间的状态。）

## 导入方式 A：免安装导入页（推荐）

1. 双击 `import.html`。
2. 页面会显示「当前存档 / 已有备份 / 待写入」三个体积。
3. 点 **「写入存档并进入游戏」**。
   - 若你本来就有存档，它会被复制到备份键 `primordial_elements_save_backup_pezh`（**只备份第一次**，不会被残局存档覆盖）；
   - 然后写入残局存档，并把语言设为中文，随即跳转 `../PE/index.html`。
4. 进游戏后想对照原文：**设置标签页顶部**「English」；切回点「中文」。

## 导入方式 B：游戏内 Import

1. 打开游戏 → 设置 → 点 **Export** 先导出自己的存档（保险）。
2. 点 **Import**，选 `endgame-19d34a1.txt`，确认覆盖。
3. 若弹「浏览器存储不可用」，说明该浏览器禁了 `file://` 的 localStorage，改用：
   ```bash
   cd <项目根目录>
   python -m http.server 8000
   # 浏览器打开 http://localhost:8000/PE/index.html
   ```

## 恢复你自己的存档

- 导入页里点 **「还原我原来的存档」**：把备份键写回存档位并删除备份键。
- 或手动：游戏 设置 → Import → 选你自己导出的 .txt。
- 备份键名：`primordial_elements_save_backup_pezh`（可在浏览器 DevTools → Application → Local Storage 里看到）。

## 安全性

- 只写两个键：`primordial_elements_save`（存档位）、`primordial_elements_save_backup_pezh`（备份位），外加语言键 `pe_zh_lang`。
- 不触碰 `primordial_elements_mouseover_mode` / `..._skip_offline_on_import` / `..._folded_panels` 等设置键（端到端测试已断言）。
- 游戏只有**一个**存档位，没有多槽位；因此采用「先备份再覆盖」而不是「写专用槽位」。

## 自动测试证据（tools/test_import.mjs）

| 断言 | 结果 |
|---|---|
| 预置用户存档 `MII_DUMMY_USER_SAVE`（19 字节） | 导入后备份键 = `MII_DUMMY_USER_SAVE` ✅ |
| 写入后存档体积 | 3700 字节（= 内联 payload）✅ |
| 语言键 | `pe_zh_lang` = `zh` ✅ |
| 无关设置键 `primordial_elements_mouseover_mode` | 仍为 `0`，未被改动 ✅ |
| 跳转与加载 | 落到 `PE/index.html`，能量 4.81T、目标 6 个、大灾变 3、倾向 fire ✅ |
| 中文化 | `document.title` = 「原初元素 Primordial Elements」，正文含中文 ✅ |
| 还原入口 | 备份存在时按钮可用 ✅ |
