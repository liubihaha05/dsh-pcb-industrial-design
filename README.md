# dsh-pcb-industrial-design

把 `pcb-industrial-design` v1.4.0（PCB 工业级设计与评审技能）封装成 DeepSeek Harness（DSH）的 **Host-only 插件包**：技能本身随包分发，并把 5 个本地 Python 脚本注册成原生工具。v1.4.0 内嵌技能新增 Altium Designer / Cadence Allegro / KiCad 的 IPC-2581/CSV/JSON 统一快照导入、信号线稳定性几何预筛与阻抗多模型交叉核对（12 篇 references / 12 个脚本，均随包提供）。安装后即可在 DSH 会话中直接使用，无需额外配置宿主技能目录。

- 插件版本：`1.1.0`；`engines.dsh: ^0.3.0-rc.5`（在 DSH `0.3.0-rc.5` 上实测）。
- 无 Client/Web 界面、无 npm 依赖、无构建步骤、无安装期脚本；只依赖 Node 内置模块与本机 Python。
- 上游技能 `v1.4.0`（Apache-2.0）原文保留在 `skill/pcb-industrial-design/`，未改一字；注册给模型的正文末尾追加了一段“DSH 宿主补充说明”。
- 许可证：Apache-2.0（上游 `LICENSE` / `NOTICE.md` 随包保留）。

## 安装

### 从 npm 安装（发布后推荐）

```sh
dsh plugin --profile <你的profile> add dsh-pcb-industrial-design
# 刚发布 24 小时内的版本请写明确版本号（pnpm 发布等待期）：
dsh plugin --profile <你的profile> add dsh-pcb-industrial-design@1.1.0
```

也可以在 DSH Desktop 的「插件」页搜索/安装；收录进社区目录后可在 `dshmarket` 或官方 Discover 索引里一键安装。

### 从源码 / 本地目录安装

```sh
git clone https://github.com/liubihaha05/dsh-pcb-industrial-design.git
cd dsh-pcb-industrial-design
dsh plugin --profile <你的profile> add .
```

或在 DSH Desktop 「插件」→ 添加本地插件目录，选择本目录。**目录移动/删除会让本地链接安装失效。**

安装后新开会话：直接描述 PCB 任务即可由 description 触发，或显式 `/pcb-industrial-design ...`。

## 它注册了什么

### 1) 一个运行时 Skill

- 名称：`pcb-industrial-design`；描述直接读取 `skill/pcb-industrial-design/SKILL.md` frontmatter。
- 正文：`SKILL.md` 去掉 frontmatter 后的原文 + 一段 DSH 宿主补充说明（脚本相对路径以 base directory 为准、优先用插件工具、`.workbuddy/memory` 是 WorkBuddy 惯例、记忆位置）。
- `resourceBase` 指向本包 `skill/pcb-industrial-design/`；12 篇 `references/` 与 12 个 `scripts/` 随包提供（含 `pcb_import.py`、`pcb_signal_check.py`、`selftest_signal.py`）；在该目录 `python scripts/repo_check.py` → `REPO CHECK OK: 26 项检查通过 | SKILL.md 251 行 | references 12 篇 | scripts 12 个 | 扫描文本 40 个`。
- 同名解析：项目级技能（如 `<项目>/.dsh/skills`）仍优先；运行时注册高于用户级 `~/.dsh/skills`，所以手工安装的用户级同名副本会被包内版本遮蔽（可保留，也可删除手工副本）。

### 2) 五个原生工具

所有工具都在 DSH 宿主进程中启动本机 Python（`-X utf8`），工作目录为调用会话的工作区；参数经 `execFile` 以 argv 数组传入，不经过 shell。返回脚本原始 `stdout` / `stderr` / `exitCode`（非零时正文追加 `[exit code: N]`）。参数/输出 schema 只使用 DSH `dsh-tools` 强制 JSON Schema 子集支持的关键字。

