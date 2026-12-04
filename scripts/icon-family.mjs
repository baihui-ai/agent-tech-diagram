import {escapeXml} from './xml-text.mjs';
// Intrinsic artwork stays centred at (24,24). Transparent padding contains the
// outermost round strokes and the optional (.5,-.4) sketch echo.
export const FAMILY_ICON_VIEWBOX='-2 -2 52 52';
const C='<rect x="10" y="7" width="28" height="35" rx="4"/><path d="M18 7V4h12v7H18Z M17 20h14 M17 27h14 M17 34h10"/>';
const P='<circle cx="24" cy="13" r="7"/><path d="M9 42v-9q0-11 15-11t15 11v9Z"/>';
const F='<path d="M5 14h15l5 5h18v21H5Z M5 14V8h14l6 6"/>';
const D='<path d="M11 4h18l10 11v29H11Z M29 4v11h10 M17 23h16 M17 30h16 M17 37h10"/>';
export const FAMILY_ICONS=Object.freeze({
 transaction:{label:'交易',category:'领域业务',body:'<path d="M4 14h36l-8-8 M44 34H8l8 8"/><circle cx="24" cy="24" r="8"/><path d="M24 18v12 M20 21h7l-6 6h7" stroke="ACCENT"/>'},
 inquiry:{label:'询盘',category:'领域业务',body:'<path d="M4 6h40v29H20L9 44v-9H4Z"/><path d="M18 17q0-8 9-5q8 3-3 10v4 M24 30v1" stroke="ACCENT"/>'},
 quote:{label:'报价',category:'领域业务',body:D+'<path d="M18 18l5 6 5-6 M23 24v12 M17 27h12 M17 32h12" stroke="ACCENT"/>'},
 procurement:{label:'采购',category:'领域业务',body:'<path d="M3 7h6l5 25h25l5-18H11 M14 21h28 M22 14v18 M33 14v18"/><circle cx="18" cy="40" r="3"/><circle cx="35" cy="40" r="3"/><path d="M27 2v8 M23 6h8" stroke="ACCENT"/>'},
 bearing:{label:'轴承',category:'轴承领域',body:'<circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="10"/><g stroke="ACCENT"><circle cx="24" cy="8" r="3.4"/><circle cx="38" cy="16" r="3.4"/><circle cx="38" cy="32" r="3.4"/><circle cx="24" cy="40" r="3.4"/><circle cx="10" cy="32" r="3.4"/><circle cx="10" cy="16" r="3.4"/></g>'},
 'roller-bearing':{label:'滚子轴承',category:'轴承领域',body:'<circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="10"/><g stroke="ACCENT" stroke-width="4"><path d="M21 8h6 M36 13l4 5 M40 30l-4 5 M27 40h-6 M12 35l-4-5 M8 18l4-5"/></g>'},
 shaft:{label:'轴',category:'轴承领域',body:'<path d="M2 20h11v-6h22v6h11v10H35v6H13v-6H2Z M17 14v22 M31 14v22"/><path d="M3 25h42" stroke="ACCENT" stroke-dasharray="3 3"/>'},
 housing:{label:'轴承座',category:'轴承领域',body:'<path d="M3 38h42v7H3Z M8 38V22a16 16 0 0 1 32 0v16 M8 32H3 M40 32h5"/><circle cx="24" cy="23" r="9" stroke="ACCENT"/>'},
 seal:{label:'密封件',category:'轴承领域',body:'<circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="10" stroke="ACCENT"/><path d="M12 8l4 6 M36 8l-4 6 M12 40l4-6 M36 40l-4-6"/>'},
 specification:{label:'规格参数',category:'领域业务',body:'<path d="M4 11h40 M4 24h40 M4 37h40"/><rect x="12" y="6" width="7" height="10" fill="PAPER" stroke="ACCENT"/><rect x="29" y="19" width="7" height="10" fill="PAPER" stroke="ACCENT"/><rect x="18" y="32" width="7" height="10" fill="PAPER" stroke="ACCENT"/>'},
 selection:{label:'选型',category:'领域业务',body:'<rect x="3" y="4" width="30" height="37" rx="3"/><path d="M9 13h16 M9 21h16 M9 29h10"/><circle cx="33" cy="31" r="10" fill="PAPER" stroke="ACCENT"/><path d="M40 39l7 7" stroke="ACCENT"/>'},
 supplier:{label:'供应商',category:'领域业务',body:'<path d="M4 43V18l13 7V13l13 11V4h9v39Z M39 24h6v19H4 M10 33h5 M22 33h5 M34 33h5"/>'},
 warehouse:{label:'仓库',category:'领域业务',body:'<path d="M3 19L24 4l21 15v25H3Z M15 44V23h18v21 M15 30h18 M15 37h18"/><path d="M21 14h6" stroke="ACCENT"/>'},
 quality:{label:'质检',category:'领域业务',body:'<circle cx="20" cy="20" r="14"/><path d="M30 30l14 14 M11 20l6 6 13-15" stroke="ACCENT"/>'},
 batch:{label:'批次',category:'领域业务',body:'<rect x="3" y="4" width="31" height="29" rx="3"/><rect x="12" y="13" width="31" height="29" rx="3" fill="PAPER"/><path d="M19 22h17 M19 29h17 M19 36h10" stroke="ACCENT"/>'},
 delivery:{label:'交付',category:'领域业务',body:'<path d="M3 32h10l9 7h18l5-8-10 1-6-7H14Z M11 32v11H3V32 M18 4h23v18H18Z M18 4l11 7 12-7 M29 11v11"/>'},
 'checklist-shield':{label:'检查与保障',category:'说明',body:'<path d="M9 6h20l6 8v26H6V12h3Z M15 6V3h12v7H15Z M12 18l3 3 5-6 M12 29l3 3 5-6 M23 19h7 M23 30h5"/><path d="M35 23l11 4v9q-2 9-11 12q-9-3-11-12v-9Z" fill="ACCENT"/><path d="M29 34l4 4 8-9" stroke="PAPER"/>'},
 clipboard:{label:'检查清单',category:'说明',body:C},shield:{label:'防护边界',category:'说明',body:'<path d="M24 4L42 11v15Q40 39 24 45Q8 39 6 26V11Z"/><path d="M16 25l6 6 11-14" stroke="ACCENT"/>'},
 magnifier:{label:'检查',category:'说明',body:'<circle cx="20" cy="20" r="13"/><path d="M30 30l13 13 M13 19q1-7 8-7" stroke="ACCENT"/>'},
 warning:{label:'注意与风险',category:'状态',body:'<path d="M24 4L46 43H2Z"/><path d="M24 17v12 M24 35v1" stroke="ACCENT" stroke-width="3"/>'},
 clock:{label:'等待与时间',category:'状态',body:'<circle cx="24" cy="25" r="18"/><path d="M24 12v14l10 5" stroke="ACCENT"/>'},
 'check-circle':{label:'完成',category:'状态',body:'<circle cx="24" cy="24" r="19"/><path d="M12 24l8 8 16-19" stroke="ACCENT" stroke-width="3"/>'},
 'x-circle':{label:'失败',category:'状态',body:'<circle cx="24" cy="24" r="19"/><path d="M16 16l16 16 M32 16L16 32" stroke="ACCENT"/>'},
 info:{label:'说明',category:'说明',body:'<circle cx="24" cy="24" r="19"/><path d="M24 21v13 M24 13v1" stroke="ACCENT" stroke-width="3"/>'},
 lightbulb:{label:'想法',category:'说明',body:'<path d="M16 32C16 25 9 24 9 17a15 15 0 0 1 30 0c0 7-7 8-7 15Z M16 37h16 M20 43h8"/><path d="M18 16q1-5 6-5" stroke="ACCENT"/>'},
 target:{label:'重点目标',category:'说明',body:'<circle cx="23" cy="25" r="18"/><circle cx="23" cy="25" r="10"/><path d="M23 25L43 5 M34 6l8-1v8" stroke="ACCENT"/>'},
 gear:{label:'配置',category:'应用',body:'<path d="M19 3h10l2 7 6-3 7 8-5 5 6 5-3 10-8-1-1 9H21l-2-8-7 3-7-9 5-6-7-4 4-10 8 2Z"/><circle cx="25" cy="24" r="8" stroke="ACCENT"/>'},
 document:{label:'文档',category:'业务',body:D},folder:{label:'文件',category:'业务',body:F},
 globe:{label:'网络',category:'应用',body:'<circle cx="24" cy="24" r="20"/><ellipse cx="24" cy="24" rx="9" ry="20"/><path d="M4 24h40 M7 14h34 M7 34h34" stroke="ACCENT"/>'},
 cpu:{label:'计算资源',category:'应用',body:'<rect x="10" y="10" width="28" height="28" rx="3"/><rect x="17" y="17" width="14" height="14" stroke="ACCENT"/><path d="M16 2v8 M24 2v8 M32 2v8 M16 38v8 M24 38v8 M32 38v8 M2 16h8 M2 24h8 M2 32h8 M38 16h8 M38 24h8 M38 32h8"/>'},
 person:{label:'参与者',category:'人员',body:P},
 team:{label:'团队',category:'人员',body:'<circle cx="24" cy="12" r="7"/><circle cx="8" cy="18" r="5"/><circle cx="40" cy="18" r="5"/><path d="M12 43V33q0-11 12-11t12 11v10Z M2 40V31q0-8 9-8 M46 40V31q0-8-9-8"/>'},
 customer:{label:'客户',category:'人员',body:P+'<path d="M33 25h12v13H33Z M37 25v-3a2 2 0 0 1 4 0v3" stroke="ACCENT" fill="PAPER"/>'},
 admin:{label:'管理员',category:'人员',body:P+'<circle cx="36" cy="30" r="5" fill="PAPER" stroke="ACCENT"/><path d="M36 35v9 M36 40h6" stroke="ACCENT"/>'},
 browser:{label:'Web应用',category:'应用',body:'<rect x="3" y="6" width="42" height="35" rx="4"/><path d="M3 15h42 M9 10h1 M14 10h1 M19 10h1"/><path d="M11 23h16 M11 30h25" stroke="ACCENT"/>'},
 mobile:{label:'移动应用',category:'应用',body:'<rect x="13" y="2" width="23" height="44" rx="4"/><path d="M21 7h7 M21 41h7 M18 15h13v18H18Z" stroke="ACCENT"/>'},
 desktop:{label:'桌面应用',category:'应用',body:'<rect x="3" y="4" width="42" height="28" rx="3"/><path d="M24 32v10 M13 43h22 M10 12h13 M10 19h25" stroke="ACCENT"/>'},
 api:{label:'接口',category:'应用',body:'<path d="M15 8q-7 0-7 8v3l-5 5 5 5v3q0 8 7 8 M33 8q7 0 7 8v3l5 5-5 5v3q0 8-7 8"/><path d="M19 29l10-10 M18 18h1 M29 30h1" stroke="ACCENT"/>'},
 service:{label:'后台服务',category:'应用',body:'<rect x="5" y="5" width="38" height="15" rx="3"/><rect x="5" y="28" width="38" height="15" rx="3"/><path d="M11 12h2 M11 35h2 M20 12h16 M20 35h16" stroke="ACCENT"/>'},
 worker:{label:'后台任务',category:'应用',body:'<rect x="5" y="5" width="38" height="27" rx="3"/><path d="M13 15l6 6-6 6 M23 27h11 M14 41h20 M24 32v9" stroke="ACCENT"/>'},
 database:{label:'数据存储',category:'应用',body:'<ellipse cx="24" cy="9" rx="18" ry="6"/><path d="M6 9v30c0 8 36 8 36 0V9 M6 23c0 8 36 8 36 0 M6 32c0 8 36 8 36 0"/>'},
 queue:{label:'消息队列',category:'应用',body:'<rect x="2" y="13" width="13" height="23" rx="2"/><rect x="18" y="13" width="13" height="23" rx="2"/><rect x="34" y="13" width="12" height="23" rx="2"/><path d="M5 18l4 5 4-5 M21 18l4 5 4-5 M37 18l3 5 3-5" stroke="ACCENT"/>'},
 cloud:{label:'外部云服务',category:'应用',body:'<path d="M11 38a9 9 0 0 1-2-18 15 15 0 0 1 29-3 11 11 0 0 1 1 21Z"/><path d="M18 29h13" stroke="ACCENT"/>'},
 gateway:{label:'网关',category:'应用',body:'<path d="M4 43V10 M44 43V10 M4 17L24 8L44 17 M12 14v29 M20 10v33 M28 10v33 M36 14v29"/>'},
 order:{label:'订单',category:'业务',body:C+'<path d="M12 14l2 2 3-4" stroke="ACCENT"/>'},
 payment:{label:'支付',category:'业务',body:'<rect x="2" y="9" width="44" height="30" rx="4"/><path d="M2 18h44 M8 31h12 M33 30h7" stroke="ACCENT"/>'},
 inventory:{label:'库存',category:'业务',body:'<path d="M3 23h18v20H3Z M27 23h18v20H27Z M15 3h18v16H15Z M8 23v6h8v-6 M32 23v6h8v-6 M20 3v6h8V3"/>'},
 product:{label:'商品',category:'业务',body:'<path d="M4 13L24 3l20 10v23L24 46 4 36Z M4 13l20 11 20-11 M24 24v22"/><path d="M13 8l21 10v9" stroke="ACCENT"/>'},
 contract:{label:'合同',category:'业务',body:D+'<path d="M21 41l19-19 5 5-18 18-7 1Z" fill="PAPER" stroke="ACCENT"/>'},
 shipping:{label:'物流',category:'业务',body:'<path d="M2 9h28v28H2Z M30 20h9l7 10v7H30Z"/><circle cx="12" cy="38" r="5" fill="PAPER"/><circle cx="37" cy="38" r="5" fill="PAPER"/><path d="M35 24v7h9" stroke="ACCENT"/>'},
 approval:{label:'审批',category:'业务',body:C+'<path d="M24 34l7 7 14-18" stroke="ACCENT" stroke-width="3"/>'},
 report:{label:'报表',category:'业务',body:'<path d="M6 3v40h38"/><path d="M13 37V26h6v11 M25 37V17h6v20 M37 37V7h6v30" stroke="ACCENT"/>'},
 calendar:{label:'排期',category:'业务',body:'<rect x="4" y="8" width="40" height="36" rx="3"/><path d="M4 19h40 M14 3v12 M34 3v12 M12 27h4 M23 27h4 M34 27h4 M12 36h4 M23 36h4" stroke="ACCENT"/>'},
 message:{label:'消息',category:'应用',body:'<path d="M3 6h42v29H18L8 45V35H3Z"/><path d="M11 15h26 M11 23h18" stroke="ACCENT"/>'},
 audit:{label:'审计',category:'业务',body:D+'<circle cx="33" cy="31" r="9" fill="PAPER" stroke="ACCENT"/><path d="M39 38l6 7" stroke="ACCENT"/>'},
 link:{label:'集成关系',category:'说明',body:'<path d="M18 30l-4 4a8 8 0 0 1-11-11l9-9a8 8 0 0 1 12 1 M30 18l4-4a8 8 0 0 1 11 11l-9 9a8 8 0 0 1-12-1"/><path d="M15 33l18-18" stroke="ACCENT"/>'},
 lock:{label:'权限与约束',category:'说明',body:'<rect x="7" y="21" width="34" height="24" rx="3"/><path d="M14 21V12a10 10 0 0 1 20 0v9 M24 30v7" stroke="ACCENT"/>'},
 question:{label:'待确认',category:'说明',body:'<circle cx="24" cy="24" r="20"/><path d="M16 17c0-12 20-12 17 1-2 7-9 3-9 12 M24 36v1" stroke="ACCENT"/>'}
});
export function renderFamilyIcon(id,{x=0,y=0,size=40,theme={ink:'#111111',accent:'#FF6A00',nodeFill:'#FFFFFF',rough:false}}={}){
 if(!Object.hasOwn(FAMILY_ICONS,id))throw Error('未知通用图标：'+id);
 if(![x,y,size].every(Number.isFinite)||size<24)throw Error('通用图标至少24px，坐标须有效');
 const item=FAMILY_ICONS[id],body=item.body.replaceAll('ACCENT',theme.accent).replaceAll('PAPER',theme.nodeFill);
 return `<g data-family-icon="${id}" aria-label="${escapeXml(item.label)}" transform="translate(${x} ${y}) scale(${size/48})" fill="none" stroke="${theme.ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}${theme.rough?`<g opacity=".18" transform="translate(.5 -.4)">${body}</g>`:''}</g>`;
}
export const CALLOUTS=Object.freeze({note:{label:'说明',icon:'info'},attention:{label:'注意',icon:'warning'},focus:{label:'重点',icon:'target'},risk:{label:'风险',icon:'warning'},constraint:{label:'约束',icon:'lock'},assumption:{label:'假设',icon:'lightbulb'},unknown:{label:'待确认',icon:'question'},conclusion:{label:'结论',icon:'clipboard'},action:{label:'后续行动',icon:'calendar'}});
