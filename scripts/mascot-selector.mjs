import {resolveCape} from './mascot-assets.mjs';
/** Choose an illustration, never a new assertion about business status. */
export function selectMascot(model){
 const explicit=model?.mascotState;if(explicit!==undefined&&explicit!=='auto'){const pose=resolveCape(explicit);if(!pose)throw Error('未知披风考拉造型：'+explicit);return {pose,reason:'explicit',outfit:'cape'};}
 if(model?.notes?.some(n=>n.kind==='risk'&&n.trigger&&n.impact))return {pose:'alert',reason:'explicit-risk-note',outfit:'cape'};
 const subject=[model?.title,model?.question,model?.scope].filter(Boolean).join(' ');
 if(/权限|鉴权|安全|风控|防御|守护|authorization|security|permission/iu.test(subject))return {pose:'guardian',reason:'security-topic-illustration',outfit:'cape'};
 if(/审计|稽核|检查清单|校验|核验|验收|检查|audit|inspection|verification|checklist/iu.test(subject))return {pose:'checking',reason:'inspection-topic-illustration',outfit:'cape'};
 for(const [pattern,pose]of [[/阅读|读书|reading|library/iu,'reading'],[/咖啡|coffee|café/iu,'coffee'],[/旅行|出行|travel/iu,'travel'],[/运动|健身|exercise|sport/iu,'sport'],[/休息|睡眠|resting|sleep/iu,'rest']])if(pattern.test(subject))return {pose,reason:'lifestyle-topic-illustration',outfit:'cape'};
 if(['class','er','domain-model','context-map','event-storming'].includes(model?.type))return {pose:'thinking',reason:'model-explanation',outfit:'cape'};
 if(['gantt','roadmap'].includes(model?.type))return {pose:'laptop',reason:'planning-illustration',outfit:'cape'};
 if(/排期|日程|工作计划|编程|代码|开发工具|\b(planning|schedule|programming|coding|development tools)\b/iu.test(subject))return {pose:'laptop',reason:'work-topic-illustration',outfit:'cape'};
 return {pose:'explaining',reason:'neutral-explanation',outfit:'cape'};
}
