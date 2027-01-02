// Offline/self-contained checks for the Host half of dsh-pcb-industrial-design.
// Run from a normal Node 22+ shell (or Electron in Node mode):
//   node test/plugin.test.mjs
// Optional: set PCB_TEST_GERBER_DIR to a Gerber directory to exercise pcb_gerber_check too.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const pluginDir = path.resolve(here, '..')
const plugin = await import(pathToFileURL(path.join(pluginDir, 'index.js')).href)

const EXPECTED_TOOLS = [
  'pcb_audit', 'pcb_calc', 'pcb_eda', 'pcb_gerber_check', 'pcb_import', 'pcb_memory',
  'pcb_selftest', 'pcb_signal_check',
  'si_baseline', 'si_engines', 'si_ibis', 'si_mtl', 'si_rf',
]
const ALLOWED_SCHEMA_KEYS = new Set([
  'type', 'oneOf', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const',
  'description', 'title', 'default', 'examples',
])

let passed = 0
const ok = (label) => { passed += 1; console.log(`PASS  ${label}`) }

function checkSchema(node, where) {
  assert.equal(typeof node, 'object', `${where}: schema must be an object`)
  for (const key of Object.keys(node)) assert.ok(ALLOWED_SCHEMA_KEYS.has(key), `${where}: unsupported schema keyword ${key}`)
  if (node.properties) {
    assert.equal(node.type, 'object', `${where}: properties require type object`)
    for (const [child, schema] of Object.entries(node.properties)) checkSchema(schema, `${where}.${child}`)
    for (const required of node.required ?? []) assert.ok(required in node.properties, `${where}: required ${required} not declared`)
  }
  if (node.items) checkSchema(node.items, `${where}[]`)
  if (node.enum) assert.ok(node.enum.every(v => ['string', 'number', 'boolean', 'null'].includes(typeof v)), `${where}: enum must be scalar`)
}

function makeHarness(workspaceDir) {
  const tools = new Map()
  let skill
  let currentWorkspace = workspaceDir
  const ctx = {
    tools: { register(tool) { assert.ok(!tools.has(tool.name), `duplicate tool ${tool.name}`); tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    skills: { register(definition) { skill = definition; return () => { skill = undefined } } },
    get(name) {
      if (name === 'workingDirectory') return { get: () => currentWorkspace }
      return undefined
    },
  }
  plugin.apply(ctx, {})
  return { tools, skill: () => skill, setWorkspace(dir) { currentWorkspace = dir } }
}

const execContext = () => ({ agent: { session: { id: 'plugin-test' } }, signal: new AbortController().signal })

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'dsh-pcb-plugin-test-'))
const oldMemoryHome = process.env.PCB_MEMORY_HOME
const oldProfile = process.env.PCB_PROFILE
process.env.PCB_MEMORY_HOME = path.join(tempRoot, 'memory-home')
process.env.PCB_PROFILE = 'dsh-plugin-test'

