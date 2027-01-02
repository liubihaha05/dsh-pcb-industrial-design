# 发布与上架步骤（RELEASING）

本文给维护者看：如何更新本仓库的公开 npm 包并收录/维持 DSH 社区插件目录。

- 仓库：<https://github.com/liubihaha05/dsh-pcb-industrial-design>
- npm 包名：`dsh-pcb-industrial-design`（`package.json` 已填好 `repository/homepage/bugs/author`）；**当前版本 `1.2.1`**（内嵌技能 v1.9.0），下文 `1.0.0` 为首次发版示例，发新版时替换为 `package.json` 的版本号。
- 发布前置：维护者本机已登录 GitHub CLI 与 npm（见第 1 步）。
- `dist/` 里是本地打好的两个产物：`.tgz`（`npm publish` / `dsh plugin add` 用）与 `.zip`（直接发送、解压后作为本地插件安装用）。`dist/` 被 `.gitignore` 忽略，也不会进 npm tarball；精确 SHA-256 看 `dist/SHA256SUMS.txt`。
- 变更后先跑：`node --check index.js` 与 `node test/plugin.test.mjs`（设置 `PCB_TEST_GERBER_DIR` 指向解压后的 Gerber 样例目录可多跑一项真实核验）；1.2.1 在本机 Windows 上网关离线时实测 8 项通过 / 1 项 SKIP（设置 `PCB_TEST_GERBER_DIR` 可多跑一项 Gerber 核验，共 9 通过 / 1 SKIP）。

## 1. 登录（需要账号持有者本机交互）

```powershell
gh auth login             # GitHub.com → HTTPS → 浏览器授权
npm login --auth-type=web # 浏览器登录 npm；没有账号先 npm adduser
gh auth status
npm whoami
```

可选：本机 npm CLI 的 registry 必须是官方源才发布，`npm config get registry` 应为 `https://registry.npmjs.org/`；否则命令中加 `--registry https://registry.npmjs.org/`。

## 2. 填入 GitHub 仓库元数据

先决定仓库名（建议 `dsh-pcb-industrial-design`）和 GitHub 用户名/组织名：

```powershell
Set-Location ".\dsh-pcb-industrial-design"   # 换成你 clone 下来/本目录的实际路径
$owner = "<你的 GitHub 用户名或组织>"
npm pkg set "repository.type=git" "repository.url=https://github.com/$owner/dsh-pcb-industrial-design.git" "homepage=https://github.com/$owner/dsh-pcb-industrial-design#readme" "bugs.url=https://github.com/$owner/dsh-pcb-industrial-design/issues" "author=$owner"
```

`package.json` 里的 `repository` 必须和最终 GitHub 仓库一致；社区目录靠它把 npm 包和仓库关联起来。

## 3. 创建公开 GitHub 仓库并推送

```powershell
git init -b main
git add .
git commit -m "release: v1.0.0"
gh repo create dsh-pcb-industrial-design --public --source=. --remote=origin --push
gh repo edit --add-topic dsh-plugin --add-topic deepseek-harness --add-topic pcb --add-topic eda
```

- GitHub 仓库创建需满 **1 天** 才能通过 `awesome-dsh-plugin` 的 CI。
- 仓库建议添加 topics：`dsh-plugin`（必需/自动抓取用）、`deepseek-harness`、`pcb`、`eda`。
- 也可以手动在 github.com 新建空仓库后：`git remote add origin https://github.com/<owner>/dsh-pcb-industrial-design.git && git push -u origin main`。

## 4. 发布到 npm（推荐的主渠道）

```powershell
npm pack --dry-run     # 确认包里含 index.js、cordis.patch.yml、locale、icon.svg、README、skill/、LICENSE 等
npm publish --registry https://registry.npmjs.org/
npm view dsh-pcb-industrial-design version dist.tarball
```

- 本包无构建步骤、无 `postinstall`；npm 上是可直接运行的预构建 JS，不需要 `allowBuilds` 授权。
- 刚发布 24 小时内，pnpm 的发布等待期可能让 `dsh plugin add dsh-pcb-industrial-design` 解析到旧版本；此时明确写版本：`dsh plugin add dsh-pcb-industrial-design@1.0.0`。
- 新包名发布后检查 `registry.npmjs.org/dsh-pcb-industrial-design` 的 `dist-tags.latest` 是 `1.0.0`，且 `dist.tarball` 能下载；国内镜像偶尔滞后，必要时让其同步（`PUT https://registry.npmmirror.com/dsh-pcb-industrial-design/sync`）。
- 在干净的测试 profile 验证：`dsh plugin --profile dsh-pcb-test add dsh-pcb-industrial-design@1.0.0`。

### 不想先发 npm 的替代方案

