#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_SCAN = 500;
const MAX_SCAN_EDGES = 1000;
const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const MAX_PAIR_STATES_PER_NODE = 8;

const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '');

function detectType(model) {
  if (!model || typeof model !== 'object' || Array.isArray(model)) return null;
  if (
    model.type === 'architecture-panorama' ||
    model.kind === 'architecture-panorama' ||
    model.kind === 'capability-map'
  ) {
    return 'architecture-panorama';
  }
  return typeof model.type === 'string' && model.type.trim() ? model.type.trim() : null;
}

const ES_TECH_NOISE_RE = /(点击按钮|按下按钮|打开弹窗|关闭弹窗|前端渲染|页面跳转|插入数据库|写入数据库|更新数据库|删除表记录|更新表|写\s*mysql|写\s*redis|redis\s*缓存|button\s*clicked|row\s*inserted|record\s*updated|table\s*updated)/i;
const ES_QUERY_EVENT_RE = /(返回列表|查询结果|已查询|已获取列表|列表已返回|数据已查询|query\s*result|fetched\s*list|list\s*returned)/i;
const ES_CN_DONE_RE = /(已|完成|完毕|成功|失败|超时|取消|拒绝|生效|生成|关闭|触发|扣减|释放|通过|结束|驳回|异常|回滚|拦截|锁定|到账|签收|发货|退回|失效|作废|确认|创建后|下单后|支付后)/;
const ES_EN_DONE_RE = /(\b\w+ed\b|(?:[a-z][a-z0-9]*)(?:ed|Paid|Sent|Sold|Frozen|Written|Built|Made|Done|Closed|Expired|Failed|Rejected|Cancelled|Canceled|Approved|Settled|Shipped|Created|Placed|Updated|Deleted|Triggered|Completed|Confirmed)\b|\b(?:paid|sent|sold|frozen|written|built|made|done|closed|expired|failed|rejected|cancelled|canceled|approved|settled|shipped)\b)/;
const ES_CN_IMPERATIVE_RE = /^(创建|提交|修改|更新|删除|执行|处理|发送|查询|获取|校验|保存|发起|新增|编辑)/;
const ES_EN_IMPERATIVE_RE = /^(?:[Cc]reate|[Ss]ubmit|[Uu]pdate|[Dd]elete|[Ss]end|[Ee]xecute|[Pp]rocess|[Qq]uery|[Ff]etch|[Ss]ave|[Aa]dd|[Ee]dit)(?:\s|[A-Z]|_|-)/;
const UNHAPPY_RE = /(失败|拒绝|取消|超时|异常|退回|驳回|补偿|冲正|失效|回滚|作废|拦截|兜底|重试|降级|冻结|关闭|fail|failed|reject|rejected|cancel|cancelled|canceled|timeout|error|expired|rollback|compensat|retry|abort|denied|declined|void)/i;

function lintEventStorming(nodes, groups, add) {
  const events = nodes.filter((n) => n?.kind === 'event');
  const groupCounts = new Map();
  for (const n of nodes) {
    if (n?.group) groupCounts.set(n.group, (groupCounts.get(n.group) ?? 0) + 1);
    const label = String(n?.label ?? '').trim();
    if (!label) continue;
    if (ES_TECH_NOISE_RE.test(label)) {
      add(
        'ES_TECHNICAL_NOISE',
        'warn',
        `nodes.${n.id ?? 'unknown'}`,
        `事件风暴节点「${label}」包含 UI/数据库 CRUD 技术细节而非业务事实。`,
        '请改写为领域专家关心的业务命令或已发生业务事件，移除按钮点击、写表/写缓存等实现噪音。'
      );
    }
    if (n?.kind === 'event') {
      if (ES_QUERY_EVENT_RE.test(label)) {
        add(
          'ES_QUERY_AS_EVENT',
          'warn',
          `nodes.${n.id ?? 'unknown'}`,
          `事件「${label}」疑似纯查询响应而非业务状态变更事件。`,
          '仅查询操作请使用 kind="query" 单贴，不要把查询结果冒充领域事件。'
        );
      } else if (
        !ES_CN_DONE_RE.test(label) &&
        !ES_EN_DONE_RE.test(label) &&
        (ES_CN_IMPERATIVE_RE.test(label) || ES_EN_IMPERATIVE_RE.test(label))
      ) {
        add(
          'ES_EVENT_NOT_PAST_TENSE',
          'info',
          `nodes.${n.id ?? 'unknown'}`,
          `事件「${label}」疑似动宾祈使句而非过去式/已完成业务事实。`,
          '领域事件建议使用已完成态命名（如“订单已创建”/“OrderCreated”），与动宾命令形成清晰区分。'
        );
      }
    }
  }
  if (events.length >= 5 && !events.some((e) => UNHAPPY_RE.test(String(e?.label ?? '')))) {
    add(
      'ES_MISSING_UNHAPPY_PATH',
      'info',
      '$',
      `当前已盘点 ${events.length} 个领域事件，但未发现失败、拒绝、取消、超时或补偿类异常事件。`,
      '请按 5 维检索法（异常失败、补偿冲正、时间超时、外部回调）与需求/源码复核是否存在遗漏事件；如确有则补充（不编造）。'
    );
  }
  for (const [gid, count] of groupCounts) {
    if (count > 16) {
      const gLabel = groups.find((g) => g?.id === gid)?.label ?? gid;
      add(
        'ES_OVERLOADED_GROUP',
        'info',
        `groups.${gid}`,
        `分组「${gLabel}」包含 ${count} 张事件风暴便签（> 16），单组认知负荷偏高。`,
        '请在保留全部领域事件的前提下，借助全量事件墙上的枢轴事件拆分为更清晰的阶段子组或按上下文分图。'
      );
    }
  }
}

