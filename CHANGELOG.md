# Changelog

## 1.2.1 — 2027-01-02

同步上游 `pcb-industrial-design` v1.9.0 的 Windows 兼容性修复：`scripts/selftest_v18.py` 的 CLI 子进程统一以 UTF-8 解码并兜底空 `stdout`，修复 Windows 下 `TypeError: argument of type 'NoneType' is not iterable`。内嵌技能继续与上游逐字节一致；DSH bundle 契约、13 个原生工具与 `engines.dsh: ^0.3.0-rc.5` 不变。

## 1.2.0 — 2027-01-02

同步上游技能 `pcb-industrial-design` v1.9.0，并按 DeepSeek Harness 官方 bundle 规范把新增能力注册为原生工具。

### Added

- 内嵌技能 `skill/pcb-industrial-design/` 升级至 **v1.9.0**（70 个文件，17 篇 references / 21 个脚本，逐字节等于上游）：
  - v1.5.0：企业级信号线审查器 `pcb_signal_check.py`；
  - v1.6.0：AD/Cadence/KiCad 统一快照导入 `pcb_import.py`；
  - v1.7.0：真实叠层 ps 级电气时延与 lane-to-clock 到达时间、G3-lite 通道仿真 `si_timing.py`；
  - v1.8.0：多导体 2D 准静态场解与多攻击线串扰 `si_mtl.py`、IBIS + ngspice `si_ibis.py`、Touchstone/TDR `si_rf.py`、误差带基准 `si_baseline.py`、`si_engines.py`；
  - v1.9.0：LTspice 第三引擎（`-b` 批处理 + raw 解析）与内置 / ngspice 47 / LTspice 26.2.1 三引擎互校，`selftest_v18.py` 54 项并修正 SKIP 口径。
- 新增 8 个原生工具（按 DSH `dsh-tools` 强制 JSON Schema 子集，沿用 argv 透传 + UTF-8 + 会话 cwd + `execFile` 不经 shell）：`pcb_signal_check`、`pcb_import`、`si_mtl`、`si_ibis`、`si_rf`、`si_baseline`、`si_engines`、`pcb_selftest`（`suite` 枚举覆盖 7 套自测/门禁）。原生工具总数 5 → **13**。
- `DSH_HOST_NOTE` 同步列出新工具，并注明 LTspice 为免费闭源、只调用本机已安装副本不打包。

### Changed

- `package.json` / README / CHANGELOG / RELEASING / locale 升至 `1.2.0`，`engines.dsh: ^0.3.0-rc.5` 与 `dsh.bundle.patch` 保持不变，仍为 Host-only、无 npm 依赖、无构建/安装期脚本。
- `index.js` 的 `metadata.version` 回退值改为 `1.9.0`；`test/plugin.test.mjs` 断言 13 个工具、v1.9.0 metadata、17 篇 references / 21 个脚本，并实测新增工具 CLI。

### Notes

- 内嵌技能自检：`repo_check.py` 26 项通过（SKILL.md 303 行 / references 17 篇 / scripts 21 个）、`selftest_signal` 69、`selftest_timing` 66、`selftest_engines` 35、`selftest_memory` 37、`selftest_gateway` 40 全过，`selftest_v18` PASS 52 / FAIL 0 / SKIP 2。
- 插件自测 `node --check index.js && node test/plugin.test.mjs`（设 `PCB_TEST_GERBER_DIR`）：9 项通过 / 1 项 SKIP（网关离线）。社区目录条目与 npm 线上版本需在本版本发布后另行同步。

## 1.1.0 — 2026-12-27

同步上游技能 `pcb-industrial-design` v1.4.0，并收敛为纯 DSH 插件仓库。

### Added

- 内嵌技能 `skill/pcb-industrial-design/` 升级至 **v1.4.0**（34 个文件，12 篇 references / 12 个脚本，原文未改一字）：
  - Altium Designer / Cadence Allegro / KiCad：`scripts/pcb_import.py`（IPC-2581 `.cvg` / CSV / JSON → 统一快照 mil）与 `references/11-ad-cadence-adaptation.md`；
  - 信号线稳定性几何预筛：`scripts/pcb_signal_check.py`（3W 串扰、线宽突变、差分 skew、换层过孔 1 mm 内回流孔）与 `references/12-si-detection.md`；
  - 阻抗公式多模型交叉核对：`pcb_calc.py` 新增 `compare` / `stripline`；`references/08` §9 增补 10 条依据；
  - `scripts/selftest_signal.py`（30 项自测）。
- 插件自测新增断言：技能版本来自 frontmatter `metadata.version`（1.4.0）、v1.4.0 新增 references 与 scripts 均随包存在。

### Changed

- `package.json` / README 版本升至 `1.1.0`；`pcb_calc` 工具描述同步 `compare` / `stripline`；原生工具仍为 5 个，社区目录收录 PR 的描述与门禁不受影响。
- `index.js` 的 frontmatter 解析兼容 v1.4.0 的 `metadata.version` 嵌套写法，并回退到 `1.4.0`。
- 仓库定位收敛为纯 DSH 插件：移除案例、验收表与模型验证记录，README 专注安装、工具与安全说明。

### Notes

- 上游技能自检：`repo_check.py` 26 项通过（SKILL.md 251 行 / references 12 篇 / scripts 12 个）；`selftest_gateway.py` 40、`selftest_memory.py` 37、`selftest_signal.py` 30 全过。
- v1.4.0 的真机 AD/Cadence 导出与在线闭环尚未实测；AD/Cadence 只做审计核验、不提供直接改板接口。

## 1.0.0 — 2026-12-25

首个公开版本。

### 新增

- 把 `pcb-industrial-design` v1.3.2（Apache-2.0）随包分发为 DSH 运行时 Skill：`ctx.skills.register(...)`，`resourceBase` 指向包内 `skill/pcb-industrial-design/`。
- 5 个原生工具：`pcb_calc`、`pcb_memory`、`pcb_gerber_check`、`pcb_audit`、`pcb_eda`。使用 `node:child_process.execFile` 启动本机 Python，`-X utf8`，argv 数组不经 shell，cwd 取调用会话工作区。
- 自动探测 Python 3.8+（`config.pythonPath` → `DSH_PCB_PYTHON` → PATH → Windows 常见安装目录）。
- 双语插件元数据（`locale/zh.json`、`locale/en.json`）、原创 `icon.svg` 与 `assets/icon-180.png`。
- `test/plugin.test.mjs` 自包含测试（计算、记忆临时目录、审计合成快照、可选 Gerber/网关检查）。
- DSH 宿主补充说明（解决上游脚本相对路径与 WorkBuddy 日志惯例的宿主差异）。

### 兼容性

- 声明 `engines.dsh: ^0.3.0-rc.5`；在 DSH 0.3.0-rc.5（Windows）实测。
- 依赖：Python 3.8+；`pcb_gerber_check` 额外需要 Pillow。`pcb_eda` 实时能力需要 EasyEDA Pro 4.1.x 的 Run API Gateway（由用户在 EDA 中手动开启）。

### 已知边界

- 只读/写入型 EDA 动作的真实改板闭环未由作者完成公开发布前的全流程验证；改板前必须备份、干跑、获得用户授权并复验。
- `gerber_check.py` 发现缺陷时退出码仍可能为 0；必须阅读输出数字（例如丝印∩开窗必须 0 簇），并使用默认 `scale 50` 像素/毫米。
