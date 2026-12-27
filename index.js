/**
 * dsh-pcb-industrial-design — a DSH Host bundle for the pcb-industrial-design skill.
 *
 * It does two things:
 *   1. Registers the packaged skill (skill/pcb-industrial-design/SKILL.md + references + scripts) as a
 *      runtime skill, so installing this bundle is enough — no hand copy into
 *      ~/.dsh/skills is required.
 *   2. Registers five native tools that run the packaged Python scripts with the
 *      right interpreter, UTF-8 decoding and the calling session's workspace as cwd.
 *
 * Host-only: no browser/Client half. It has no npm dependencies and imports only
 * Node built-ins, so the bundle installs without a build step.
 */
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
// Nested under its canonical directory name so upstream repo_check.py passes on the packaged copy.
const SKILL_DIR = path.join(HERE, 'skill', 'pcb-industrial-design')
const SKILL_MD = path.join(SKILL_DIR, 'SKILL.md')
const SCRIPTS_DIR = path.join(SKILL_DIR, 'scripts')

export const name = 'pcb-industrial-design'
export const inject = ['tools', 'skills']

/** Appended to the registered instruction body only; files in skill/ stay byte-identical to v1.4.0. */
const DSH_HOST_NOTE = [
  '',
  '',
  '---',
  '',
  '## DSH 宿主补充说明（由插件 dsh-pcb-industrial-design 注入，非上游原文）',
  '',
  '- 本技能由 DSH 插件提供。脚本路径以本技能的 Base directory 为准（`<base>/scripts/...`）；会话当前目录是工作区，不是技能目录。',
  '- 优先使用插件工具：`pcb_calc`、`pcb_memory`、`pcb_gerber_check`、`pcb_audit`、`pcb_eda`。它们已处理脚本路径、Python 解释器、UTF-8 与项目 cwd。',
  '- §8 的 `.workbuddy/memory/YYYY-MM-DD.md` 是 WorkBuddy 宿主的日志惯例，DSH 不强制。DSH 中项目日志用 `pcb_memory` 的 `log`（写入 `<项目>/.pcb-memory/review-log.md`），个人习惯用 `remember`。',
  '- 个人记忆位于 `~/.pcb-industrial-design/memory/`，项目事实位于当前项目 `.pcb-memory/`，均不写插件包目录；换机迁移用 `export` / `import`。',
].join('\n')

/** Model-facing process result shared by every script wrapper. */
const PROCESS_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    stdout: { type: 'string', description: 'Standard output of the Python script, decoded as UTF-8.' },
    stderr: { type: 'string', description: 'Standard error of the Python script, decoded as UTF-8.' },
    exitCode: { type: 'integer', description: 'Process exit code. Non-zero means the check failed or the call could not be completed.' },
  },
  required: ['stdout', 'stderr', 'exitCode'],
}

function renderProcessResult(_args, value) {
  const parts = []
  const stdout = value.stdout.replace(/\r\n/g, '\n').trimEnd()
  const stderr = value.stderr.replace(/\r\n/g, '\n').trimEnd()
  if (stdout) parts.push(stdout)
  if (value.exitCode !== 0) parts.push(`[exit code: ${value.exitCode}]`)
  if (stderr) parts.push(`[stderr]\n${stderr}`)
  if (parts.length === 0) parts.push(`[exit code: ${value.exitCode}]`)
  return [{ type: 'text', text: parts.join('\n') }]
}

const object = (properties, required = []) => ({
  type: 'object',
  properties,
  ...(required.length > 0 ? { required } : {}),
  additionalProperties: false,
})

const stringParam = description => ({ type: 'string', description })

function asRecord(value, tool) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${tool}: arguments must be a JSON object`)
  }
  return value
}

function requireString(args, key, tool) {
  const value = args[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${tool}: "${key}" is required and must be a non-empty string`)
  }
  return value
}