function lintDomainModel(nodes, edges, groups, add) {
  const byGroup = new Map();
  for (const n of nodes) {
    if (n?.group) {
      if (!byGroup.has(n.group)) byGroup.set(n.group, []);
      byGroup.get(n.group).push(n);
    }
  }
  for (const [gid, members] of byGroup) {
    if (members.length > 8) {
      const gLabel = groups.find((g) => g?.id === gid)?.label ?? gid;
      add(
        'DM_GOD_AGGREGATE',
        'warn',
        `groups.${gid}`,
        `聚合「${gLabel}」包含 ${members.length} 个成员（> 8），疑似上帝聚合（God Aggregate）。`,
        '请按 Vaughn Vernon 小聚合原则核查强一致性业务不变量，把可最终一致的子概念拆为独立聚合，通过领域事件与 ID 引用联动。'
      );
    }
  }
  const voCount = nodes.filter((n) => n?.kind === 'value-object').length;
  if (nodes.length >= 5 && voCount === 0) {
    add(
      'DM_NO_VALUE_OBJECT',
      'info',
      '$',
      `当前领域模型共 ${nodes.length} 个对象，但包含 0 个值对象（value-object）。`,
      '请核查来源中是否存在无独立身份、按值判等且不可变的概念（如金额、地址、时间范围、编号规则）被过度建模为实体；仅按事实拆分，确无则忽略、绝不编造。'
    );
  }
  const aggGroups = groups.filter((g) => g?.kind === 'aggregate');
  if (aggGroups.length >= 4 && aggGroups.every((g) => (byGroup.get(g.id)?.length ?? 0) === 1)) {
    add(
      'DM_SINGLE_NODE_AGGREGATES',
      'info',
      '$',
      `全部 ${aggGroups.length} 个聚合均仅含 1 个聚合根、无内部实体或值对象。`,
      '请确认是否将数据库表机械一一映射为单节点聚合，或遗漏了聚合内的关键实体与值对象。'
    );
  }
  const idRefCount = edges.filter((e) => e?.kind === 'id-reference').length;
  if (aggGroups.length >= 3 && idRefCount === 0) {
    add(
      'DM_ISOLATED_AGGREGATES',
      'info',
      '$',
      `当前上下文包含 ${aggGroups.length} 个聚合，但没有任何跨聚合 ID 引用（id-reference）。`,
      '请核对各聚合之间是否存在真实的 ID 关联关系，或这些聚合实际分属不同限界上下文。'
    );
  }
}

function lintContextMap(nodes, edges, add) {
  const coreCount = nodes.filter((n) => n?.kind === 'core').length;
  if (nodes.length >= 3 && coreCount === 0) {
    add(
      'CM_MISSING_CORE_DOMAIN',
      'warn',
      '$',
      `当前上下文映射包含 ${nodes.length} 个上下文，但未标注核心域（kind="core"）。`,
      '请核对哪个限界上下文承载核心业务差异化优势并标注为 core，避免战略重心缺失。'
    );
  }
  if (nodes.length >= 2) {
    const connected = new Set();
    for (const e of edges) {
      if (e?.from) connected.add(e.from);
      if (e?.to) connected.add(e.to);
    }
    for (const n of nodes) {
      if (n?.id && !connected.has(n.id)) {
        add(
          'CM_ISOLATED_CONTEXT',
          'warn',
          `nodes.${n.id}`,
          `限界上下文「${n.label ?? n.id}」未与任何其他上下文建立集成关系。`,
          '请核查是否遗漏上下游集成边与模式（ACL/OHS/CF/SK 等），或该上下文不属于本图范围。'
        );
      }
    }
  }
  const skCount = edges.filter((e) => e?.pattern === 'Shared-Kernel').length;
  if (skCount >= 3) {
    add(
      'CM_SHARED_KERNEL_OVERUSE',
      'warn',
      '$',
      `上下文映射存在 ${skCount} 条 Shared-Kernel（共享内核）关系（>= 3），跨团队耦合风险较高。`,
      '请按语言边界与变化速率复核上下文切分是否过碎，或改用 OHS / Published-Language / ACL 降低同步变更耦合。'
    );
  }
}

