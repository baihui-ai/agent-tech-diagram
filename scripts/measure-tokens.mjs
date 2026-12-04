#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {getEncoding} from 'js-tiktoken';
const {values}=parseArgs({options:{model:{type:'string'},svg:{type:'string'},out:{type:'string'},before:{type:'string'},after:{type:'string'}}});
const encode=getEncoding('o200k_base'),count=text=>({tokens:encode.encode(text).length,characters:text.length});
let result={tokenizer:'js-tiktoken@1.0.21/o200k_base',scope:'制品文本长度，不是实际模型API账单/推理Token，不能单凭长度证明生成质量等价'};
if(values.model&&values.svg){const model=await readFile(values.model,'utf8'),svg=await readFile(values.svg,'utf8'),normalized=svg.replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/g,'[local-prebuilt-icon]');result={...result,model:count(model),equivalentSvgWithoutEmbeddedIconBytes:count(normalized),svgRaw:count(svg),limits:['SVG与模型来自同一次渲染，符号和主题模板由程序提供','移除本地图标编码再比较，避免以资源体积夸大输出节省','不是对另一个模型生成手写SVG的实际API调用比较']};}
else if(values.before&&values.after){result={...result,before:count(await readFile(values.before,'utf8')),after:count(await readFile(values.after,'utf8')),limits:['两份输入上下文打包内容须在报告中说明','遇到歧义仍需加载图型长规范及原始事实，不能删事实省Token']};}
else throw Error('需要--model/--svg或--before/--after，并提供--out');
if(!values.out)throw Error('需要--out');await mkdir(dirname(resolve(values.out)),{recursive:true});await writeFile(values.out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
