#!/usr/bin/env node
import {readFile} from 'node:fs/promises';
import {describeContract} from './model.mjs';
import {getTheme,themes} from './style-kit.mjs';
const contracts=JSON.parse(await readFile(new URL('../references/type-contracts.json',import.meta.url),'utf8')).types;
const panoramaSchema={
 format:'独立architecture-panorama契约；不使用核心nodes/edges模型',
 kind:['architecture-panorama','capability-map'],
 required:['title','kind（或type architecture-panorama）','sources','layers'],
 sources:'来源字典；每项提供可核对的location及text或summary，可保留url与来源元信息；引用存在不证明事实真实',
 layer:'{id,label,evidence:[sourceID],groups:[group],centers?:[{id,label,groupIds:[groupID],evidence}]}',
 group:'{id,label,evidence:[sourceID],columns?:1..12且不大于本组项数的整数,items:[item],visualSubsets?:[{label,itemIds:[itemID],evidence}]}',
 item:'{id,label,description?,evidence:[sourceID]}',
 sidebar:'可选{id,label,evidence:[sourceID],groups:[group]}；跨层支撑用位置与说明表达，不推导业务调用',
 relations:'第一版仅接受空数组或省略；非空显式不适用，不静默隐藏或转换为流程图',
 invariants:['层/组/项及中心来源逐项保留；ID与引用可核对','centers只引用本层group，visualSubsets只引用本组item','层次/中心/矩阵邻接不是调用、时序、DDD聚合或数据库结构','完整标签与说明不因局部grid对齐被删除，不能补造协议/字段/基数'],
 output:'默认1920px宽、自然紧凑高度（<=1080），仅显式声明composition.canvas:{width:1920,height:1080}时锁定1920×1080；节点主16px/辅助12px；默认koala-orange、hand-drawn、正立cape；仅静态SVG/PNG；显式画布/阅读约束或minFontSize>12冲突明确拒绝',
 reference:'references/architecture-panorama.md'
};
const mindmapSchema={
 format:'独立mindmap递归树契约；不使用核心nodes/edges模型',
 required:['type ("mindmap")','root ({id,label,children?})'],
 optional:['title','subtitle','layout ("auto"|"four-way"|"balanced"|"tree-right"|"top-down")','directionOrder ("clockwise"|"weight")','theme','outline ("normal"|"hand-drawn")','showLegend'],
 node:'{id,label,subtitle?,icon?,badge?:string|{text,tone},priority?,color?:blue|orange|green|purple|teal|rose|#RRGGBB,side?:auto|top|right|bottom|left (仅L1),collapsed?:boolean,children?:[]}',
 icons:'支持93个本地零外链图标：12个脑图语义图标(zap/layers/filter/gauge/git-branch/activity/key/code/sparkles/flame/compass/sliders) + 58个FAMILY_ICONS + 23个技术栈图标；未知icon明确拒绝',
 invariants:['节点id全树唯一、label非空、无环、depth<=10、总数<=400','默认auto在分支>=4或(3分支且节点>=18)启用four-way四周发散布局最大化16:9空间利用率','静态SVG/PNG默认全展开（忽略collapsed）且零<script>/零<image>；离线交互HTML尊重collapsed并支持展开/收起、布局切换、搜索与前端一键导出全展开PNG'],
 output:'默认同时输出全展开diagram.svg + 零浏览器全展开diagram.png + 单文件离线交互diagram.html；默认normal清晰线条，支持12套主题与--outline hand-drawn',
 reference:'references/mindmap.md'
};
const args=process.argv.slice(2);
if(args.includes('--help')){console.log('node scripts/context.mjs TYPE [--style STYLE]；TYPE列表：'+Object.keys(contracts).join(', ')+'（多域全景/企业总览请使用 gallery/domain-landscape.mjs 或 gallery/overview.mjs，提取方法见 references/content-extraction-guide.md）');process.exit(0)}
try{
 const type=args.shift();let style=themes.default;
 if(args.length){if(args.length!==2||args[0]!=='--style')throw Error('仅支持 TYPE [--style STYLE]');style=args[1]}
 if(type==='domain-landscape'||type==='enterprise-overview'){throw Error(`视图 ${type} 属于独立全景模板，不使用核心 context 契约；请直接调用 ${type==='domain-landscape'?'gallery/domain-landscape.mjs（参考 references/ddd-diagrams.md 与 references/content-extraction-guide.md）':'gallery/overview.mjs（参考 references/content-extraction-guide.md）'}`);}
 if(!Object.hasOwn(contracts,type))throw Error('未知图型：'+type);
 const t=getTheme(style),panorama=type==='architecture-panorama',mindmap=type==='mindmap',schema=panorama?panoramaSchema:mindmap?mindmapSchema:describeContract(type);
 if(!panorama&&!mindmap)schema.composition={...schema.composition,fontProfile:'新PPT默认ppt-readable：节点16px、说明/成员/边条件12px；无profile仅旧API兼容',nodeSizing:'新PPT显式compact，按每项内容与标准形状测量；comfortable/adaptive及历史统一宽规则只作显式兼容；class/ER可局部共享列宽',minFontSize:'新PPT显式12px，用户要求更高值继续尊重；底层旧API数值范围与历史compact7.2不作为当前默认'};
 console.log(JSON.stringify({
  type,contract:contracts[type],schema,
  common:[
   '先按本图型 contract.extraction 与 references/content-extraction-guide.md 从需求/源码提取业务内容；DDD 严格按「全量事件风暴(不遗漏)→领域模型(拆根/实体/值对象)→上下文映射」递进；流程图详略得当（可省琐碎细节，但重要节点与异常出口不省）',
   '先明确读者问题/范围；对象、能力、类型、归属与关系来自可核对来源，区分确认事实/推断/假设/未知',
   '关键字段缺失或矛盾先定位；未授权假设不当事实；来源引用存在不证明内容真实',
   '先内容模型，再密度/主视觉/阅读路径/画布/锁定文字与容量判断，最后绘图',
   panorama?'架构全景默认1920px宽、自然紧凑高度（<=1080），显式composition.canvas:{width:1920,height:1080}时锁定1920×1080；SVG与PNG真实尺寸一致，冲突或容量不足明确拒绝，不缩字硬塞':mindmap?'思维导图默认四周发散（four-way）自适应自然画幅，同时导出全展开diagram.svg、零浏览器全展开diagram.png与单文件离线交互diagram.html；默认normal清晰线条，支持--outline hand-drawn与12套主题':'新图默认ppt-render：源SVG width/viewBox及PNG实际宽1920px，不再由屏幕80%决定；高度按内容，1920×1080为一屏目标，失败时可参考report.json的actionableAdvice定位超宽节点或拆分建议',
   '新PPT采用ppt-readable：节点名称16px，说明/成员/边条件12px；默认启用中文按词断行与避头尾禁则；真实字形与标准形状安全区定框，完整文字居中，不整体scale、不缩字硬塞',
   '整齐按局部语义分组：边界与标题清楚、组内列宽/行节奏协调、阅读顺序可核；不让全图最长标题撑宽所有卡片，不删字段或改关系求齐',
   '低中高密度按关系复杂度、内容与用途选择；区分关系通道/分组间隔/时间轴留白和空槽，不强制填满或规定统一留白占比',
   '图型语义优先，风格切换不能改方向/类型/基数/边界；流程判断、起止、UML/ER端点与日程时间轴不被通用grid或图标替换',
   'SVG显式width/height/viewBox；使用真实浏览器测字与中文字体回退，预估宽度只能作初排；更高显式字号及固定画布约束继续尊重',
   '领域模型names-only只保留来源英文名和中文名；事件可选双列domain-role，命令与候选事件不可拆散；能力全景不是执行流程',
   '连线方向/条件/端点是主编码；主题线色和色签仅辅助追踪，调色板可复用，不能推断同色一定同目标或当作业务状态',
   '考拉仅橙风（小图按比例收缩）；非橙可选预制语义图标/中性几何装饰（72-104px、不透明度0.34-0.38），真实安全孔次要展示，不遮节点/标题/路线，不扩画布。family按实际墨迹等比归一有1px安全内距，透明viewport不代表图形大小',
   '实际检查内容覆盖、遮挡/溢出/交叉、图标/角色大小位置与整体平衡；静态检查不冒充视觉验收，图片导出不证明业务正确'
  ],
  style:{id:t.id,name:t.name,background:t.background,ink:t.ink,accent:t.accent,secondary:t.secondaryAccent,fill:t.nodeFill,treatment:t.treatment,mascot:t.id==='koala-orange',mascotOutfit:t.id==='koala-orange'?'cape':null,legacyMascot:t.mascot,rules:[
   '新PPT仅koala-orange展示批准正立披风，其他主题不展示cape，可在既有安全孔放1个主题/内容装饰；showMascot:false抑制全部装饰，历史无profile兼容',
   '技术图标只映射明确技术，本地预制配色且名称保留；图标/角色不能替业务节点、标准符号或完成证据',
   '需要时读取style-catalog所选条目和相关长规范，不预读所有SVG/资产'
  ]},
  tools:{
   extractionGuide:'references/content-extraction-guide.md（全18图型从需求与源码提取内容的方法论）',
   contentLint:'node scripts/content-lint.mjs INPUT.json|mmd [--strict]（画前/画后语义反模式与遗漏自检）',
   icons:'assets/icons/manifest.json；由style-kit读取，不把全部SVG路径代码送入模型',
   export:'scripts/export-image.mjs INPUT.svg --out OUTPUT.png；architecture-panorama正式交付仅SVG/PNG',
   semanticRenderer:panorama?'node gallery/architecture-panorama.mjs INPUT --out BASE [--style ID] [--outline hand-drawn|normal]；或scripts/ppt-render.mjs INPUT --out DIRECTORY --png自动识别kind architecture-panorama/capability-map':mindmap?'node scripts/ppt-render.mjs INPUT.json --out DIRECTORY [--style ID] [--outline normal|hand-drawn] [--layout auto|four-way|balanced|tree-right|top-down] [--png]；或独立入口 node gallery/mindmap.mjs INPUT.json --out BASE':'默认node scripts/ppt-render.mjs INPUT --out DIRECTORY [--style ID] [--outline hand-drawn|normal] [--png]；DIRECTORY/report.json指向实际新一代输出；核心JSON可先diagram.mjs validate INPUT',
   compatibility:'scripts/screen-render.mjs INPUT --out DIRECTORY [--screen-width WIDTH]仅显式历史屏幕80%兼容；旧scripts/diagram.mjs render文件接口保留，不是当前新图默认'
  }
 },null,2));
}catch(e){console.error(JSON.stringify({error:e.message}));process.exitCode=1}