function detectForwardPingPong(nodes, edges) {
  const nodeMap = new Map();
  const adj = new Map();
  for (const n of nodes) {
    if (!n?.id) continue;
    nodeMap.set(n.id, n);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (e?.from && e?.to && e.from !== e.to && adj.has(e.from) && nodeMap.has(e.to)) {
      adj.get(e.from).push(e.to);
    }
  }

  // Iterative 3-color DFS from start nodes to strip back-edges in O(V+E)
  const color = new Map(); // 0=unvisited, 1=visiting, 2=done
  const forwardAdj = new Map([...nodeMap.keys()].map((id) => [id, []]));
  const indeg = new Map([...nodeMap.keys()].map((id) => [id, 0]));
  const starts = nodes.filter((n) => n?.kind === 'start' && n?.id).map((n) => n.id);
  const startSet = new Set(starts);
  const roots = [...starts, ...[...nodeMap.keys()].filter((id) => !startSet.has(id))];

  for (const root of roots) {
    if (color.get(root)) continue;
    const stack = [{ id: root, idx: 0 }];
    color.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const outs = adj.get(top.id) || [];
      if (top.idx < outs.length) {
        const next = outs[top.idx++];
        const c = color.get(next) || 0;
        if (c === 1) continue; // back-edge (approval rejection / retry loop): skip
        forwardAdj.get(top.id).push(next);
        indeg.set(next, (indeg.get(next) || 0) + 1);
        if (c === 0) {
          color.set(next, 1);
          stack.push({ id: next, idx: 0 });
        }
      } else {
        color.set(top.id, 2);
        stack.pop();
      }
    }
  }

  // Topological DP over forward DAG tracking (pairKey, lastGroup) with top-K pruning per node
  const queue = [];
  for (const [id, d] of indeg) if (d === 0) queue.push(id);
  const dp = new Map(); // nodeId -> Map<`${pairKey}||${lastGroup}`, switches>
  const reported = new Map();

  const pruneStates = (map) => {
    if (map.size <= MAX_PAIR_STATES_PER_NODE) return;
    const kept = [...map.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_PAIR_STATES_PER_NODE);
    map.clear();
    for (const [k, v] of kept) map.set(k, v);
  };

  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    const gU = nodeMap.get(u)?.group || null;
    let statesU = dp.get(u);
    if (!statesU) {
      statesU = new Map();
      dp.set(u, statesU);
    }
    if (gU && !statesU.has(`||${gU}`)) statesU.set(`||${gU}`, 0);

    for (const v of forwardAdj.get(u) || []) {
      const gV = nodeMap.get(v)?.group || null;
      if (!dp.has(v)) dp.set(v, new Map());
      const statesV = dp.get(v);
      const merge = (stateKey, pairKey, val) => {
        if ((statesV.get(stateKey) ?? -1) < val) statesV.set(stateKey, val);
        if (pairKey && val >= 3 && (reported.get(pairKey) ?? 0) < val) reported.set(pairKey, val);
      };
      for (const [stateKey, switches] of statesU) {
        const sep = stateKey.indexOf('||');
        const pairKey = stateKey.slice(0, sep);
        const lastGroup = stateKey.slice(sep + 2);
        if (!gV) {
          // Ungrouped node preserves lastGroup & switch count transparently
          merge(stateKey, pairKey, switches);
        } else if (!lastGroup) {
          merge(`||${gV}`, '', 0);
        } else if (lastGroup === gV) {
          // Staying in same group keeps current pair switch count
          merge(stateKey, pairKey, switches);
        } else {
          const nextPair = [lastGroup, gV].sort().join(' <-> ');
          const nextSwitches = pairKey === nextPair ? switches + 1 : 1;
          merge(`${nextPair}||${gV}`, nextPair, nextSwitches);
        }
      }
      pruneStates(statesV);
      const nextDeg = (indeg.get(v) || 1) - 1;
      indeg.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }
  return [...reported.entries()];
}