| 工具 | 作用 | 参数要点 |
|---|---|---|
| `pcb_calc` | 载流/线宽、单端/差分阻抗（含 HJ1980 / Wheeler-Wadell / Hammerstad / IPC-2141A 多模型交叉核对与对称带状线）、钢网面积比与宽厚比 | `args: string[]` 原样传给 `pcb_calc.py`，如 `["compare","10","9.7","4.4","--s","8.283"]`、`["zdiff","10","9.7","8.283","4.4"]`、`["width","1.5","--oz","1","--dT","10"]`、`["table"]` |
| `pcb_memory` | 个人习惯记忆 + 项目事实 + 评审日志 | `action: show/remember/log/project/list/doctor/hit/forget/init/profiles/export/import`，另有 `rule/evidence/level/category/id/entry/projectAction/kv/projectDir/profile/out/infile/listJson` 等字段；cwd 自动设为会话工作区（或 `projectDir`） |
| `pcb_gerber_check` | 独立 Gerber 几何核验（丝印∩阻焊开窗、阻焊/钢网与焊盘匹配、钻孔统计） | `gerberDir` 必填；`scale` 默认 50、`margin` 默认 1.0；可选 `jsonOut`、`quiet` |
| `pcb_audit` | 线宽直方图、瓶颈段、过孔统一率、GND 占比、盘中孔候选 | `snapshot?`（快照 JSON，省略则现场读网关）、`jsonOut?` |
| `pcb_eda` | 嘉立创 EDA Pro `Run API Gateway` 客户端 | `action: status/tools/probe/drc/snapshot/cycle/rebuild/gerber/call/js` + 动作后的原样 `args: string[]` |

> **v1.4.0 同步说明**：内嵌技能已升级至 v1.4.0，新增的 `pcb_import.py` / `pcb_signal_check.py` / `selftest_signal.py` 随包提供，可在技能目录按 `references/11`、`12` 运行；原生工具仍保持 5 个，`pcb_calc` 已同步支持 v1.4.0 新增的 `compare` / `stripline` 子命令。

`pcb_memory` 的写操作（`remember`、`project set/unset`、`log`、`import`）会写 `~/.pcb-industrial-design/memory/`（个人档，默认 profile = 系统用户名，可用 `profile` 参数或 `PCB_PROFILE` 切换）或会话工作区的 `.pcb-memory/`（项目档）；**不写插件包目录**。`forget` 只归档不硬删。不要在这里存凭据。

`pcb_eda` 的 `cycle`、`rebuild`、`gerber`、`call`、`js` 会保存、关闭重开、改板或写文件：必须先按技能要求备份工程、干跑确认并取得用户授权；改完必须 `cycle` 后重新 `drc`、导出 Gerber 并 `pcb_gerber_check` 复验。`status/probe/snapshot/drc` 是只读查询（`snapshot` 会写输出 JSON）。

## 环境依赖与配置

- **Python 3.8+**。解释器查找顺序：插件行 `config.pythonPath` → 环境变量 `DSH_PCB_PYTHON` → PATH 的 `python` → `python3` → `py -3` → Windows `%LOCALAPPDATA%\Programs\Python\Python*\python.exe`（Linux/macOS 用 `python3`/`python`）。每个候选先做版本探针，必须 ≥3.8。
- **Pillow** 仅 `pcb_gerber_check` 需要（`pip install pillow`）；其余脚本仅标准库。若 `pcb_gerber_check` 报“需要 Pillow”，给被选中的解释器安装 Pillow，或用 `pythonPath`/`DSH_PCB_PYTHON` 指定带 Pillow 的 Python。
- `pcb_eda` / `pcb_audit` 的实时模式需 EasyEDA Pro 4.1.x，用户在顶部菜单 `Run API Gateway → 开启桥接...` 手动开启，并停在 PCB 页；无网关时脚本输出 `gateway OFFLINE` 并退出码 1，不会改工程。
- 可选配置（覆盖本插件行的 `config`）：
  ```yaml
  - id: pcb-industrial-design
    name: dsh-pcb-industrial-design
    config:
      pythonPath: C:\Path\To\python.exe
  ```
- 工具只启动本地 Python 子进程并读取本机文件；`pcb_eda` 仅访问 `easyeda-gateway` 配置里的本机网关地址（默认 `127.0.0.1`）。插件本身不发起外部网络请求；记忆与报告数据都留在本机。

## 验证记录（2026-12-27，Windows，Python 3，Pillow 12.2；原 2026-12-25 DSH 0.3.0-rc.5 实测）

技能本体自检（`skill/pcb-industrial-design/`，v1.4.0）：

- `python scripts/repo_check.py` → `REPO CHECK OK: 26 项检查通过 | SKILL.md 251 行 | references 12 篇 | scripts 12 个 | 扫描文本 40 个`；
- `python scripts/selftest_memory.py` → `RESULT: 37 passed, 0 failed`；
- `python scripts/selftest_gateway.py` → `RESULT: 40 passed, 0 failed`（本地假网关，不代表真 EDA 全闭环）；
- `python scripts/selftest_signal.py` → `SELFTEST SIGNAL: 30 passed, 0 failed`（v1.4.0 新增：IPC-2581/CSV/JSON 导入、信号线几何预筛、阻抗多模型交叉核对）；
- `pcb_calc.py zdiff 10 9.7 8.283 4.4` → `Zdiff ≈ 127.9 Ω（Z0=64.7）`；`area 0.30 0.30 --t 0.12` → 面积比 0.62 不足、宽厚比 2.50 合格；
- `lc_gateway.py status` → `gateway ONLINE, tools: 13`（只读）。

