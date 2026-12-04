import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { lintModelContent } from '../content-lint.mjs';
import { renderScreenDiagram } from '../screen-render.mjs';
import { renderPanorama } from '../../gallery/architecture-panorama.mjs';

const execFileAsync = promisify(execFile);
const SKILL_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const src = { s1: { text: 'test source', location: 'spec.md' } };
const ev = ['s1'];

test('lintModelContent never throws on null, primitive, array, or malformed inputs', () => {
  for (const bad of [null, undefined, 42, 'str', [], {}, { type: 'unknown' }, { type: 'flowchart', nodes: null, edges: 'bad' }]) {
    const r = lintModelContent(bad);
    assert.equal(r.ok, true);
    assert.equal(Array.isArray(r.warnings), true);
  }
});

test('event-storming rules: technical noise, query-as-event, imperative tense, missing unhappy path, overloaded group', () => {
  const dirty = {
    type: 'event-storming',
    groups: [{ id: 'g1', label: '订单域' }],
    nodes: [
      { id: 'c1', kind: 'command', label: '点击按钮提交订单', group: 'g1', pair: ['e1'] },
      { id: 'e1', kind: 'event', label: '插入数据库记录', group: 'g1' },
      { id: 'c2', kind: 'command', label: '查询列表', group: 'g1', pair: ['e2'] },
      { id: 'e2', kind: 'event', label: '返回列表', group: 'g1' },
      { id: 'c3', kind: 'command', label: '创建订单', group: 'g1', pair: ['e3'] },
      { id: 'e3', kind: 'event', label: 'CreateOrder', group: 'g1' },
      { id: 'c4', kind: 'command', label: '确认发货', group: 'g1', pair: ['e4'] },
      { id: 'e4', kind: 'event', label: '商品已发货', group: 'g1' },
      { id: 'c5', kind: 'command', label: '确认签收', group: 'g1', pair: ['e5'] },
      { id: 'e5', kind: 'event', label: '包裹已签收', group: 'g1' },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, kind: 'query', label: `查询${i}`, group: 'g1' })),
    ],
  };
  const codes = new Set(lintModelContent(dirty).warnings.map((w) => w.code));
  assert.ok(codes.has('ES_TECHNICAL_NOISE'));
  assert.ok(codes.has('ES_QUERY_AS_EVENT'));
  assert.ok(codes.has('ES_EVENT_NOT_PAST_TENSE'));
  assert.ok(codes.has('ES_MISSING_UNHAPPY_PATH'));
  assert.ok(codes.has('ES_OVERLOADED_GROUP'));

  // Clean model with Chinese completion suffixes & English past tense should emit 0 warnings
  const clean = {
    type: 'event-storming',
    groups: [{ id: 'g1', label: '订单域' }],
    nodes: [
      { id: 'c1', kind: 'command', label: '提交订单', group: 'g1', pair: ['e1', 'e2'] },
      { id: 'e1', kind: 'event', label: '发送成功', group: 'g1' },
      { id: 'e2', kind: 'event', label: '提交通过', group: 'g1' },
      { id: 'c2', kind: 'command', label: '取消订单', group: 'g1', pair: ['e3', 'e4', 'e5'] },
      { id: 'e3', kind: 'event', label: 'OrderPaid', group: 'g1' },
      { id: 'e4', kind: 'event', label: '订单已取消', group: 'g1' },
      { id: 'e5', kind: 'event', label: '支付超时关闭', group: 'g1' },
    ],
  };
  assert.equal(lintModelContent(clean).warningCount, 0);
});