try {
  assert.deepEqual(plugin.inject, ['tools', 'skills'])
  const harness = makeHarness(tempRoot)
  const tools = harness.tools
  assert.deepEqual([...tools.keys()].sort(), EXPECTED_TOOLS)
  ok('apply() registers exactly the 13 native tools')

  // The skill is loaded from the packaged copy, body without front matter, resources under the package.
  const skill = harness.skill()
  assert.ok(skill, 'skill registered')
  assert.equal(skill.name, 'pcb-industrial-design')
  assert.ok(skill.description.includes('PCB 工业级设计与评审'))
  assert.ok(skill.content.startsWith('# PCB 工业级设计：布局 · 布线 · DFM · 评审'), 'content starts at the body')
  assert.ok(!skill.content.startsWith('---'), 'front matter removed from model body')
  assert.ok(skill.content.includes('DSH 宿主补充说明'), 'host compatibility note appended')
  assert.equal(skill.resourceBase.kind, 'directory')
  assert.equal(skill.resourceBase.path, path.join(pluginDir, 'skill', 'pcb-industrial-design'))
  assert.equal(skill.source, 'bundled')
  assert.equal(skill.metadata.version, '1.9.0', 'packaged skill version comes from frontmatter metadata.version')
  assert.equal(readdirSync(path.join(skill.resourceBase.path, 'references')).filter(f => f.endsWith('.md')).length, 17)
  assert.equal(readdirSync(path.join(skill.resourceBase.path, 'scripts')).filter(f => f.endsWith('.py')).length, 21)
  for (const rel of [
    'references/01-placement.md', 'references/11-ad-cadence-adaptation.md',
    'references/12-si-detection.md', 'references/14-si-engines.md', 'references/17-ibis-ngspice-skrf.md',
    'scripts/pcb_calc.py', 'scripts/pcb_import.py', 'scripts/pcb_signal_check.py',
    'scripts/selftest_signal.py', 'scripts/selftest_v18.py',
    'scripts/si_timing.py', 'scripts/si_mtl.py', 'scripts/si_ibis.py',
    'scripts/si_rf.py', 'scripts/si_baseline.py', 'scripts/si_engines.py',
  ]) {
    assert.ok(existsSync(path.join(skill.resourceBase.path, rel)), `packaged ${rel} exists`)
  }
  ok('skill definition: name, description, body, resourceBase, source, v1.9.0 metadata & 17 refs / 21 scripts')

  for (const [toolName, tool] of tools) {
    assert.equal(tool.name, toolName)
    assert.ok(tool.description.length > 20, `${toolName} has a description`)
    assert.equal(tool.parameters.type, 'object')
    checkSchema(tool.parameters, `${toolName}.parameters`)
    checkSchema(tool.output.schema, `${toolName}.output`)
    assert.equal(typeof tool.output.render, 'function')
    assert.equal(typeof tool.execute, 'function')
  }
  ok('all tool parameter/output schemas use only the DSH enforced JSON Schema subset')

  // ---- pcb_calc ------------------------------------------------------------
  {
    const calc = tools.get('pcb_calc')
    const result = await calc.execute({ args: ['zdiff', '10', '9.7', '8.283', '4.4'] }, execContext())
    assert.equal(result.exitCode, 0)
    assert.match(result.stdout, /127\.9/)
    assert.match(result.stdout, /Z0=64\.7/)
    const rendered = calc.output.render({ args: [] }, result)
    assert.match(rendered[0].text, /127\.9/)
    const area = await calc.execute({ args: ['area', '0.30', '0.30', '--t', '0.12'] }, execContext())
    assert.equal(area.exitCode, 0)
    assert.match(area.stdout, /面积比 0\.62/)
    assert.match(area.stdout, /宽厚比 2\.50/)
    const compare = await calc.execute({ args: ['compare', '10', '9.7', '4.4', '--s', '8.283'] }, execContext())
    assert.equal(compare.exitCode, 0)
    assert.match(compare.stdout, /HJ|Wheeler|IPC-2141/)
    const bad = await calc.execute({ args: ['bogus-command'] }, execContext())
    assert.notEqual(bad.exitCode, 0)
    assert.match(calc.output.render({}, bad)[0].text, /\[exit code: \d+\]/)
    await assert.rejects(() => calc.execute({}, execContext()), /"args" is required/)
    ok('pcb_calc: zdiff 127.9 Ω, stencil area ratio, error path, render')
  }

  // ---- pcb_memory ----------------------------------------------------------
  {
    const memory = tools.get('pcb_memory')
    const projectDir = path.join(tempRoot, 'project')
    mkdirSync(projectDir, { recursive: true })
    harness.setWorkspace(projectDir)
    const run = args => memory.execute(args, execContext())

    let r = await run({ action: 'init' })
    assert.equal(r.exitCode, 0, r.stdout + r.stderr)
    r = await run({ action: 'remember', category: 'routing', level: 'never', rule: '电源线不得突变变细', evidence: 'dsh plugin test' })
    assert.equal(r.exitCode, 0, r.stdout + r.stderr)
    r = await run({ action: 'show' })
    assert.equal(r.exitCode, 0)
    assert.match(r.stdout, /电源线不得突变变细/)
    r = await run({ action: 'project', projectAction: 'set', kv: ['layers=4', 'board=plugin-test'] })
    assert.equal(r.exitCode, 0, r.stdout + r.stderr)
    r = await run({ action: 'project', projectAction: 'show' })
    assert.match(r.stdout, /layers: 4/); assert.match(r.stdout, /board: plugin-test/)
    r = await run({ action: 'log', entry: 'plugin test log entry' })
    assert.equal(r.exitCode, 0)
    r = await run({ action: 'list', listJson: true })
    assert.equal(r.exitCode, 0); assert.match(r.stdout, /电源线不得突变变细/)

    assert.ok(existsSync(path.join(process.env.PCB_MEMORY_HOME, 'profiles', 'dsh-plugin-test', 'habits.json')), 'personal habit stored under memory home')
    assert.ok(existsSync(path.join(projectDir, '.pcb-memory', 'project.json')), 'project facts stored under session workspace')
    assert.match(readFileSync(path.join(projectDir, '.pcb-memory', 'review-log.md'), 'utf8'), /plugin test log entry/)
    assert.ok(!existsSync(path.join(pluginDir, 'skill', '.pcb-memory')), 'memory never written into the plugin package')
    await assert.rejects(() => run({ action: 'remember' }), /"rule" is required/)
    await assert.rejects(() => run({ action: 'remember', rule: 'x', category: 'nonsense' }), /invalid category/)
    ok('pcb_memory: init → remember → show → project set/show → log → list, workspace/profile isolation')
  }

  // ---- pcb_audit (synthetic snapshot with the documented lines/vias/pads/comps shape) ----
  {
    const audit = tools.get('pcb_audit')
    const snapshot = path.join(tempRoot, 'synthetic-snapshot.json')
    writeFileSync(snapshot, JSON.stringify({
      lines: [
        { w: 40, net: '5V', x1: 0, y1: 0, x2: 1000, y2: 0, layer: '1' },
        { w: 10, net: '5V', x1: 1000, y1: 0, x2: 1100, y2: 0, layer: '1' },
        { w: 10, net: 'SIG', x1: 0, y1: 100, x2: 200, y2: 100, layer: '1' },
      ],
      vias: [
        { d: 24, h: 12, x: 10, y: 10, net: 'GND', layer: '1' },
        { d: 24, h: 12, x: 50, y: 50, net: '5V', layer: '1' },
      ],
      pads: [{ x: 10, y: 10, w: 20, h: 20, net: 'GND', layer: '1', hole: null }],
      comps: [{ id: 'U1', des: 'U1', layer: '1' }],
    }))
    const out = path.join(tempRoot, 'audit.json')
    const r = await audit.execute({ snapshot, jsonOut: out }, execContext())
    assert.equal(r.exitCode, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /图元: 线段 3 \| 过孔 2 \| 焊盘 1 \| 器件 1/)
    assert.match(r.stdout, /瓶颈段\(细于本网50%且长于3w\): 1 段/)
    assert.match(r.stdout, /过孔: 2 个/)
    assert.match(r.stdout, /GND 占比 50\.0%/)
    assert.match(r.stdout, /盘中孔候选: 同网 1 \/ 异网 0/)
    assert.ok(existsSync(out))
    const metrics = JSON.parse(readFileSync(out, 'utf8'))
    assert.equal(metrics.line_width.min_mil, 10)
    assert.equal(metrics.bottleneck.count, 1)
    assert.equal(metrics.via.uniformity_pct, 100)
    ok('pcb_audit: synthetic snapshot → line width, bottleneck, via uniformity, via-in-pad, JSON output')
  }

  // ---- pcb_gerber_check ----------------------------------------------------
  {
    const gerber = tools.get('pcb_gerber_check')
    const dir = process.env.PCB_TEST_GERBER_DIR
    if (dir && existsSync(dir)) {
      const out = path.join(tempRoot, 'gerber.json')
      const r = await gerber.execute({ gerberDir: dir, jsonOut: out }, execContext())
      assert.equal(r.exitCode, 0, r.stdout + r.stderr)
      assert.match(r.stdout, /丝印∩阻焊开窗\(顶层\): \d+ 簇/)
      assert.match(r.stdout, /顶层铜 vs 钢网:/)
      assert.match(r.stdout, /Drill_/)
      assert.ok(existsSync(out) && readFileSync(out, 'utf8').length > 100, 'gerber JSON result written')
      await assert.rejects(() => gerber.execute({ gerberDir: path.join(tempRoot, 'no-such-gerber') }, execContext()), /not found/)
      ok('pcb_gerber_check: Pillow geometry check on PCB_TEST_GERBER_DIR at default scale 50')
    } else {
      console.log('SKIP  pcb_gerber_check: set PCB_TEST_GERBER_DIR to an extracted Gerber directory to exercise it')
    }
  }

  // ---- pcb_eda -------------------------------------------------------------
  {
    const eda = tools.get('pcb_eda')
    const status = await eda.execute({ action: 'status' }, execContext())
    if (/gateway ONLINE/.test(status.stdout)) {
      assert.equal(status.exitCode, 0)
      assert.match(status.stdout, /gateway ONLINE, tools: \d+/)
      ok('pcb_eda: status reports the local EasyEDA gateway ONLINE')
    } else {
      console.log(`SKIP  pcb_eda: gateway not online here (exit ${status.exitCode}): ${status.stdout.split('\n')[0]}`)
    }
    await assert.rejects(() => eda.execute({ action: 'wipe-board' }, execContext()), /unknown action/)
  }

  // ---- v1.5–v1.9 added native tools --------------------------------------
  {
    const checks = [
      ['pcb_signal_check', ['--help'], /usage: pcb_signal_check\.py/],
      ['pcb_import', ['--help'], /usage: pcb_import\.py/],
      ['si_mtl', ['single', '--help'], /usage: si_mtl\.py single/],
      ['si_ibis', ['detect'], /ngspice:|ltspice:/],
      ['si_rf', ['detect'], /numpy/],
      ['si_baseline', ['list'], /ms_zero_t_hj/],
      ['si_engines', ['detect'], /detected_read_only/],
    ]
    for (const [toolName, argv, pattern] of checks) {
      const tool = tools.get(toolName)
      const r = await tool.execute({ args: argv }, execContext())
      assert.equal(r.exitCode, 0, `${toolName}: ${r.stdout + r.stderr}`)
      assert.match(r.stdout + r.stderr, pattern)
      await assert.rejects(() => tool.execute({}, execContext()), /"args" is required/)
    }
    ok('v1.5–v1.9 script tools: pcb_signal_check, pcb_import, si_mtl, si_ibis, si_rf, si_baseline, si_engines')

    const selftest = tools.get('pcb_selftest')
    const repo = await selftest.execute({ suite: 'repo' }, execContext())
    assert.equal(repo.exitCode, 0, repo.stdout + repo.stderr)
    assert.match(repo.stdout, /REPO CHECK OK/)
    assert.match(repo.stdout, /references 17 篇 \| scripts 21 个/)
    await assert.rejects(() => selftest.execute({ suite: 'bogus' }, execContext()), /unknown suite/)
    ok('pcb_selftest: repo gate on v1.9.0 (17 refs / 21 scripts) and invalid suite path')
  }

  console.log(`\nRESULT: ${passed} checks passed`)
} finally {
  if (oldMemoryHome === undefined) delete process.env.PCB_MEMORY_HOME
  else process.env.PCB_MEMORY_HOME = oldMemoryHome
  if (oldProfile === undefined) delete process.env.PCB_PROFILE
  else process.env.PCB_PROFILE = oldProfile
  rmSync(tempRoot, { recursive: true, force: true })
}