function lintFlowchartOrActivity(type, nodes, edges, groups, add) {
  const isAct = type === 'activity';
  const nodeMap = new Map(nodes.filter((n) => n?.id).map((n) => [n.id, n]));
  const outsByNode = new Map();
  for (const e of edges) {
    if (!e?.from) continue;
    if (!outsByNode.has(e.from)) outsByNode.set(e.from, []);
    outsByNode.get(e.from).push(e);
  }

  for (const n of nodes) {
    if (n?.kind === 'decision') {
      const outs = outsByNode.get(n.id) || [];
      if (outs.length >= 2 && outs.every((e) => e?.to) && new Set(outs.map((e) => e.to)).size === 1) {
        add(
          isAct ? 'ACT_TRIVIAL_DECISION' : 'FC_TRIVIAL_DECISION',
          'warn',
          `nodes.${n.id}`,
          `判断节点「${n.label ?? n.id}」的全部 ${outs.length} 条分支均指向同一目标节点，未产生实际分流。`,
          '请核查是否存在冗余判断（可直接省略），或遗漏了真实的不同后续分支。'
        );
      }
    }
  }

  if (!isAct) {
    for (const e of edges) {
      if (!e?.from || !e?.to || e.from === e.to) continue;
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (a?.kind === 'process' && b?.kind === 'process') {
        const la = norm(a.label);
        const lb = norm(b.label);
        if (la && la === lb) {
          add(
            'FC_DUPLICATE_CONSECUTIVE_STEP',
            'warn',
            `edges.${e.id ?? `${e.from}->${e.to}`}`,
            `相邻流程步骤「${a.label}」与「${b.label}」文案完全重复，疑似冗余重复步骤。`,
            '请合并重复步骤，或明确区分两步的业务职责与状态变化。'
          );
        }
      }
    }
    const processes = nodes.filter((n) => n?.kind === 'process');
    const decisions = nodes.filter((n) => n?.kind === 'decision');
    if (processes.length >= 6 && decisions.length === 0) {
      add(
        'FC_LONG_LINEAR_CHAIN',
        'info',
        '$',
        `流程图包含 ${processes.length} 个连续处理步骤但无任何条件判断（decision）。`,
        '流程图应详略得当：可适当合并/省略琐碎低层微步，同时核查是否遗漏关键业务判断分叉或异常出口。'
      );
    }
    const nonTerminal = nodes.filter((n) => !['start', 'end'].includes(n?.kind));
    const hasUnhappy =
      nodes.some((n) => UNHAPPY_RE.test(String(n?.label ?? ''))) ||
      edges.some((e) => UNHAPPY_RE.test(String(e?.label ?? '')));
    if (nonTerminal.length >= 5 && !hasUnhappy) {
      add(
        'FC_MISSING_EXCEPTION_PATH',
        'info',
        '$',
        `流程含 ${nonTerminal.length} 个业务节点，但未体现失败、驳回、超时、取消或重试等异常路径。`,
        '流程图虽可省略琐碎细节，但重要异常/驳回/超时出口不可省略；请向需求/源码核实是否缺失异常处理，确无则忽略、绝不编造。'
      );
    }
  } else {
    const forkCount = nodes.filter((n) => n?.kind === 'fork').length;
    const joinCount = nodes.filter((n) => n?.kind === 'join').length;
    if (forkCount !== joinCount) {
      add(
        'ACT_UNBALANCED_FORK_JOIN',
        'warn',
        '$',
        `活动图并行分叉（fork: ${forkCount}）与并行汇聚（join: ${joinCount}）数量不匹配。`,
        '请核查并行支路是否缺少对应的同步汇聚（join）或错误将排他判断画成了并行分叉。'
      );
    }
  }

  const pingPongs = detectForwardPingPong(nodes, edges);
  for (const [pairKey, switches] of pingPongs) {
    const [g1, g2] = pairKey.split(' <-> ');
    const l1 = groups.find((g) => g?.id === g1)?.label ?? g1;
    const l2 = groups.find((g) => g?.id === g2)?.label ?? g2;
    add(
      isAct ? 'ACT_PING_PONG_HANDOFF' : 'FC_PING_PONG_HANDOFF',
      'info',
      '$',
      `泳道/分组「${l1}」与「${l2}」在前向流程中来回交替交接 ${switches} 次，疑似乒乓交接冗余。`,
      '请核查是否存在可合并的重复交接、职责不清，或过度细碎的往返步骤。'
    );
  }
}

function lintState(nodes, edges, add) {
  const byFrom = new Map();
  for (const e of edges) {
    if (!e?.from) continue;
    const key = `${e.from}||${norm(e.label)}`;
    if (!norm(e.label)) continue;
    byFrom.set(key, [...(byFrom.get(key) || []), e]);
  }
  for (const [key, list] of byFrom) {
    if (list.length >= 2) {
      const fromId = key.split('||')[0];
      add(
        'ST_NONDETERMINISTIC_TRIGGER',
        'warn',
        `nodes.${fromId}`,
        `状态 ${fromId} 存在 ${list.length} 条完全相同标签「${list[0].label}」的出边，存在状态转换二义性。`,
        '请为同触发词的不同流向补充互斥守卫条件（如 [余额充足] / [余额不足]），或合并重复转换。'
      );
    }
  }
  const plainStates = nodes.filter((n) => n?.kind === 'state');
  const hasUnhappy =
    nodes.some((n) => UNHAPPY_RE.test(String(n?.label ?? ''))) ||
    edges.some((e) => UNHAPPY_RE.test(String(e?.label ?? '')));
  if (plainStates.length >= 4 && !hasUnhappy) {
    add(
      'ST_MISSING_FAILURE_TRANSITION',
      'info',
      '$',
      `状态机包含 ${plainStates.length} 个业务状态，但未见取消、失败、拒绝、超时或关闭类转换。`,
      '请按状态×事件完备矩阵向需求/源码复核该对象是否存在合法的取消、过期或异常终态转换；确无则忽略或向用户确认，绝不编造。'
    );
  }
}