插件自测 `node --check index.js && node test/plugin.test.mjs`（普通终端；退出码 0）。设置 `PCB_TEST_GERBER_DIR` 指向解压后的样例板 Gerber、且本地 EDA 网关在线时 **8 项通过**：

1. `apply()` 恰好注册 5 个 `pcb_*` 工具；
2. 技能定义 name/description/body/resourceBase/source 正确；
3. 全部工具参数与输出 schema 通过 DSH 强制子集检查；
4. `pcb_calc` zdiff 127.9 Ω、钢网面积比、渲染、错误路径；
5. `pcb_memory` init → remember → show → project set/show → log → list（**临时** `PCB_MEMORY_HOME` 与临时项目目录，不动真实画像；验证个人档/项目档落点，插件目录干净）；
6. `pcb_audit` 合成快照 → 线宽/瓶颈/过孔统一率/GND 占比/盘中孔/JSON 落盘；
7. `pcb_gerber_check` 对样例板 v40 Gerber（94×63 mm，4 层）默认 scale 50：顶层丝印∩阻焊开窗 **0 簇**、钢网匹配 **447/447**、钻孔 PTH 390 / NPTH 20、过孔 358（与技能 v40 基线一致）；
8. `pcb_eda status` → `gateway ONLINE, tools: 13`。

安装后还在真实 DSH 会话里直接调用过 `pcb_calc`、`pcb_memory(show)`、`pcb_gerber_check`、`pcb_eda(status)`，返回与脚本原始输出一致。没有 `PCB_TEST_GERBER_DIR` 或网关离线时，第 7、8 项会打印 `SKIP`（属正常降级）。

**未验证 / 边界**：

- 未在插件管理器的可视页面截图核对图标与标题（只核对了 locale JSON、SVG 合法性、安装结果与工具运行）；未做 DSH 重启/全新会话的端到端截图验证。
- 未执行任何会改板的 `pcb_eda` 动作（`cycle/rebuild/gerber/call/js`）；真实 EDA “改板→重开→DRC→Gerber”闭环仍需按技能流程现场确认。技能 README 也注明真机在线闭环作者未公开实测。
- 本工具做设计/评审辅助，不替代 SI/EMC/安规认证与板厂签核；技能里的经验阈值必须连同依据等级（A/B/C/D）一起读。
- Gerber 判定请保持默认 **scale 50 px/mm**：同一块样例板 `scale 30` 曾报 12 簇 / 0.0352 mm²（假阳性），`scale 50` 为 0 簇；脚本发现缺陷时退出码仍可能是 0，退出码非 0 只代表运行失败/缺层。

## 安全说明

安装插件等于在 DSH 宿主进程里运行第三方代码，权限与用户本人一致；请只安装你信任的来源。本插件不含安装期脚本（无 `postinstall`/编译）、不做隐式上传、不写凭据。`pcb_eda` 的改板类动作会真实修改 EasyEDA 工程/写文件，按上文要求先备份并确认。

## 目录

```
dsh-pcb-industrial-design/
├── package.json             # dsh.bundle.patch + exports + files + engines.dsh
├── cordis.patch.yml         # insert row id pcb-industrial-design
├── index.js                 # Host 插件：skills.register + 5 个 tools.register（纯 Node 内置模块）
├── locale/en.json、zh.json  # 插件管理器标题/描述
├── icon.svg                 # 36×36 原创 PCB 图标（可随包再分发）
├── assets/icon-180.png      # 180×180 栅格图标（社区目录/市场店铺图标用）
├── README.md                # 本文件（插件详情页回退文档）
├── CHANGELOG.md             # 版本记录
├── RELEASING.md             # 发布/上架步骤（npm publish + awesome-dsh-plugin PR）
├── LICENSE / NOTICE.md      # 上游技能 Apache-2.0 许可证与致谢
├── test/plugin.test.mjs     # 自包含测试（可选；移动目录不影响运行）
└── skill/pcb-industrial-design/   # v1.4.0 原文（34 个文件）：SKILL.md、12 篇 references/、12 个 scripts/、README、许可等
```

测试要在普通终端或 PowerShell 运行；在 DSH 的 workspace-write `pwsh` 沙箱里，Node `child_process` 可能被 EPERM 拦截（Windows 沙箱对嵌套子进程的限制），这属于沙箱行为，不是插件逻辑错误。
