# Changelog

## Unreleased — 2026-12-25（参赛交付材料，不改插件功能）

### Added

- `ACCEPTANCE.md`：赛事立项目标 → 交付物 → 验收命令 → 预期结果 → 状态的验收表。
- `VALIDATION.md`：模型验证记录（DeepSeek / DeepSeek-V4.1-Flash @ WorkBuddy；DSH 0.3.0-rc.5 插件自测 7 passed / 1 skip），未验证厂商明确标为待验证。
- `examples/555-breath-led/`：555 呼吸灯（Type-C + TP4056 + TLC555）真实案例——工程压缩包、全层 Gerber、BOM、网表、整改前后 Gerber 核验 JSON、原理图/PCB 截图与复现步骤。
- README 顶部增加参赛声明、统一话题 `#嘉立创EDA AI生态热身赛` 与交付物索引。

### Notes

- `skill/pcb-industrial-design/` 内嵌的 v1.3.2 原文仍未改动。
- 555 案例为技能验证样本，不作为独立参赛作品；本案 LED 为约 8.3 s 周期慢闪，不是平滑呼吸渐变。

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