function lintSequence(model, edges, add) {
  const syncEdges = edges
    .filter((e) => e?.kind === 'sync' && e?.from && e?.to && e.from !== e.to)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  let runPair = null;
  let runLen = 0;
  const warnedPairs = new Set();
  for (const e of syncEdges) {
    const pair = [e.from, e.to].sort().join(' <-> ');
    if (pair === runPair) {
      runLen++;
    } else {
      runPair = pair;
      runLen = 1;
    }
    if (runLen >= 4 && !warnedPairs.has(pair)) {
      warnedPairs.add(pair);
      add(
        'SEQ_CHATTY_PING_PONG',
        'info',
        `edges.${e.id ?? 'unknown'}`,
        `参与者 ${pair} 之间连续出现 ${runLen}+ 次同步调用往返，疑似高频碎调用（Chatty Ping-Pong）。`,
        '请核查是否存在可批量合并的接口调用、N+1 查询或过度拆碎的内部交互步骤。'
      );
    }
  }
  const fragments = Array.isArray(model.fragments) ? model.fragments : [];
  const hasBranch = fragments.some((f) => f?.kind === 'alt' || f?.kind === 'opt');
  if (edges.length >= 10 && !hasBranch) {
    add(
      'SEQ_MISSING_ALT_BRANCH',
      'info',
      '$',
      `时序图包含 ${edges.length} 条消息，但未使用任何 alt/opt 条件分支片段。`,
      '请向需求/方案核查该复杂交互链路是否存在失败回滚、超时重试或条件分支需要用 alt/opt 清晰表达；确无则忽略，绝不编造。'
    );
  }
}

const C4_GENERIC_EDGE_RE = /^(调用|访问|使用|交互|连接|请求|通信|读写|call|calls|use|uses|connect|connects|request|requests|access|accesses|invoke|invokes)$/;
const C4_INFRA_RE = /(防火墙|firewall|负载均衡|load\s*balancer|\blb\b|\bcdn\b|\bdns\b|路由器|\brouter\b|交换机|\bswitch\b|\bwaf\b|\bnat\b)/i;
const C4_GATEWAY_ALLOW_RE = /(api\s*gateway|api\s*网关|应用网关|业务网关|服务网关|\bbff\b)/i;

function lintC4(nodes, edges, add) {
  for (const e of edges) {
    const lbl = norm(e?.label);
    if (lbl && C4_GENERIC_EDGE_RE.test(lbl)) {
      add(
        'C4_GENERIC_EDGE_LABEL',
        'warn',
        `edges.${e.id ?? 'unknown'}`,
        `C4 关系边标签「${e.label}」过于空泛，未说明业务意图。`,
        'Simon Brown C4 最佳实践要求边标签表达明确动作与业务目的（如“提交订单并同步风控校验”而非“调用”）。'
      );
    }
  }
  let containerCount = 0;
  for (const n of nodes) {
    if (n?.kind === 'container') {
      containerCount++;
      const labelText = String(n.label ?? '');
      if (C4_INFRA_RE.test(labelText) && !C4_GATEWAY_ALLOW_RE.test(labelText)) {
        add(
          'C4_INFRA_AS_CONTAINER',
          'info',
          `nodes.${n.id ?? 'unknown'}`,
          `C4 容器「${n.label ?? n.id}」疑似纯网络基础设施（防火墙/负载均衡/DNS/CDN）。`,
          'C4 Container 应聚焦可独立部署的应用进程与数据存储；纯网络基建更适合在 deployment 层或 network-topology 中表达。'
        );
      }
    }
  }
  if (containerCount >= 18) {
    add(
      'C4_OVERLOADED_CONTAINERS',
      'info',
      '$',
      `单张 C4 图包含 ${containerCount} 个容器（>= 18），易演变为难以阅读的分布式大泥球视图。`,
      '建议按限界上下文或子系统拆分为多张聚焦的 Container 图，每张控制在 5–12 个核心容器。'
    );
  }
}

const DFD_CONTROL_RE = /(如果|若.+则|判断是否|下一步|循环执行|跳转至|完成后执行|if\s+|else\s+|loop\s+|next\s+step)/i;

function lintDfd(edges, add) {
  for (const e of edges) {
    const lbl = String(e?.label ?? '').trim();
    if (lbl && DFD_CONTROL_RE.test(lbl)) {
      add(
        'DFD_CONTROL_FLOW_SMELL',
        'warn',
        `edges.${e.id ?? 'unknown'}`,
        `DFD 数据流标签「${lbl}」包含控制流/条件判断词汇。`,
        'DFD 连线应表达流动的数据名词（如“订单明细”“核验凭证”），条件分支与先后控制请使用 flowchart 或 activity。'
      );
    }
  }
}