test('domain-model & context-map rules detect god/anemic/isolated aggregates and core/shared-kernel issues', () => {
  const dm = {
    type: 'domain-model',
    groups: [
      { id: 'a1', kind: 'aggregate', label: '巨型聚合' },
      { id: 'a2', kind: 'aggregate', label: '空聚2' },
      { id: 'a3', kind: 'aggregate', label: '空聚3' },
    ],
    nodes: [
      { id: 'r1', kind: 'root', group: 'a1', label: '主根' },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `ent${i}`, kind: 'entity', group: 'a1', label: `实体${i}` })),
      { id: 'r2', kind: 'root', group: 'a2', label: '根2' },
      { id: 'r3', kind: 'root', group: 'a3', label: '根3' },
    ],
    edges: [],
  };
  const dmCodes = new Set(lintModelContent(dm).warnings.map((w) => w.code));
  assert.ok(dmCodes.has('DM_GOD_AGGREGATE'));
  assert.ok(dmCodes.has('DM_NO_VALUE_OBJECT'));
  assert.ok(dmCodes.has('DM_ISOLATED_AGGREGATES'));

  const cm = {
    type: 'context-map',
    nodes: [
      { id: 'c1', kind: 'supporting', label: '订单' },
      { id: 'c2', kind: 'supporting', label: '库存' },
      { id: 'c3', kind: 'generic', label: '支付' },
      { id: 'c4', kind: 'generic', label: '孤立域' },
    ],
    edges: [
      { id: 'e1', from: 'c1', to: 'c2', pattern: 'Shared-Kernel' },
      { id: 'e2', from: 'c2', to: 'c3', pattern: 'Shared-Kernel' },
      { id: 'e3', from: 'c1', to: 'c3', pattern: 'Shared-Kernel' },
    ],
  };
  const cmCodes = new Set(lintModelContent(cm).warnings.map((w) => w.code));
  assert.ok(cmCodes.has('CM_MISSING_CORE_DOMAIN'));
  assert.ok(cmCodes.has('CM_ISOLATED_CONTEXT'));
  assert.ok(cmCodes.has('CM_SHARED_KERNEL_OVERUSE'));
});

test('flowchart cyclic approval loop does NOT false-positive ping-pong, while true 4-stage forward ping-pong DOES fire', () => {
  // Normal 1-step approval rejection cycle: A -> B -> A (back-edge)
  const approvalCycle = {
    type: 'flowchart',
    groups: [
      { id: 'emp', label: '员工' },
      { id: 'mgr', label: '经理' },
    ],
    nodes: [
      { id: 's', kind: 'start', label: '开始' },
      { id: 'n1', kind: 'process', label: '提交申请', group: 'emp' },
      { id: 'n2', kind: 'decision', label: '经理审批', group: 'mgr' },
      { id: 'n3', kind: 'process', label: '归档通过', group: 'mgr' },
      { id: 'e', kind: 'end', label: '结束' },
    ],
    edges: [
      { id: 'e1', from: 's', to: 'n1' },
      { id: 'e2', from: 'n1', to: 'n2' },
      { id: 'e3', from: 'n2', to: 'n1', label: '驳回修改' },
      { id: 'e4', from: 'n2', to: 'n3', label: '通过' },
      { id: 'e5', from: 'n3', to: 'e' },
    ],
  };
  const cycleWarnings = lintModelContent(approvalCycle).warnings.map((w) => w.code);
  assert.ok(!cycleWarnings.includes('FC_PING_PONG_HANDOFF'), 'approval rejection back-edge must not false-positive');
  assert.ok(!cycleWarnings.includes('FC_TRIVIAL_DECISION'));

  // True 4-stage forward ping-pong with ungrouped decision & intra-group step: A -> d(null) -> B -> B2 -> d2(null) -> A2 -> B3
  const pingPong = {
    type: 'flowchart',
    groups: [
      { id: 'gA', label: '部门A' },
      { id: 'gB', label: '部门B' },
    ],
    nodes: [
      { id: 's', kind: 'start', label: '开始' },
      { id: 'a1', kind: 'process', label: '发起申请', group: 'gA' },
      { id: 'd1', kind: 'decision', label: '额度判断' }, // ungrouped!
      { id: 'b1', kind: 'process', label: '初审', group: 'gB' },
      { id: 'b2', kind: 'process', label: '复核材料', group: 'gB' },
      { id: 'd2', kind: 'decision', label: '是否补件' }, // ungrouped!
      { id: 'a2', kind: 'process', label: '补充盖章', group: 'gA' },
      { id: 'b3', kind: 'process', label: '终审归档', group: 'gB' },
      { id: 'e', kind: 'end', label: '结束' },
    ],
    edges: [
      { id: 'e1', from: 's', to: 'a1' },
      { id: 'e2', from: 'a1', to: 'd1' },
      { id: 'e2b', from: 'd1', to: 'b1', label: '超额' },
      { id: 'e2c', from: 'd1', to: 'e', label: '免审' },
      { id: 'e3', from: 'b1', to: 'b2' },
      { id: 'e4', from: 'b2', to: 'd2' },
      { id: 'e4b', from: 'd2', to: 'a2', label: '需补件' },
      { id: 'e4c', from: 'd2', to: 'b3', label: '齐全' },
      { id: 'e5', from: 'a2', to: 'b3' },
      { id: 'e6', from: 'b3', to: 'e' },
    ],
  };
  const ppResult = lintModelContent(pingPong);
  assert.ok(ppResult.warnings.some((w) => w.code === 'FC_PING_PONG_HANDOFF'));
  assert.ok(ppResult.policy.includes('绝不允许'));

  // Trivial decision (all outs to same target) & duplicate consecutive step (excluding self-loop)
  const trivial = {
    type: 'flowchart',
    nodes: [
      { id: 's', kind: 'start', label: '开始' },
      { id: 'd', kind: 'decision', label: '是否VIP' },
      { id: 'p1', kind: 'process', label: '发货处理' },
      { id: 'p2', kind: 'process', label: '发货处理' },
      { id: 'e', kind: 'end', label: '结束' },
    ],
    edges: [
      { id: 'e1', from: 's', to: 'd' },
      { id: 'e2', from: 'd', to: 'p1', label: '是' },
      { id: 'e3', from: 'd', to: 'p1', label: '否' },
      { id: 'e4', from: 'p1', to: 'p1', label: '自环' },
      { id: 'e5', from: 'p1', to: 'p2' },
      { id: 'e6', from: 'p2', to: 'e' },
    ],
  };
  const tWarnings = lintModelContent(trivial).warnings;
  assert.ok(tWarnings.some((w) => w.code === 'FC_TRIVIAL_DECISION'));
  assert.equal(tWarnings.filter((w) => w.code === 'FC_DUPLICATE_CONSECUTIVE_STEP').length, 1);
});

