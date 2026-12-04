import {FAMILY_ICONS} from './icon-family.mjs';

// These are subject illustrations, not evidence that a check has passed.
const rules=[
 {icon:'checklist-shield',reason:'security-check-purpose',test:s=>security(s)&&/检查|校验|核验|验收|检查清单|合规|保障|\b(check|checks|checklist|verification|compliance|assurance)\b/iu.test(s)},
 {icon:'lock',reason:'permission-purpose',test:s=>/权限|鉴权|认证|访问控制|身份验证|\b(permission|permissions|authorization|authentication|access control|identity verification)\b/iu.test(s)},
 {icon:'shield',reason:'security-purpose',test:security},
 {icon:'audit',reason:'audit-purpose',test:s=>/审计|稽核|\b(audit|auditing)\b/iu.test(s)},
 {icon:'clipboard',reason:'checklist-purpose',test:s=>/清单|\b(checklist|reconciliation)\b/iu.test(s)},
 {icon:'magnifier',reason:'inspection-purpose',test:s=>/检查|检索|搜索|核验|\b(inspection|inspect|search|verification)\b/iu.test(s)},
 {icon:'quality',reason:'quality-purpose',test:s=>/质检|质量|\b(quality|quality control)\b/iu.test(s)},
 {icon:'procurement',reason:'procurement-purpose',test:s=>/采购|\b(procurement|purchasing|purchase order)\b/iu.test(s)},
 {icon:'inquiry',reason:'inquiry-purpose',test:s=>/询盘|询价|\b(inquiry|inquiries|request for quotation|rfq)\b/iu.test(s)},
 {icon:'quote',reason:'quotation-purpose',test:s=>/报价|\b(quotation|quote|quotes)\b/iu.test(s)},
 {icon:'bearing',reason:'bearing-purpose',test:s=>/轴承|\b(bearing|bearings)\b/iu.test(s)},
 {icon:'warehouse',reason:'warehouse-purpose',test:s=>/仓库|仓储|\b(warehouse|warehousing)\b/iu.test(s)},
 {icon:'inventory',reason:'inventory-purpose',test:s=>/库存|\b(inventory|stock lot|stock reservation)\b/iu.test(s)},
 {icon:'shipping',reason:'shipping-purpose',test:s=>/物流|配送|运输|发运|\b(shipping|shipment|logistics|transport)\b/iu.test(s)},
 {icon:'delivery',reason:'delivery-purpose',test:s=>/交付|\b(delivery|fulfilment|fulfillment)\b/iu.test(s)},
 {icon:'supplier',reason:'supplier-purpose',test:s=>/供应商|\b(supplier|vendor)\b/iu.test(s)},
 {icon:'payment',reason:'payment-purpose',test:s=>/支付|退款|收款|\b(payment|refund|billing)\b/iu.test(s)},
 {icon:'transaction',reason:'transaction-purpose',test:s=>/交易|结算|\b(transaction|settlement|trade)\b/iu.test(s)},
 {icon:'order',reason:'order-purpose',test:s=>/订单|\b(order|orders)\b/iu.test(s)},
 {icon:'product',reason:'product-purpose',test:s=>/商品|产品|\b(product|products|sku|spu)\b/iu.test(s)},
 {icon:'contract',reason:'contract-purpose',test:s=>/合同|\b(contract|contracts)\b/iu.test(s)},
 {icon:'customer',reason:'customer-purpose',test:s=>/客户|顾客|\b(customer|customers)\b/iu.test(s)},
 {icon:'admin',reason:'administrator-purpose',test:s=>/管理员|\b(administrator|admin)\b/iu.test(s)},
 {icon:'team',reason:'team-purpose',test:s=>/团队|组织|\b(team|organization|organisation)\b/iu.test(s)},
 {icon:'person',reason:'person-purpose',test:s=>/用户|人员|参与者|\b(user|person|actor|participant)\b/iu.test(s)},
 {icon:'report',reason:'report-purpose',test:s=>/报表|统计报告|\b(report|reporting|analytics)\b/iu.test(s)},
 {icon:'calendar',reason:'planning-purpose',test:s=>/排期|日程|\b(schedule|calendar|planning)\b/iu.test(s)},
 {icon:'folder',reason:'file-purpose',test:s=>/文件|目录|\b(file|files|folder|directory)\b/iu.test(s)},
 {icon:'document',reason:'document-purpose',test:s=>/文档|资料|\b(document|documentation)\b/iu.test(s)}
];
function security(s){return /安全|防护|防御|守护|风控|\b(security|defense|defence|protection|safeguard|risk control)\b/iu.test(s);}
const normalize=s=>String(s??'').replace(/([a-z\d])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ').trim();
const result=(icon,reason,source)=>({icon,reason,source,statusAssertion:false});
const negated=s=>/不涉及|不包含|不执行|不需要|无需|非安全|\b(no security|without security|not applicable)\b/iu.test(s);
const comparison=s=>/对比|比较|\b(versus|comparison|compare)\b/iu.test(s);

function selectSubject(value,source){
 const subject=normalize(value);if(!subject||negated(subject))return null;
 // A comparison/list is not a single purpose. Its caller retains the ordinary fallback.
 if(comparison(subject))return null;
 const matches=rules.filter(rule=>rule.test(subject));
 if(!matches.length)return null;
 const specific=matches[0];
 if(specific.icon==='checklist-shield'||specific.icon==='lock'||specific.icon==='shield'||specific.icon==='audit')return result(specific.icon,specific.reason,source);
 const distinct=[...new Set(matches.map(r=>r.icon))];
 // A clear compound such as "purchase order" has a conventional more specific symbol.
 const refinements={procurement:['order'],shipping:['order'],inventory:['product'],customer:['person'],admin:['person']};
 if(distinct.some(icon=>icon!==specific.icon&&!refinements[specific.icon]?.includes(icon)))return null;
 return result(specific.icon,specific.reason,source);
}

/** Resolve a prepared subject icon; display placement and technology icons remain the caller's job. */
export function selectSemanticIcon(node){
 if(!node||typeof node!=='object')return null;
 if(typeof node.icon==='string'&&node.icon.trim()){
  if(!Object.hasOwn(FAMILY_ICONS,node.icon))throw Error('未知通用图标：'+node.icon);
  return result(node.icon,'explicit-icon','explicit');
 }
 if(typeof node.technology==='string'&&node.technology.trim())return null;
 const primary=[node.label,node.english].filter(v=>typeof v==='string'&&v.trim());
 if(primary.some(s=>negated(s)||comparison(s)))return null;
 for(const text of primary){const chosen=selectSubject(text,'node-name');if(chosen)return chosen;}
 // Do not let supporting prose override an ambiguous/multi-purpose name.
 if(primary.length)return null;
 return selectSubject(node.description,'node-description');
}

/** Overall subject only; a lone leaf node never determines a whole diagram's decoration. */
export function selectDecorationIcon(model){
 if(!model||typeof model!=='object')return null;
 if(typeof model.title==='string'&&(negated(model.title)||comparison(model.title)))return null;
 // Only inspect the primary title/question so boilerplate scope disclaimers (e.g. "核对") never inject unrelated clipboards.
 for(const key of ['title','question']){const text=model[key];if(typeof text!=='string'||!text.trim())continue;const selected=selectSubject(text,'diagram-'+key);if(selected&&(key==='title'||selected.icon!=='clipboard'))return selected;}
 return null;
}

// Fail at module load if a future edit accidentally points to an unprepared automatic asset.
for(const rule of rules)if(!Object.hasOwn(FAMILY_ICONS,rule.icon))throw Error('未预备的语义图标：'+rule.icon);