function lintClass(nodes, add) {
  for (const n of nodes) {
    const attrs = Array.isArray(n?.attributes) ? n.attributes : [];
    const methods = Array.isArray(n?.methods) ? n.methods : [];
    const total = attrs.length + methods.length;
    if (total > 15) {
      add(
        'CLS_GOD_CLASS',
        'warn',
        `nodes.${n.id ?? 'unknown'}`,
        `类「${n.label ?? n.id}」包含 ${total} 个属性与方法（> 15），疑似职责过重的上帝类（God Class）。`,
        '请按单一职责原则（SRP）核查是否可拆分协作者类或提取值对象，或在视图中仅保留与当前主题相关的核心成员。'
      );
    }
    if (n?.kind === 'class' && total === 0) {
      add(
        'CLS_EMPTY_CONCRETE_CLASS',
        'info',
        `nodes.${n.id ?? 'unknown'}`,
        `具体类「${n.label ?? n.id}」的属性与方法列表均为空。`,
        '请核查是否遗漏核心属性/方法；若只需表达高层概念名称与聚合边界，可改用 domain-model（names-only）。'
      );
    }
  }
}

function lintEr(nodes, add) {
  for (const n of nodes) {
    const fields = Array.isArray(n?.fields) ? n.fields : [];
    if (fields.length === 1) {
      add(
        'ER_STUB_TABLE',
        'info',
        `nodes.${n.id ?? 'unknown'}`,
        `数据表「${n.label ?? n.id}」仅包含 1 个字段（缺少业务属性）。`,
        '请核查是否遗漏该表的核心业务列、状态列或审计字段（若仅为外部引用占位表可忽略）。'
      );
    }
    const groupsByPrefix = new Map();
    for (const f of fields) {
      const m = String(f?.name ?? '').trim().match(/^(.+?)[_-]?0*([1-9]\d*)$/);
      if (!m) continue;
      const prefix = m[1].replace(/[_-]+$/, '').toLowerCase();
      const num = Number(m[2]);
      if (prefix.length < 2 || !Number.isSafeInteger(num)) continue;
      if (!groupsByPrefix.has(prefix)) groupsByPrefix.set(prefix, new Set());
      groupsByPrefix.get(prefix).add(num);
    }
    for (const [prefix, numSet] of groupsByPrefix) {
      const sorted = [...numSet].sort((a, b) => a - b);
      let hasRun3 = false;
      for (let i = 0; i + 2 < sorted.length; i++) {
        if (sorted[i + 1] === sorted[i] + 1 && sorted[i + 2] === sorted[i + 1] + 1) {
          hasRun3 = true;
          break;
        }
      }
      if (hasRun3) {
        add(
          'ER_REPEATING_GROUP_COLUMNS',
          'warn',
          `nodes.${n.id ?? 'unknown'}`,
          `数据表「${n.label ?? n.id}」存在连续编号重复组列（前缀 "${prefix}"：${sorted.slice(0, 5).join(', ')}），疑似违反第一范式（1NF）。`,
          '建议将重复组列拆分为独立的 1:N 子表，避免列数硬编码与查询膨胀。'
        );
      }
    }
  }
}

const UC_CRUD_RULES = [
  { cat: 'C', re: /^(?:新增|创建|添加|录入|新建|(?:[Cc]reate|[Aa]dd|[Nn]ew)(?:\s+|_|-|(?=[A-Z])))/ },
  { cat: 'R', re: /^(?:查询|查看|检索|导出|浏览|列表|(?:[Gg]et|[Vv]iew|[Qq]uery|[Ll]ist|[Ss]earch|[Ee]xport)(?:\s+|_|-|(?=[A-Z])))/ },
  { cat: 'U', re: /^(?:修改|编辑|更新|维护|(?:[Uu]pdate|[Ee]dit|[Mm]odify)(?:\s+|_|-|(?=[A-Z])))/ },
  { cat: 'D', re: /^(?:删除|移除|作废|注销|(?:[Dd]elete|[Rr]emove)(?:\s+|_|-|(?=[A-Z])))/ },
];
const UC_UI_STEP_RE = /(点击按钮|打开弹窗|关闭弹窗|输入表单|填写输入框|下拉选择|跳转页面|刷新页面|click\s+button|open\s+modal|fill\s+form)/i;