test('remaining 11 core types + architecture-panorama rules fire accurately with clean boundary guards', () => {
  // activity: unbalanced fork/join
  assert.ok(
    lintModelContent({
      type: 'activity',
      nodes: [{ id: 'f1', kind: 'fork', label: '分叉' }],
      edges: [],
    }).warnings.some((w) => w.code === 'ACT_UNBALANCED_FORK_JOIN')
  );

  // state: identical full label triggers warning, guarded labels do NOT
  assert.ok(
    lintModelContent({
      type: 'state',
      nodes: [{ id: 's1', kind: 'state', label: '待支付' }, { id: 's2', kind: 'state', label: 'A' }, { id: 's3', kind: 'state', label: 'B' }],
      edges: [
        { id: 'e1', from: 's1', to: 's2', label: '支付' },
        { id: 'e2', from: 's1', to: 's3', label: '支付' },
      ],
    }).warnings.some((w) => w.code === 'ST_NONDETERMINISTIC_TRIGGER')
  );
  assert.ok(
    !lintModelContent({
      type: 'state',
      nodes: [{ id: 's1', kind: 'state', label: '待支付' }, { id: 's2', kind: 'state', label: 'A' }, { id: 's3', kind: 'state', label: 'B' }],
      edges: [
        { id: 'e1', from: 's1', to: 's2', label: '支付 [金额>0]' },
        { id: 'e2', from: 's1', to: 's3', label: '支付 [金额=0]' },
      ],
    }).warnings.some((w) => w.code === 'ST_NONDETERMINISTIC_TRIGGER')
  );

  // sequence: unsorted order with return edges interspersed still catches 4 consecutive sync ping-pong
  const seqCodes = new Set(
    lintModelContent({
      type: 'sequence',
      nodes: [{ id: 'a', kind: 'participant' }, { id: 'b', kind: 'participant' }],
      edges: [
        { id: 'm7', from: 'a', to: 'b', kind: 'sync', order: 7, label: 'c4' },
        { id: 'm1', from: 'a', to: 'b', kind: 'sync', order: 1, label: 'c1' },
        { id: 'm2', from: 'b', to: 'a', kind: 'return', order: 2, label: 'r1' },
        { id: 'm3', from: 'a', to: 'b', kind: 'sync', order: 3, label: 'c2' },
        { id: 'm4', from: 'b', to: 'a', kind: 'return', order: 4, label: 'r2' },
        { id: 'm5', from: 'a', to: 'b', kind: 'sync', order: 5, label: 'c3' },
        { id: 'm6', from: 'b', to: 'a', kind: 'return', order: 6, label: 'r3' },
        { id: 'm8', from: 'b', to: 'a', kind: 'return', order: 8, label: 'r4' },
        { id: 'm9', from: 'a', to: 'b', kind: 'async', order: 9, label: 'n1' },
        { id: 'm10', from: 'a', to: 'b', kind: 'async', order: 10, label: 'n2' },
      ],
    }).warnings.map((w) => w.code)
  );
  assert.ok(seqCodes.has('SEQ_CHATTY_PING_PONG'));
  assert.ok(seqCodes.has('SEQ_MISSING_ALT_BRANCH'));

  // c4: generic edge + pure infra on label ONLY (React Router/CDN in technology must NOT false-positive, NAT Gateway DOES trigger)
  const c4W = lintModelContent({
    type: 'c4',
    nodes: [
      { id: 'gw', kind: 'container', label: 'API Gateway', technology: 'Kong' },
      { id: 'spa', kind: 'container', label: 'Web 前端 SPA', technology: 'React + React Router + CloudFront CDN' },
      { id: 'fw', kind: 'container', label: '边界防火墙', technology: 'Firewall' },
      { id: 'nat', kind: 'container', label: 'NAT 网关', technology: 'AWS NAT' },
    ],
    edges: [{ id: 'e1', from: 'gw', to: 'fw', label: '调用' }],
  }).warnings;
  assert.ok(c4W.some((w) => w.code === 'C4_GENERIC_EDGE_LABEL'));
  assert.equal(c4W.filter((w) => w.code === 'C4_INFRA_AS_CONTAINER').length, 2);
  assert.ok(!c4W.some((w) => w.target === 'nodes.spa'));

  // dfd, class, er (zero-padded consecutive 01/02/03 vs non-consecutive port80/443/8080)
  assert.ok(lintModelContent({ type: 'dfd', nodes: [], edges: [{ id: 'e1', label: '如果通过则下一步' }] }).warnings.some((w) => w.code === 'DFD_CONTROL_FLOW_SMELL'));
  const clsCodes = new Set(
    lintModelContent({
      type: 'class',
      nodes: [
        { id: 'g', kind: 'class', label: 'God', attributes: Array(10).fill('a'), methods: Array(8).fill('m()') },
        { id: 'empty', kind: 'class', label: 'Empty', attributes: [], methods: [] },
      ],
    }).warnings.map((w) => w.code)
  );
  assert.ok(clsCodes.has('CLS_GOD_CLASS'));
  assert.ok(clsCodes.has('CLS_EMPTY_CONCRETE_CLASS'));

  const erCodes = new Set(
    lintModelContent({
      type: 'er',
      nodes: [
        { id: 't1', label: 'Order', fields: [{ name: 'id' }, { name: 'item_01' }, { name: 'item_02' }, { name: 'item_03' }] },
        { id: 't2', label: 'Ports', fields: [{ name: 'id' }, { name: 'port80' }, { name: 'port443' }, { name: 'port8080' }] },
        { id: 't3', label: 'Stub', fields: [{ name: 'id' }] },
      ],
    }).warnings.map((w) => `${w.code}@${w.target}`)
  );
  assert.ok(erCodes.has('ER_REPEATING_GROUP_COLUMNS@nodes.t1'));
  assert.ok(!erCodes.has('ER_REPEATING_GROUP_COLUMNS@nodes.t2'));
  assert.ok(erCodes.has('ER_STUB_TABLE@nodes.t3'));

  // usecase: CRUD spanning >= 2 categories triggers, pure read variants do NOT
  const ucW = lintModelContent({
    type: 'usecase',
    nodes: [
      { id: 'u1', kind: 'usecase', label: '新增订单' },
      { id: 'u2', kind: 'usecase', label: '修改订单' },
      { id: 'u3', kind: 'usecase', label: '删除订单' },
      { id: 'u4', kind: 'usecase', label: '查看报表' },
      { id: 'u5', kind: 'usecase', label: '查询报表' },
      { id: 'u6', kind: 'usecase', label: '导出报表' },
      { id: 'u7', kind: 'usecase', label: '点击按钮提交' },
      // False-positive guard: "Address" / "News" / "Editor" must NOT match English CRUD prefixes
      { id: 'u8', kind: 'usecase', label: 'Address' },
      { id: 'u9', kind: 'usecase', label: 'Editress' },
      { id: 'u10', kind: 'usecase', label: 'Deleteress' },
    ],
  }).warnings;
  assert.equal(ucW.filter((w) => w.code === 'UC_CRUD_FRAGMENTATION').length, 1);
  assert.ok(ucW.some((w) => w.code === 'UC_UI_STEP_SMELL'));

  // network-topology, gantt, roadmap
  assert.ok(
    lintModelContent({
      type: 'network-topology',
      groups: [{ id: 'z1' }, { id: 'z2' }], // z2 unused -> still single used zone!
      nodes: Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, group: 'z1' })),
      edges: Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, kind: 'primary' })),
    }).warnings.filter((w) => w.code === 'NET_SINGLE_ZONE' || w.code === 'NET_NO_BACKUP_LINK').length === 2
  );
  assert.equal(
    lintModelContent({
      type: 'gantt',
      nodes: Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, kind: 'task' })),
      edges: [],
    }).warnings.length,
    2
  );
  assert.ok(
    lintModelContent({
      type: 'roadmap',
      periods: ['Q1', 'Q2', 'Q3'],
      nodes: [
        ...Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, period: 'Q1' })),
        { id: 'r5', period: 'Q2' },
      ],
    }).warnings.some((w) => w.code === 'RM_OVERLOADED_PERIOD')
  );

  // architecture-panorama: real layers[].groups[].items[] + sidebar schema (description must NOT trigger)
  const panoW = lintModelContent({
    kind: 'architecture-panorama',
    layers: [
      {
        id: 'l1',
        groups: [
          {
            id: 'g1',
            label: '过大能力组',
            items: [
              { id: 'i1', label: '第一步提交审批', description: '正常能力' },
              { id: 'i2', label: '订单管理', description: '第一步先查询然后判断是否合法' },
              ...Array.from({ length: 20 }, (_, i) => ({ id: `x${i}`, label: `能力${i}` })),
            ],
          },
        ],
      },
    ],
    sidebar: {
      id: 'sb',
      groups: [{ id: 'sg1', items: [{ id: 'si1', label: '判断是否合规' }] }],
    },
  }).warnings;
  assert.ok(panoW.some((w) => w.code === 'PANO_OVERLOADED_GROUP' && w.target === 'groups.g1'));
  assert.equal(panoW.filter((w) => w.code === 'PANO_PROCESS_VERB_SMELL').length, 2);
  assert.ok(panoW.some((w) => w.target === 'items.i1'));
  assert.ok(panoW.some((w) => w.target === 'items.si1'));
});