function optionalString(args, key, tool) {
  const value = args[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error(`${tool}: "${key}" must be a string`)
  return value
}

function optionalBoolean(args, key, tool) {
  const value = args[key]
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw new Error(`${tool}: "${key}" must be a boolean`)
  return value
}

function optionalStringArray(args, key, tool, { allowEmpty = true } = {}) {
  const value = args[key]
  if (value === undefined) return undefined
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0) || value.some(item => typeof item !== 'string')) {
    throw new Error(`${tool}: "${key}" must be ${allowEmpty ? 'an array' : 'a non-empty array'} of strings`)
  }
  return value
}

function expandHome(p) {
  if (p === '~') return homedir()
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(homedir(), p.slice(2))
  return p
}

function resolveFrom(base, p) {
  return path.resolve(base, expandHome(p))
}

function readSkillDefinition() {
  let raw
  try {
    raw = readFileSync(SKILL_MD, 'utf8')
  } catch (error) {
    throw new Error(`dsh-pcb-industrial-design: cannot read packaged ${SKILL_MD}: ${error.message}`)
  }
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) throw new Error('dsh-pcb-industrial-design: skill/SKILL.md has no front matter')
  const frontMatter = match[1]
  const valueOf = (key) => {
    const top = frontMatter.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))
    if (top) return top[1].trim().replace(/^(['"])(.*)\1$/, '$2')
    // v1.4.0+ puts version under `metadata:` instead of at the top level.
    const nested = frontMatter.match(new RegExp(`^\\s{2}${key}:[ \\t]*(.+)$`, 'm'))
    return nested ? nested[1].trim().replace(/^(['"])(.*)\1$/, '$2') : ''
  }
  const skillName = valueOf('name')
  const description = valueOf('description')
  if (skillName !== 'pcb-industrial-design' || description === '') {
    throw new Error('dsh-pcb-industrial-design: skill/SKILL.md must declare name pcb-industrial-design and a description')
  }
  const content = raw.slice(match[0].length).replace(/^\s+/, '')
  return {
    name: skillName,
    description,
    content: content + DSH_HOST_NOTE,
    path: SKILL_MD,
    resourceBase: { kind: 'directory', path: SKILL_DIR },
    source: 'bundled',
    metadata: { version: valueOf('version') || '1.4.0', license: 'Apache-2.0' },
  }
}

/** Locate a Python 3.8+ interpreter once per activation; explicit config wins, then DSH_PCB_PYTHON, then PATH. */
function pythonCandidates(explicit) {
  const list = []
  const add = (file, prefixArgs = []) => {
    if (typeof file !== 'string' || file.trim() === '') return
    if (list.some(c => c.file === file && c.prefixArgs.join(' ') === prefixArgs.join(' '))) return
    list.push({ file, prefixArgs })
  }
  if (explicit) add(explicit)
  if (process.env.DSH_PCB_PYTHON) add(process.env.DSH_PCB_PYTHON)
  if (process.platform === 'win32') {
    add('python')
    add('python3')
    add('py', ['-3'])
    const local = process.env.LOCALAPPDATA
    if (local) {
      const root = path.join(local, 'Programs', 'Python')
      try {
        for (const dir of readdirSync(root).filter(entry => /^Python3/i.test(entry)).sort().reverse()) {
          add(path.join(root, dir, 'python.exe'))
        }
      } catch {
        // No per-user Python installation; PATH candidates above remain.
      }
    }
  } else {
    add('python3')
    add('python')
  }
  return list
}

function detectPython(explicit) {
  const probe = 'import sys; print("%d.%d.%d" % sys.version_info[:3]); sys.exit(0 if sys.version_info >= (3, 8) else 1)'
  const candidates = pythonCandidates(explicit)
  return new Promise((resolve, reject) => {
    const tried = []
    let index = 0
    const next = () => {
      if (index >= candidates.length) {
        reject(new Error(
          'dsh-pcb-industrial-design: no Python 3.8+ interpreter found. '
          + 'Tried: ' + (tried.join('; ') || '(none)')
          + '. Install Python or set the DSH_PCB_PYTHON environment variable, or set "pythonPath" in this plugin row config.',
        ))
        return
      }
      const candidate = candidates[index++]
      execFile(candidate.file, [...candidate.prefixArgs, '-c', probe], {
        timeout: 15000,
        windowsHide: true,
        encoding: 'utf8',
        maxBuffer: 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      }, (error, stdout, stderr) => {
        if (!error) {
          const version = String(stdout).trim()
          if (/^3\.\d+\.\d+/.test(version)) {
            resolve({ ...candidate, version })
            return
          }
          tried.push(`${candidate.file} (unexpected version probe output)`)
          next()
          return
        }
        const reason = error.code === 'ENOENT'
          ? 'not found'
          : (typeof error.code === 'number' ? `exit ${error.code}` : (error.killed ? 'timed out' : String(error.message || error)))
        tried.push(`${candidate.file}${candidate.prefixArgs.length ? ' ' + candidate.prefixArgs.join(' ') : ''} (${reason}${stderr && String(stderr).trim() ? ': ' + String(stderr).trim().split(/\r?\n/)[0].slice(0, 120) : ''})`)
        next()
      })
    }
    next()
  })
}

function runPython(python, scriptName, args, { cwd, signal, timeoutMs }) {
  const scriptPath = path.join(SCRIPTS_DIR, scriptName)
  if (!existsSync(scriptPath)) {
    return Promise.reject(new Error(`dsh-pcb-industrial-design: packaged script is missing: ${scriptPath}`))
  }
  const options = {
    cwd: cwd && existsSync(cwd) ? cwd : undefined,
    windowsHide: true,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    signal,
    timeout: timeoutMs,
  }
  return new Promise((resolve, reject) => {
    execFile(python.file, [...python.prefixArgs, '-X', 'utf8', scriptPath, ...args], options, (error, stdout, stderr) => {
      const out = String(stdout ?? '')
      const err = String(stderr ?? '')
      if (error) {
        if (error.name === 'AbortError' || error.code === 'ABORT_ERR') {
          reject(error)
          return
        }
        if (typeof error.code === 'number') {
          resolve({ stdout: out, stderr: err, exitCode: error.code })
          return
        }
        if (error.killed || error.signal) {
          reject(new Error(`dsh-pcb-industrial-design: ${scriptName} did not finish within ${timeoutMs} ms`))
          return
        }
        if (error.code === 'ENOENT') {
          reject(new Error(`dsh-pcb-industrial-design: cannot start Python interpreter "${python.file}": ${error.message}`))
          return
        }
        reject(new Error(`dsh-pcb-industrial-design: failed to run ${scriptName}: ${error.message}${err.trim() ? ' — ' + err.trim().slice(0, 500) : ''}`))
        return
      }
      resolve({ stdout: out, stderr: err, exitCode: 0 })
    })
  })
}

function makeTool({ toolName, description, parameters, execute, timeoutMs }) {
  return {
    name: toolName,
    description,
    parameters,
    ...(timeoutMs ? { timeoutMs } : {}),
    output: { schema: PROCESS_OUTPUT_SCHEMA, render: renderProcessResult },
    execute,
  }
}

export function apply(ctx, config = {}) {
  const pythonPath = typeof config.pythonPath === 'string' && config.pythonPath.trim() !== '' ? config.pythonPath.trim() : undefined
  let pythonPromise
  const getPython = () => {
    if (!pythonPromise) {
      pythonPromise = detectPython(pythonPath).catch((error) => {
        pythonPromise = undefined
        throw error
      })
    }
    return pythonPromise
  }

  // The calling session's workspace: project memory, relative paths and report files resolve against it.
  const sessionCwd = (exec) => {
    try {
      const workingDirectory = typeof ctx.get === 'function' ? ctx.get('workingDirectory') : ctx.workingDirectory
      if (workingDirectory && exec.agent) {
        const dir = workingDirectory.get(exec.agent.session)
        if (typeof dir === 'string' && dir !== '') return dir
      }
    } catch {
      // Fall through to the host process directory when no session workspace is available.
    }
    return process.cwd()
  }

  // ---------------------------------------------------------------- skill
  const skill = readSkillDefinition()
  ctx.skills.register({
    name: skill.name,
    description: skill.description,
    content: skill.content,
    path: skill.path,
    resourceBase: skill.resourceBase,
    source: skill.source,
    metadata: skill.metadata,
  })

  // ---------------------------------------------------------------- pcb_calc
  ctx.tools.register(makeTool({
    toolName: 'pcb_calc',
    timeoutMs: 60000,
    description: '使用技能自带的 pcb_calc.py 做 PCB 工程计算并返回脚本原始输出（不要口算代替）。args 是原样传给脚本的参数数组（不经 shell），例如 ["width","1.5","--oz","1","--dT","10"]、["compare","10","9.7","4.4","--s","8.283"]、["table"]。子命令：width（已知电流求线宽）、current（已知线宽求载流）、z0、zdiff、zdiff_solve、compare（HJ1980/Wheeler-Wadell/Hammerstad/IPC-2141A 多模型交叉核对）、stripline（对称带状线）、area（钢网面积比/宽厚比）、table。载流为 IPC-2221 保守初值，≥3 A 或内层须按 IPC-2152/板厂复核。',
    parameters: object({
      args: {
        type: 'array',
        items: { type: 'string' },
        description: 'pcb_calc.py 的完整 argv（不含解释器与脚本路径），如 ["width","1.5","--oz","1","--dT","10"]；所有项必须是字符串。',
      },
    }, ['args']),
    async execute(raw, exec) {
      const args = asRecord(raw, 'pcb_calc')
      const argv = optionalStringArray(args, 'args', 'pcb_calc', { allowEmpty: false })
      if (!argv) throw new Error('pcb_calc: "args" is required, e.g. ["width","1.5","--oz","1","--dT","10"]')
      if (argv.length > 60 || argv.some(item => item.length > 4000)) {
        throw new Error('pcb_calc: too many or too long arguments')
      }
      const python = await getPython()
      return runPython(python, 'pcb_calc.py', argv, { cwd: sessionCwd(exec), signal: exec.signal, timeoutMs: 60000 })
    },
  }))

  // ---------------------------------------------------------------- pcb_memory
  const MEMORY_ACTIONS = ['show', 'remember', 'log', 'project', 'list', 'doctor', 'hit', 'forget', 'init', 'profiles', 'export', 'import']
  const MEMORY_CATEGORIES = ['safety', 'placement', 'routing', 'power', 'diff', 'pour', 'silkscreen', 'mask', 'process', 'deliverable', 'report', 'workflow', 'other']
  const MEMORY_LEVELS = ['never', 'must', 'should']
  const MEMORY_PROJECT_ACTIONS = ['set', 'show', 'unset']

  ctx.tools.register(makeTool({
    toolName: 'pcb_memory',
    timeoutMs: 120000,
    description: '读写 pcb-industrial-design 的个人习惯记忆与项目事实（运行打包的 pcb_memory.py）。PCB 任务开工先用 action="show" 读约束；用户新增或确认偏好时 action="remember"；交付后用 action="log"；项目参数用 action="project"。禁止存凭据；never/must/should 只能收紧，不能覆盖安全门禁。记忆不写插件包：个人档在 ~/.pcb-industrial-design/memory/，项目档在当前项目 .pcb-memory/。默认 profile 是系统用户名。',
    parameters: object({
      action: {
        type: 'string',
        enum: MEMORY_ACTIONS,
        description: '操作：show（开工约束清单，默认起点）、remember（写习惯，需 rule）、log（追加项目日志，需 entry）、project（项目事实，配合 projectAction/kv）、list、doctor、hit、forget、init、profiles、export、import。',
      },
      category: { type: 'string', enum: MEMORY_CATEGORIES, description: 'remember 的习惯分类，默认 other。' },
      level: { type: 'string', enum: MEMORY_LEVELS, description: 'remember 的优先级：never 禁忌 / must 必须 / should 偏好，默认 should。' },
      rule: stringParam('remember：一句话、可执行的规则（祈使句）。'),
      evidence: stringParam('remember：依据，例如用户原话、日期、报告编号。'),
      scope: stringParam('remember：适用范围，默认 pcb。'),
      id: stringParam('hit / forget：习惯 ID，例如 h-001。'),
      entry: stringParam('log：追加到 .pcb-memory/review-log.md 的一句话。'),
      projectAction: { type: 'string', enum: MEMORY_PROJECT_ACTIONS, description: 'project 的子操作：set / show / unset，默认 show。' },
      kv: {
        type: 'array',
        items: { type: 'string' },
        description: 'project set 用 ["layers=4","board=..."]；unset 用 ["layers"]；show 省略。',
      },
      listJson: { type: 'boolean', description: 'list：true 时输出 JSON。' },
      out: stringParam('export：导出文件路径（相对路径按项目目录解析）；省略用默认文件名。'),
      infile: stringParam('import：要导入的 habits JSON 路径（相对路径按项目目录解析）。'),
      projectDir: stringParam('可选：项目目录（其中的 .pcb-memory 会被读写）；默认当前会话工作区。'),
      profile: stringParam('可选：个人档名；默认取环境变量 PCB_PROFILE 或系统用户名。'),
    }, ['action']),
    async execute(raw, exec) {
      const args = asRecord(raw, 'pcb_memory')
      const action = requireString(args, 'action', 'pcb_memory')
      if (!MEMORY_ACTIONS.includes(action)) {
        throw new Error(`pcb_memory: unknown action "${action}" (allowed: ${MEMORY_ACTIONS.join(', ')})`)
      }
      const base = sessionCwd(exec)
      const projectDirInput = optionalString(args, 'projectDir', 'pcb_memory')
      const cwd = projectDirInput ? resolveFrom(base, projectDirInput) : base
      if (!existsSync(cwd) || !statSync(cwd).isDirectory()) {
        throw new Error(`pcb_memory: project directory does not exist: ${cwd}`)
      }

      const argv = []
      const profile = optionalString(args, 'profile', 'pcb_memory')
      if (profile !== undefined) {
        if (profile.trim() === '') throw new Error('pcb_memory: "profile" cannot be blank')
        argv.push(`--profile=${profile}`)
      }
      argv.push(action)

      const pushOption = (name, value) => argv.push(`${name}=${value}`)
      if (action === 'remember') {
        const rule = requireString(args, 'rule', 'pcb_memory')
        const category = optionalString(args, 'category', 'pcb_memory')
        const level = optionalString(args, 'level', 'pcb_memory')
        const evidence = optionalString(args, 'evidence', 'pcb_memory')
        const scope = optionalString(args, 'scope', 'pcb_memory')
        if (category !== undefined && !MEMORY_CATEGORIES.includes(category)) {
          throw new Error(`pcb_memory: invalid category "${category}"`)
        }
        if (level !== undefined && !MEMORY_LEVELS.includes(level)) {
          throw new Error(`pcb_memory: invalid level "${level}"`)
        }
        if (category !== undefined) pushOption('--category', category)
        if (level !== undefined) pushOption('--level', level)
        pushOption('--rule', rule)
        if (evidence !== undefined) pushOption('--evidence', evidence)
        if (scope !== undefined) pushOption('--scope', scope)
      } else if (action === 'list') {
        if (optionalBoolean(args, 'listJson', 'pcb_memory') === true) argv.push('--json')
      } else if (action === 'hit' || action === 'forget') {
        pushOption('--id', requireString(args, 'id', 'pcb_memory'))
      } else if (action === 'project') {
        const pa = optionalString(args, 'projectAction', 'pcb_memory') ?? 'show'
        if (!MEMORY_PROJECT_ACTIONS.includes(pa)) throw new Error(`pcb_memory: invalid projectAction "${pa}"`)
        argv.push(pa)
        const kv = optionalStringArray(args, 'kv', 'pcb_memory') ?? []
        if (pa === 'set' && kv.length === 0) throw new Error('pcb_memory: project set requires kv, e.g. ["layers=4"]')
        argv.push(...kv)
      } else if (action === 'log') {
        pushOption('--entry', requireString(args, 'entry', 'pcb_memory'))
      } else if (action === 'export') {
        const out = optionalString(args, 'out', 'pcb_memory')
        if (out !== undefined) {
          if (out.trim() === '') throw new Error('pcb_memory: "out" cannot be blank')
          pushOption('--out', resolveFrom(cwd, out))
        }
      } else if (action === 'import') {
        const infile = requireString(args, 'infile', 'pcb_memory')
        const abs = resolveFrom(cwd, infile)
        if (!existsSync(abs)) throw new Error(`pcb_memory: import file not found: ${abs}`)
        pushOption('--in', abs)
      }

      const python = await getPython()
      return runPython(python, 'pcb_memory.py', argv, { cwd, signal: exec.signal, timeoutMs: 120000 })
    },
  }))

  // ---------------------------------------------------------------- pcb_gerber_check
  ctx.tools.register(makeTool({
    toolName: 'pcb_gerber_check',
    timeoutMs: 600000,
    description: '用技能自带的 gerber_check.py 对解压后的 RS-274X Gerber + Excellon 钻孔做独立几何核验：丝印∩阻焊开窗、阻焊/钢网与焊盘匹配、钻孔统计（需要 Python + Pillow）。返回脚本原始输出。判定必须读输出里的数字（例如丝印∩开窗必须 0 簇）；脚本发现缺陷时退出码仍可能是 0，退出码非 0 只代表脚本运行失败/缺层。栅格用默认 50 px/mm；调低可能改变结果（样例板 scale 30 报 12 簇、scale 50 报 0 簇），没有特殊理由不要改。',
    parameters: object({
      gerberDir: stringParam('解压后的 Gerber 目录（含 .GTL/.GBL/.GTS/.GBS/.GTP/.GTO/.GKO/.DRL 等文件）；相对路径按会话工作区解析。'),
      scale: { type: 'integer', description: '栅格分辨率：每毫米像素数，默认 50（与技能基线一致）；可用范围 10–200。调低会改变判定（样例板 scale 30 出现 12 簇误报、50 为 0 簇），没有特殊理由请省略。' },
      margin: { type: 'number', description: '板框外留白（mm），默认 1.0；可用范围 0–50。' },
      jsonOut: stringParam('可选：把 JSON 核验结果写到该路径（相对路径按会话工作区解析）。'),
      quiet: { type: 'boolean', description: 'true 时不打印人读摘要，只保留退出码与 JSON 文件。' },
    }, ['gerberDir']),
    async execute(raw, exec) {
      const args = asRecord(raw, 'pcb_gerber_check')
      const base = sessionCwd(exec)
      const gerberDir = resolveFrom(base, requireString(args, 'gerberDir', 'pcb_gerber_check'))
      if (!existsSync(gerberDir) || !statSync(gerberDir).isDirectory()) {
        throw new Error(`pcb_gerber_check: gerber directory not found: ${gerberDir}`)
      }
      const argv = [gerberDir]
      if (args.scale !== undefined) {
        if (!Number.isInteger(args.scale) || args.scale < 10 || args.scale > 200) {
          throw new Error('pcb_gerber_check: "scale" must be an integer between 10 and 200')
        }
        argv.push('--scale', String(args.scale))
      }
      if (args.margin !== undefined) {
        if (typeof args.margin !== 'number' || !Number.isFinite(args.margin) || args.margin < 0 || args.margin > 50) {
          throw new Error('pcb_gerber_check: "margin" must be a number between 0 and 50')
        }
        argv.push('--margin', String(args.margin))
      }
      const jsonOut = optionalString(args, 'jsonOut', 'pcb_gerber_check')
      if (jsonOut !== undefined) {
        if (jsonOut.trim() === '') throw new Error('pcb_gerber_check: "jsonOut" cannot be blank')
        argv.push('--json', resolveFrom(base, jsonOut))
      }
      if (optionalBoolean(args, 'quiet', 'pcb_gerber_check') === true) argv.push('--quiet')
      const python = await getPython()
      return runPython(python, 'gerber_check.py', argv, { cwd: base, signal: exec.signal, timeoutMs: 600000 })
    },
  }))

  // ---------------------------------------------------------------- pcb_audit
  ctx.tools.register(makeTool({
    toolName: 'pcb_audit',
    timeoutMs: 600000,
    description: '用技能自带的 pcb_audit.py 读取 PCB 快照并给出可制造性指标：线宽直方图、瓶颈段、过孔统一率、GND 占比、盘中孔候选。提供 snapshot（lc_gateway.py snapshot 生成的 JSON）做离线分析；省略则现场读取本机在线 EasyEDA 网关（离线时退出码 1）。',
    parameters: object({
      snapshot: stringParam('可选：lc_gateway snapshot 生成的快照 JSON 路径（相对路径按会话工作区解析）；省略则现场读取网关。'),
      jsonOut: stringParam('可选：把指标 JSON 写到该路径（相对路径按会话工作区解析）。'),
    }),
    async execute(raw, exec) {
      const args = asRecord(raw, 'pcb_audit')
      const base = sessionCwd(exec)
      const argv = []
      const snapshot = optionalString(args, 'snapshot', 'pcb_audit')
      if (snapshot !== undefined) {
        if (snapshot.trim() === '') throw new Error('pcb_audit: "snapshot" cannot be blank')
        const abs = resolveFrom(base, snapshot)
        if (!existsSync(abs)) throw new Error(`pcb_audit: snapshot file not found: ${abs}`)
        argv.push(abs)
      }
      const jsonOut = optionalString(args, 'jsonOut', 'pcb_audit')
      if (jsonOut !== undefined) {
        if (jsonOut.trim() === '') throw new Error('pcb_audit: "jsonOut" cannot be blank')
        argv.push('--json', resolveFrom(base, jsonOut))
      }
      const python = await getPython()
      return runPython(python, 'pcb_audit.py', argv, { cwd: base, signal: exec.signal, timeoutMs: 600000 })
    },
  }))

  // ---------------------------------------------------------------- pcb_eda
  const EDA_ACTIONS = ['status', 'tools', 'probe', 'drc', 'snapshot', 'cycle', 'rebuild', 'gerber', 'call', 'js']
  ctx.tools.register(makeTool({
    toolName: 'pcb_eda',
    timeoutMs: 900000,
    description: '调用技能自带的 lc_gateway.py 访问本机嘉立创 EDA 专业版（EasyEDA Pro 4.1.x）Run API Gateway。action 为 status、tools、probe、drc、snapshot、cycle、rebuild、gerber、call、js；args 是动作后的原样参数（不经 shell），如 snapshot ["out.json"]、cycle ["<pcb_uuid>"]、gerber ["<zip路径>","<解压目录>"]、call ["eda_check","{\\"action\\":\\"run_drc\\",\\"target\\":\\"pcb\\"}"]、js ["<async JS 代码>"]。先用 status / probe 核对在线与字段。⚠ cycle、rebuild、gerber、call、js 会保存、改板或写文件：先按技能要求备份工程、干跑确认并取得用户授权；改完必须 cycle 后重新 drc 并导 Gerber 复验。无网关（OFFLINE）时不要硬调。',
    parameters: object({
      action: { type: 'string', enum: EDA_ACTIONS, description: '网关子命令。' },
      args: {
        type: 'array',
        items: { type: 'string' },
        description: '子命令后的原样参数数组：snapshot 需要输出 JSON 路径；cycle 需要 pcb_uuid；gerber 需要 zip 路径与可选解压目录；call 需要工具名与 JSON 参数；js 需要 async JS 代码；status/tools/probe/drc/rebuild 省略。',
      },
    }, ['action']),
    async execute(raw, exec) {
      const args = asRecord(raw, 'pcb_eda')
      const action = requireString(args, 'action', 'pcb_eda')
      if (!EDA_ACTIONS.includes(action)) {
        throw new Error(`pcb_eda: unknown action "${action}" (allowed: ${EDA_ACTIONS.join(', ')})`)
      }
      const extra = optionalStringArray(args, 'args', 'pcb_eda') ?? []
      if (extra.length > 20 || extra.some(item => item.length > 200000)) {
        throw new Error('pcb_eda: too many or too long arguments')
      }
      const python = await getPython()
      return runPython(python, 'lc_gateway.py', [action, ...extra], { cwd: sessionCwd(exec), signal: exec.signal, timeoutMs: 900000 })
    },
  }))
}