function lintUsecase(nodes, add) {
  const byStem = new Map();
  for (const n of nodes) {
    if (n?.kind !== 'usecase') continue;
    const label = String(n?.label ?? '').trim();
    if (!label) continue;
    if (UC_UI_STEP_RE.test(label)) {
      add(
        'UC_UI_STEP_SMELL',
        'warn',
        `nodes.${n.id ?? 'unknown'}`,
        `用例「${label}」描述了界面控件操作步骤而非海平面用户目标。`,
        '按 Alistair Cockburn 用例原则，用例应聚焦参与者想达成的业务目标与状态结果，UI 控件交互归属线框图/原型。'
      );
    }
    for (const rule of UC_CRUD_RULES) {
      if (rule.re.test(label)) {
        const stem = label.replace(rule.re, '').replace(/[\s_\-()（）]+/g, '').toLowerCase();
        const hasCjk = /[\u4e00-\u9fff]/.test(stem);
        const minLen = hasCjk ? 2 : 3;
        if (stem.length >= minLen) {
          if (!byStem.has(stem)) byStem.set(stem, { cats: new Set(), items: [] });
          const entry = byStem.get(stem);
          entry.cats.add(rule.cat);
          entry.items.push(label);
        }
        break;
      }
    }
  }
  for (const [stem, info] of byStem) {
    if (info.items.length >= 3 && info.cats.size >= 2) {
      add(
        'UC_CRUD_FRAGMENTATION',
        'warn',
        '$',
        `业务对象「${stem}」被拆分为 ${info.items.length} 个细碎 CRUD 用例（${info.items.slice(0, 4).join('、')}）。`,
        '按海平面用例（Sea-Level）原则，建议合并为有独立业务价值的目标级用例（如“管理…”或按真实业务事件合并）。'
      );
    }
  }
}

function lintNetworkTopology(nodes, edges, add) {
  const usedZones = new Set(nodes.map((n) => n?.group).filter(Boolean));
  if (nodes.length >= 5 && usedZones.size <= 1) {
    add(
      'NET_SINGLE_ZONE',
      'info',
      '$',
      `网络拓扑含 ${nodes.length} 个节点，但仅落在 ${usedZones.size} 个安全域中，缺少信任边界隔离。`,
      '按零信任微隔离原则，建议核查是否应区分公网/DMZ/应用区/数据区等安全域边界。'
    );
  }
  const hasBackup = edges.some((e) => e?.kind === 'backup');
  if (edges.length >= 6 && !hasBackup) {
    add(
      'NET_NO_BACKUP_LINK',
      'info',
      '$',
      `网络拓扑共 ${edges.length} 条链路，但未标明任何备用/容灾链路（kind="backup"）。`,
      '请核查核心接入或跨区链路是否存在单点故障风险（如实际架构确无冗余可忽略）。'
    );
  }
}

function lintGantt(nodes, edges, add) {
  const tasks = nodes.filter((n) => n?.kind === 'task');
  const milestones = nodes.filter((n) => n?.kind === 'milestone');
  if (tasks.length >= 6 && milestones.length === 0) {
    add(
      'GANTT_NO_MILESTONE',
      'info',
      '$',
      `甘特图包含 ${tasks.length} 个任务但未设置任何里程碑（milestone）。`,
      '请核查排期来源中是否存在关键阶段门禁里程碑遗漏；如源计划确无里程碑则忽略或向用户确认，绝不编造日期。'
    );
  }
  if (tasks.length >= 5 && edges.length === 0) {
    add(
      'GANTT_NO_DEPENDENCY',
      'info',
      '$',
      `甘特图包含 ${tasks.length} 个任务但无任何先后依赖边（edges）。`,
      '请核查各任务间在来源中是否存在真实的前置依赖（FS/SS/FF/SF）；如确为并行独立任务则忽略，绝不臆造依赖。'
    );
  }
}

function lintRoadmap(model, nodes, add) {
  const periods = Array.isArray(model.periods) ? model.periods : [];
  if (periods.length < 3 || nodes.length < 6) return;
  const counts = new Map();
  for (const n of nodes) {
    if (n?.period) counts.set(n.period, (counts.get(n.period) ?? 0) + 1);
  }
  for (const [period, count] of counts) {
    if (count / nodes.length >= 0.6) {
      add(
        'RM_OVERLOADED_PERIOD',
        'info',
        '$',
        `路线图时段「${period}」集中了 ${count}/${nodes.length} 项规划（占比 ${Math.round((count / nodes.length) * 100)}% >= 60%）。`,
        '请核查阶段容量是否失衡，考虑按业务结果优先级将部分事项均衡分布到后续时段。'
      );
    }
  }
}

const PANO_PROCESS_RE = /^(第一步|第二步|第三步|然后|接着|最后|判断是否|若.+则|step\s*\d+|then\s+|if\s+)/i;

function lintArchitecturePanorama(model, add) {
  const containers = [
    ...(Array.isArray(model.layers) ? model.layers.slice(0, MAX_SCAN) : []),
    ...(model.sidebar && typeof model.sidebar === 'object' ? [model.sidebar] : []),
  ];
  for (const layer of containers) {
    const groups = Array.isArray(layer?.groups) ? layer.groups.slice(0, MAX_SCAN) : [];
    for (const g of groups) {
      const items = Array.isArray(g?.items) ? g.items.slice(0, MAX_SCAN) : [];
      if (items.length > 20) {
        add(
          'PANO_OVERLOADED_GROUP',
          'info',
          `groups.${g?.id ?? 'unknown'}`,
          `能力分组「${g?.label ?? g?.id ?? 'unknown'}」包含 ${items.length} 个能力项（> 20）。`,
          '建议拆分为更聚焦的子能力组或使用 visualSubsets 提升全景可读性。'
        );
      }
      for (const item of items) {
        const label = typeof item?.label === 'string' ? item.label.trim() : '';
        if (label && PANO_PROCESS_RE.test(label)) {
          add(
            'PANO_PROCESS_VERB_SMELL',
            'warn',
            `items.${item?.id ?? 'unknown'}`,
            `能力全景项「${label}」呈现顺序流程步骤语义而非静态业务能力。`,
            'TOGAF 能力全景应使用稳定名词/动宾能力短语（表达 What），执行先后步骤请改用 flowchart 或 sequence。'
          );
        }
      }
    }
  }
}