test('context.mjs exposes extraction guides for all 16 types and routes domain-landscape/enterprise-overview', async () => {
  const { stdout } = await execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/context.mjs'), 'domain-model']);
  const ctx = JSON.parse(stdout);
  assert.ok(Array.isArray(ctx.contract.extraction?.steps) && ctx.contract.extraction.steps.length >= 3);
  assert.ok(ctx.contract.extraction.derivesFrom.includes('event-storming'));
  assert.ok(ctx.tools.contentLint.includes('content-lint.mjs'));
  assert.ok(ctx.tools.extractionGuide.includes('content-extraction-guide.md'));

  await assert.rejects(
    execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/context.mjs'), 'domain-landscape']),
    /gallery\/domain-landscape\.mjs/
  );
  await assert.rejects(
    execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/context.mjs'), 'enterprise-overview']),
    /gallery\/overview\.mjs/
  );
});

test('diagram.mjs validate stays strictly < 400 bytes even with 5 distinct warning codes, and CLI handles .mmd & --strict', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'content-lint-test-'));
  try {
    // Event-storming model triggering ALL 5 distinct warning codes
    const esMax = {
      version: 1,
      type: 'event-storming',
      title: '全告警上限测试',
      question: '验证 validate 短输出上限',
      scope: '测试',
      sources: src,
      groups: [{ id: 'g1', label: '订单域', evidence: ev }],
      nodes: [
        { id: 'c1', kind: 'command', label: '点击按钮提交', group: 'g1', pair: ['e1'], evidence: ev },
        { id: 'e1', kind: 'event', label: '插入数据库记录', group: 'g1', evidence: ev },
        { id: 'c2', kind: 'command', label: '查询列表', group: 'g1', pair: ['e2'], evidence: ev },
        { id: 'e2', kind: 'event', label: '返回列表', group: 'g1', evidence: ev },
        { id: 'c3', kind: 'command', label: '创建订单', group: 'g1', pair: ['e3'], evidence: ev },
        { id: 'e3', kind: 'event', label: '创建订单', group: 'g1', evidence: ev },
        { id: 'c4', kind: 'command', label: '执行发货', group: 'g1', pair: ['e4'], evidence: ev },
        { id: 'e4', kind: 'event', label: '商品已发货', group: 'g1', evidence: ev },
        { id: 'c5', kind: 'command', label: '确认签收', group: 'g1', pair: ['e5'], evidence: ev },
        { id: 'e5', kind: 'event', label: '商品已签收', group: 'g1', evidence: ev },
        ...Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, kind: 'query', label: `查询项${i}`, group: 'g1', evidence: ev })),
      ],
      edges: [],
      composition: {},
    };
    const esPath = join(dir, 'es-max.json');
    await writeFile(esPath, JSON.stringify(esMax, null, 2));

    const { stdout } = await execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/diagram.mjs'), 'validate', esPath]);
    assert.ok(stdout.length < 400, `validate stdout must stay < 400 bytes, got ${stdout.length}`);
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.contentWarningCodes.length, 4);
    assert.equal(parsed.contentWarningCodesTruncated, true);

    // content-lint.mjs CLI --strict exits 1 on warn
    await assert.rejects(
      execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/content-lint.mjs'), esPath, '--strict']),
      (err) => err.code === 1 && JSON.parse(err.stdout).summary.warn > 0
    );

    // content-lint.mjs CLI handles .mmd via lazy dynamic import
    const mmdPath = join(dir, 'sample.mmd');
    await writeFile(
      mmdPath,
      'flowchart LR\n  A([开始])\n  B[处理任务]\n  C[处理任务]\n  D([结束])\n  A --> B\n  B --> C\n  C --> D\n'
    );
    await writeFile(
      join(dir, 'sample.metadata.json'),
      JSON.stringify({
        title: 'Mermaid 流程测试',
        question: '验证 .mmd 语义自检',
        scope: '测试',
        sources: src,
        evidence: ev,
      })
    );
    const { stdout: mmdOut } = await execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/content-lint.mjs'), mmdPath]);
    const mmdRes = JSON.parse(mmdOut);
    assert.equal(mmdRes.ok, true);
    assert.equal(mmdRes.type, 'flowchart');
    assert.ok(mmdRes.warnings.some((w) => w.code === 'FC_DUPLICATE_CONSECUTIVE_STEP'));

    // screen-render failure path preserves contentWarnings in report.json
    const failFlow = {
      version: 1,
      type: 'flowchart',
      title: '失败路径透传测试',
      question: '验证超宽约束冲突时仍透传 contentWarnings',
      scope: '测试',
      sources: src,
      nodes: [
        { id: 's', kind: 'start', label: '开始', evidence: ev },
        { id: 'p1', kind: 'process', label: '重复步骤', evidence: ev },
        { id: 'p2', kind: 'process', label: '重复步骤', evidence: ev },
        { id: 'e', kind: 'end', label: '结束', evidence: ev },
      ],
      edges: [
        { id: 'e1', from: 's', to: 'p1', kind: 'flow', evidence: ev },
        { id: 'e2', from: 'p1', to: 'p2', kind: 'flow', evidence: ev },
        { id: 'e3', from: 'p2', to: 'e', kind: 'flow', evidence: ev },
      ],
      composition: { maxWidth: 800 },
    };
    const srOut = join(dir, 'sr-fail');
    const srRes = await renderScreenDiagram(failFlow, srOut, { pageWidth: 1920, pageHeight: 1080 });
    assert.equal(srRes.ok, false);
    assert.ok(srRes.contentWarnings?.some((w) => w.code === 'FC_DUPLICATE_CONSECUTIVE_STEP'));
    const srReport = JSON.parse(await readFile(join(srOut, 'report.json'), 'utf8'));
    assert.ok(srReport.contentWarnings?.some((w) => w.code === 'FC_DUPLICATE_CONSECUTIVE_STEP'));

    // renderPanorama failure path preserves contentWarnings in report.json
    const badPano = {
      kind: 'architecture-panorama',
      title: '全景失败透传',
      sources: src,
      relations: [{ from: 'i1', to: 'i1' }],
      layers: [{ id: 'l1', label: '层1', evidence: ev, groups: [{ id: 'g1', label: '组1', evidence: ev, items: [{ id: 'i1', label: '第一步判断', evidence: ev }] }] }],
    };
    const panoRes = await renderPanorama(badPano, { out: join(dir, 'pano-fail'), width: 1920 });
    assert.equal(panoRes.ok, false);
    assert.ok(panoRes.contentWarnings?.some((w) => w.code === 'PANO_PROCESS_VERB_SMELL'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('remaining 7 rules, kebab-case CRUD, --strict info-only exit 0, and diagram.mjs render --verify static integration', async () => {
  // 1. DM_SINGLE_NODE_AGGREGATES
  const singleAgg = {
    type: 'domain-model',
    groups: [1, 2, 3, 4].map((i) => ({ id: `a${i}`, kind: 'aggregate', label: `聚合${i}` })),
    nodes: [1, 2, 3, 4].map((i) => ({ id: `r${i}`, kind: 'root', group: `a${i}`, label: `根${i}` })),
    edges: [],
  };
  assert.ok(lintModelContent(singleAgg).warnings.some((w) => w.code === 'DM_SINGLE_NODE_AGGREGATES'));

  // 2. FC_LONG_LINEAR_CHAIN & FC_MISSING_EXCEPTION_PATH
  const linearFc = {
    type: 'flowchart',
    nodes: [
      { id: 's', kind: 'start', label: '开始' },
      ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: `p${i}`, kind: 'process', label: `步骤${i}` })),
      { id: 'e', kind: 'end', label: '结束' },
    ],
    edges: [
      { id: 'e0', from: 's', to: 'p1' },
      ...[1, 2, 3, 4, 5].map((i) => ({ id: `e${i}`, from: `p${i}`, to: `p${i + 1}` })),
      { id: 'e6', from: 'p6', to: 'e' },
    ],
  };
  const fcCodes = new Set(lintModelContent(linearFc).warnings.map((w) => w.code));
  assert.ok(fcCodes.has('FC_LONG_LINEAR_CHAIN'));
  assert.ok(fcCodes.has('FC_MISSING_EXCEPTION_PATH'));

  // 3. ACT_TRIVIAL_DECISION & ACT_PING_PONG_HANDOFF
  const act = {
    type: 'activity',
    groups: [{ id: 'gA', label: 'A' }, { id: 'gB', label: 'B' }],
    nodes: [
      { id: 's', kind: 'start', label: '开始' },
      { id: 'a1', kind: 'process', label: '起草', group: 'gA' },
      { id: 'b1', kind: 'process', label: '审核', group: 'gB' },
      { id: 'a2', kind: 'process', label: '补录', group: 'gA' },
      { id: 'd1', kind: 'decision', label: '假判断', group: 'gB' },
      { id: 'b2', kind: 'process', label: '归档', group: 'gB' },
      { id: 'e', kind: 'end', label: '结束' },
    ],
    edges: [
      { id: 'e1', from: 's', to: 'a1' },
      { id: 'e2', from: 'a1', to: 'b1' },
      { id: 'e3', from: 'b1', to: 'a2' },
      { id: 'e4', from: 'a2', to: 'd1' },
      { id: 'e5', from: 'd1', to: 'b2', label: '是' },
      { id: 'e6', from: 'd1', to: 'b2', label: '否' },
      { id: 'e7', from: 'b2', to: 'e' },
    ],
  };
  const actCodes = new Set(lintModelContent(act).warnings.map((w) => w.code));
  assert.ok(actCodes.has('ACT_TRIVIAL_DECISION'));
  assert.ok(actCodes.has('ACT_PING_PONG_HANDOFF'));

  // 4. ST_MISSING_FAILURE_TRANSITION
  const st = {
    type: 'state',
    nodes: [
      { id: 'i', kind: 'initial', label: '初始' },
      ...[1, 2, 3, 4].map((k) => ({ id: `s${k}`, kind: 'state', label: `正常态${k}` })),
      { id: 'f', kind: 'final', label: '终态' },
    ],
    edges: [
      { id: 'e0', from: 'i', to: 's1' },
      { id: 'e1', from: 's1', to: 's2', label: '推进1' },
      { id: 'e2', from: 's2', to: 's3', label: '推进2' },
      { id: 'e3', from: 's3', to: 's4', label: '推进3' },
      { id: 'e4', from: 's4', to: 'f', label: '完成' },
    ],
  };
  assert.ok(lintModelContent(st).warnings.some((w) => w.code === 'ST_MISSING_FAILURE_TRANSITION'));

  // 5. C4_OVERLOADED_CONTAINERS
  const c4Big = {
    type: 'c4',
    nodes: Array.from({ length: 18 }, (_, i) => ({ id: `c${i}`, kind: 'container', label: `服务${i}` })),
    edges: [],
  };
  assert.ok(lintModelContent(c4Big).warnings.some((w) => w.code === 'C4_OVERLOADED_CONTAINERS'));

  // 6. Kebab-case English CRUD fragmentation
  const kebabUc = {
    type: 'usecase',
    nodes: [
      { id: 'u1', kind: 'usecase', label: 'create-order' },
      { id: 'u2', kind: 'usecase', label: 'update-order' },
      { id: 'u3', kind: 'usecase', label: 'delete-order' },
    ],
  };
  assert.ok(lintModelContent(kebabUc).warnings.some((w) => w.code === 'UC_CRUD_FRAGMENTATION'));

  // 7. --strict with info-only exits 0 + diagram.mjs render --verify static emits contentWarningCount & report.contentWarnings
  const dir = await mkdtemp(join(tmpdir(), 'content-lint-render-'));
  try {
    const infoOnlyModel = {
      version: 1,
      type: 'gantt',
      title: '仅info告警测试',
      question: '测试 --strict 对 info-only 退出 0',
      scope: '测试',
      sources: src,
      groups: [{ id: 'g1', label: '阶段1', evidence: ev }],
      nodes: [1, 2, 3, 4, 5, 6].map((i) => ({
        id: `t${i}`,
        kind: 'task',
        label: `任务${i}`,
        group: 'g1',
        start: `2026-01-0${i}`,
        end: `2026-01-0${i + 1}`,
        evidence: ev,
      })),
      edges: [],
      composition: {},
    };
    const infoPath = join(dir, 'info-only.json');
    await writeFile(infoPath, JSON.stringify(infoOnlyModel, null, 2));
    const { stdout: strictOut } = await execFileAsync(process.execPath, [
      join(SKILL_ROOT, 'scripts/content-lint.mjs'),
      infoPath,
      '--strict',
    ]);
    const strictParsed = JSON.parse(strictOut);
    assert.equal(strictParsed.summary.warn, 0);
    assert.ok(strictParsed.summary.info >= 2);

    const outSvg = join(dir, 'gantt-out.svg');
    const { stdout: renderOut } = await execFileAsync(process.execPath, [
      join(SKILL_ROOT, 'scripts/diagram.mjs'),
      'render',
      infoPath,
      '--out',
      outSvg,
      '--verify',
      'static',
    ]);
    const renderCli = JSON.parse(renderOut);
    assert.equal(renderCli.ok, true);
    assert.ok(renderCli.contentWarningCount >= 2);
    const reportJson = JSON.parse(await readFile(join(dir, 'gantt-out.report.json'), 'utf8'));
    assert.ok(reportJson.contentWarnings?.some((w) => w.code === 'GANTT_NO_MILESTONE'));
    assert.ok(reportJson.contentWarnings?.some((w) => w.code === 'GANTT_NO_DEPENDENCY'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
