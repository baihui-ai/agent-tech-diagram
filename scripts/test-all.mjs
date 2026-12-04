#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

function usage() {
  console.log(
    'test-all.mjs [--out DIRECTORY] [--quick] [--help]\n' +
    '统一测试入口：依次执行 unit（scripts/tests/*.test.mjs）、assets、contracts、gallery；\n' +
    '默认附加执行全量 matrix（15图型×12主题×手绘/规整）；使用 --quick 跳过耗时 matrix 用于日常快速回归。'
  );
}

function parseTapSummary(stdout) {
  const pick = (name) => {
    const matches = [...stdout.matchAll(new RegExp(`^#\\s+${name}\\s+(\\d+)\\s*$`, 'gm'))];
    return matches.length ? Number(matches.at(-1)[1]) : null;
  };
  const tests = pick('tests');
  const pass = pick('pass');
  const fail = pick('fail');
  const cancelled = pick('cancelled') ?? 0;
  return {
    tests,
    passed: pass,
    failed: fail === null ? null : fail + cancelled,
  };
}

async function runProcess(cmd, args, { captureStdout = false } = {}) {
  return await new Promise((accept, reject) => {
    const child = spawn(cmd, args, {
      stdio: captureStdout ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    });
    let stdout = '';
    if (captureStdout && child.stdout) {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
        process.stdout.write(chunk);
      });
    }
    child.on('error', reject);
    child.on('close', (code, signal) => {
      accept({ exit: code ?? (signal ? 1 : 0), signal: signal ?? null, stdout });
    });
  });
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      out: { type: 'string' },
      quick: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
    allowPositionals: false,
    strict: true,
  }));
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message }));
  process.exit(1);
}

if (values.help) {
  usage();
  process.exit(0);
}

const quick = Boolean(values.quick);
const out = resolve(values.out ?? 'diagrams/full-evaluation');
await mkdir(out, { recursive: true });

const testsDirUrl = new URL('./tests/', import.meta.url);
const testFiles = (await readdir(testsDirUrl))
  .filter((name) => name.endsWith('.test.mjs'))
  .sort()
  .map((name) => fileURLToPath(new URL('./tests/' + name, import.meta.url)));

if (testFiles.length === 0) {
  console.error(JSON.stringify({ ok: false, error: '未在 scripts/tests/ 发现任何 .test.mjs 单元测试文件' }));
  process.exit(1);
}

const stages = [
  {
    id: 'unit',
    kind: 'unit',
    args: ['--test', '--test-reporter=tap', ...testFiles],
    result: 'unit/results.json',
  },
  {
    id: 'assets',
    kind: 'script',
    url: new URL('./check-assets.mjs', import.meta.url),
    args: ['--out', resolve(out, 'assets')],
    result: 'assets/asset-checks.json',
  },
  {
    id: 'contracts',
    kind: 'script',
    url: new URL('./check-contracts.mjs', import.meta.url),
    args: ['--out', resolve(out, 'contracts')],
    result: 'contracts/results.json',
  },
  {
    id: 'gallery',
    kind: 'script',
    url: new URL('../gallery/check.mjs', import.meta.url),
    args: ['--out', resolve(out, 'gallery')],
    result: 'gallery/results.json',
  },
  ...(!quick
    ? [
        {
          id: 'matrix',
          kind: 'script',
          url: new URL('./evaluate.mjs', import.meta.url),
          args: [
            '--out',
            resolve(out, 'matrix'),
            '--extra-cases',
            fileURLToPath(new URL('../evals/pipeline/extended/', import.meta.url)),
          ],
          result: 'matrix/results.json',
        },
      ]
    : []),
];

const results = [];
for (const stage of stages) {
  console.log('开始 ' + stage.id);
  const resultPath = resolve(out, stage.result);
  await mkdir(dirname(resultPath), { recursive: true });
  await rm(resultPath, { force: true });

  const started = Date.now();
  let run;
  let report;

  if (stage.kind === 'unit') {
    run = await runProcess(process.execPath, stage.args, { captureStdout: true });
    const tap = parseTapSummary(run.stdout);
    const parsedFailed = tap.failed ?? (run.exit === 0 && !run.signal ? 0 : 1);
    const zeroTests = (tap.tests ?? 0) === 0;
    const failed = run.exit !== 0 || run.signal || zeroTests ? Math.max(1, parsedFailed) : parsedFailed;
    const passed = tap.passed ?? 0;
    report = {
      tests: tap.tests ?? passed + failed,
      passed,
      failed,
      files: testFiles,
      exit: run.exit,
      signal: run.signal,
    };
    await writeFile(resultPath, JSON.stringify(report, null, 2) + '\n');
  } else {
    run = await runProcess(process.execPath, [fileURLToPath(stage.url), ...stage.args]);
    try {
      report = JSON.parse(await readFile(resultPath, 'utf8'));
    } catch {
      report = { passed: 0, failed: 1, error: '缺少本次结果' };
    }
    if (run.exit !== 0 || run.signal) {
      report.failed = Math.max(1, report.failed ?? 0);
    }
  }

  results.push({
    stage: stage.id,
    exit: run.exit,
    ...(run.signal ? { signal: run.signal } : {}),
    seconds: Number(((Date.now() - started) / 1000).toFixed(3)),
    passed: report.passed ?? 0,
    failed: report.failed ?? 1,
    ...(report.sourceStable !== undefined ? { sourceStable: report.sourceStable } : {}),
    result: resultPath,
  });
}

const report = {
  mode: quick ? 'quick' : 'full',
  scope: quick
    ? '快速回归（--quick）：unit 单元测试 + assets 资产 + contracts 15图型契约 + gallery 画廊/拱桥/动效；已跳过 matrix 全量矩阵评测，正式发版验收请运行无 --quick 的全量模式'
    : '全量正式管线：unit 单元测试 + assets 资产 + contracts 15图型契约 + gallery 画廊/拱桥/动效 + matrix 15图型×12主题×手绘/规整矩阵；不提供HTML动画/GIF；事实真实性仍须对照来源审查',
  ok: results.every((r) => r.exit === 0 && !r.signal && r.failed === 0 && r.sourceStable !== false),
  passed: results.reduce((sum, r) => sum + (r.passed ?? 0), 0),
  failed: results.reduce((sum, r) => sum + (r.failed ?? 1), 0),
  stages: results,
};

await writeFile(resolve(out, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exitCode = 1;