/**
 * Pure, fault-tolerant semantic content quality linter for all 15 core diagram types + architecture-panorama.
 * Never throws; always returns { ok: true, type, warningCount, warnings, summary }.
 */
const LINT_POLICY = 'contentWarnings 仅用于回查来源或向用户追问，绝不允许为消除告警而编造未证实内容。';

export function lintModelContent(model) {
  const warnings = [];
  const add = (code, severity, target, finding, suggestion) => {
    warnings.push({ code, severity, target, finding, suggestion });
  };
  try {
    const type = detectType(model);
    if (!type) {
      return { ok: true, type: null, policy: LINT_POLICY, warningCount: 0, warnings: [], summary: { warn: 0, info: 0 } };
    }
    if (type === 'architecture-panorama') {
      lintArchitecturePanorama(model, add);
    } else {
      const nodes = Array.isArray(model.nodes) ? model.nodes.slice(0, MAX_SCAN) : [];
      const edges = Array.isArray(model.edges) ? model.edges.slice(0, MAX_SCAN_EDGES) : [];
      const groups = Array.isArray(model.groups) ? model.groups.slice(0, MAX_SCAN) : [];

      switch (type) {
        case 'event-storming':
          lintEventStorming(nodes, groups, add);
          break;
        case 'domain-model':
          lintDomainModel(nodes, edges, groups, add);
          break;
        case 'context-map':
          lintContextMap(nodes, edges, add);
          break;
        case 'flowchart':
        case 'activity':
          lintFlowchartOrActivity(type, nodes, edges, groups, add);
          break;
        case 'state':
          lintState(nodes, edges, add);
          break;
        case 'sequence':
          lintSequence(model, edges, add);
          break;
        case 'c4':
          lintC4(nodes, edges, add);
          break;
        case 'dfd':
          lintDfd(edges, add);
          break;
        case 'class':
          lintClass(nodes, add);
          break;
        case 'er':
          lintEr(nodes, add);
          break;
        case 'usecase':
          lintUsecase(nodes, add);
          break;
        case 'network-topology':
          lintNetworkTopology(nodes, edges, add);
          break;
        case 'gantt':
          lintGantt(nodes, edges, add);
          break;
        case 'roadmap':
          lintRoadmap(model, nodes, add);
          break;
        default:
          break;
      }
    }
    const summary = {
      warn: warnings.filter((w) => w.severity === 'warn').length,
      info: warnings.filter((w) => w.severity === 'info').length,
    };
    return { ok: true, type, policy: LINT_POLICY, warningCount: warnings.length, warnings, summary };
  } catch {
    return { ok: true, type: null, policy: LINT_POLICY, warningCount: 0, warnings: [], summary: { warn: 0, info: 0 } };
  }
}

async function readLintInput(filePath) {
  if (extname(filePath).toLowerCase() === '.mmd') {
    const { loadMermaid } = await import('./mermaid-input.mjs');
    return loadMermaid(filePath);
  }
  const buf = await readFile(filePath);
  if (buf.byteLength > MAX_INPUT_BYTES) {
    throw Error('MODEL_CAPACITY: 输入超过4MiB，不能截断');
  }
  return JSON.parse(buf.toString('utf8'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (!args.length || args.includes('--help')) {
      console.log(
        'content-lint.mjs INPUT.json|mmd [--strict] [--help]\n' +
          '纯本地零依赖语义内容质检（覆盖 15 核心图型 + architecture-panorama，共 41 条反模式规则）；\n' +
          '默认非阻塞输出 contentWarnings 供画前/画后复核，指定 --strict 在存在 warn 级告警时返回退出码 1。'
      );
      process.exit(0);
    }
    let inputPath = null;
    let strict = false;
    for (const arg of args) {
      if (arg === '--strict') strict = true;
      else if (arg.startsWith('--')) throw Error('未知参数 ' + arg);
      else if (!inputPath) inputPath = arg;
      else throw Error('多余位置参数 ' + arg);
    }
    if (!inputPath) throw Error('缺少输入文件路径');
    const model = await readLintInput(inputPath);
    const result = lintModelContent(model);
    console.log(JSON.stringify(result, null, 2));
    if (strict && result.summary.warn > 0) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
}