- 直接推 GitHub 仓库即可被 `dsh plugin add github:<owner>/dsh-pcb-industrial-design` 安装（纯 JS 无构建，无需 `prepare`）。
- 在 GitHub Releases 建 tag `v1.0.0`，上传 `npm pack` 产物（如 `dsh-pcb-industrial-design-1.0.0.tgz`）。社区条目可用 `tarball:` 指向固定 tag 资产：
  `https://github.com/<owner>/dsh-pcb-industrial-design/releases/download/v1.0.0/dsh-pcb-industrial-design-1.0.0.tgz`。
- 注意 `latest/download/` + 带版号文件名会在下一版 404，必须钉 tag 或让文件名不带版本号。

## 5. 提交社区目录收录（awesome-dsh-plugin）

`dsh-market` 的插件列表来自 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)。不是给 dsh-market 仓库提 PR——只给 awesome-dsh-plugin 提一个新增 YAML 文件的 PR：

1. Fork `https://github.com/awesome-dsh-plugin/awesome-dsh-plugin`。
2. 新建 `data/plugins/<owner>__dsh-pcb-industrial-design.yml`（文件名必须与 `url` 生成的 slug 完全一致；`<owner>` 和 GitHub 地址里的用户名/组织名相同）。
3. 内容如下（**不要写注释**；`en` 描述含 `: ` 必须加引号）：

```yaml
url: https://github.com/<owner>/dsh-pcb-industrial-design
name: <owner>/dsh-pcb-industrial-design
category: skill
description:
  en: "Packages the PCB industrial design skill v1.9.0 with 13 native tools: engineering calculators, per-user habit memory, Gerber geometry checks, manufacturability metrics, EasyEDA gateway, signal-line review, AD/Cadence/KiCad import, 2D field solve, IBIS/ngspice/LTspice transient, Touchstone/TDR, error-band baselines and engine detection."
  zh: "把 PCB 工业级设计技能 v1.9.0 封装为插件：提供载流/阻抗计算、习惯记忆、Gerber 几何核验、可制造性指标、嘉立创 EDA 网关、信号线审查、AD/Cadence/KiCad 导入、多导体 2D 场解、IBIS 三引擎瞬态、Touchstone/TDR、误差带基准与引擎探测共 13 个工具。"
icon: https://raw.githubusercontent.com/<owner>/dsh-pcb-industrial-design/main/assets/icon-180.png
```

4. 提交 PR（标题如 `Add <owner>/dsh-pcb-industrial-design`）。CI 会校验 `dsh.bundle`、仓库年龄（≥1 天）、字段与可生成 README；维护者会读源码核对描述。
5. 合并后自动出现在 awesome-dsh-plugin.com、dsh-market 与官方 Discover 索引（每日刷新）。

`icon` 是可选的 GitHub 托管位图；本仓库已放 `assets/icon-180.png`，按上面 URL 即可。`category` 也可选 `tools`，但本包的主体是技能 + 13 个工具，`skill` 更贴切。`screenshots.json` 可选，未提供时市场会从 README 抽图。

可选的本地预检（在 fork 后）：

```powershell
git clone https://github.com/<你的fork>/awesome-dsh-plugin.git
Set-Location awesome-dsh-plugin
# 把上面的 YAML 放到 data/plugins/<owner>__dsh-pcb-industrial-design.yml 后：
npm ci
node scripts/generate-readme.mjs   # 跑与 CI 相同的条目校验；通过后再提交 PR
```

## 6. 发布后验证清单

- [ ] `gh repo view <owner>/dsh-pcb-industrial-design` 可访问、公开、topics 含 `dsh-plugin`；
- [ ] `npm view dsh-pcb-industrial-design dist-tags.latest` 为你的目标版本且 tarball 能下载；
- [ ] 新 profile：`dsh plugin --profile <name> add dsh-pcb-industrial-design@1.0.0` 安装成功；
- [ ] 新会话中 `pcb-industrial-design` v1.9.0 出现在技能目录、13 个原生工具可见；
- [ ] 社区 PR 合并后，dsh-market / 官方 Discover 能搜到本插件。

## 7. 收录后用户的安装方式

```sh
dsh plugin --profile web add dsh-pcb-industrial-design
```

或 DSH Desktop「插件」页 / dshmarket 搜索 `PCB` 一键安装。用户仍需自备 Python 3.8+；`pcb_gerber_check` 需要 Pillow；`pcb_eda` 实时功能需要 EasyEDA Pro 4.1.x 并手动开启 Run API Gateway。

参考（外部、非本仓库）：[dsh-market 发布指南](https://github.com/dsh-market/dsh-market/blob/main/site/guides/publish-a-plugin.zh.html)、[awesome-dsh-plugin 贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)。
