# Changelog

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
