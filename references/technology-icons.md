# 技术中间件与工具图标

本地资产：`assets/icons/manifest.json`，固定来源Devicon 2.18.0、Simple Icons 16.38.1与Remix Icon 4.9.1。每个SVG记录别名、版本、原URL、SHA256；上游原始文件保留用于追溯；出图默认读取提前生成的主题配色版本。各来源许可证随包保存在 `assets/icons/LICENSE.devicon`、`LICENSE.simple-icons`、`LICENSE.remixicon`；品牌归属及标识用途见Devicon项目声明，不把素材库许可解释为厂商背书。

## 已包含的技术资源

Redis、MySQL、PostgreSQL、Kubernetes、Docker、Apache Kafka、RabbitMQ、Nginx、MongoDB、Elasticsearch、Java、Spring、React、Node.js、Prometheus、Grafana、TypeScript、Python、Git、Linux，以及支付宝（alipay）、微信（wechat）、微信支付（wechatpay），共23种。后三者分别登记，不混用微信与微信支付。

PG/postgres→postgresql；k8s→kubernetes；Kafka→apachekafka；Spring Boot→spring；node.js→nodejs。解析只用于明确的technology字段，不从业务名或“数据库”“缓存”“集群”等角色词推断厂商品牌。Spring图标表示技术家族，不假装是独立Spring Boot品牌图。未知项返回null，保留技术名并用通用类型图形；不得静默换成相近品牌。

## 显示规则

图标帮助识别已给技术，不替代节点名称、职责、类型或协议。缓存节点未提供Redis时不能配Redis图标；普通PostgreSQL不能偷换AWS RDS或Azure数据库服务。型号/版本/部署状态也不由图标推断。

用户已明确要求不沿用品牌原色：先下载固定版本SVG，再按十二主题预制双色配色，保留识别轮廓/透明区域与必要明暗细节。默认从manifest.themed[style]读取，不每图联网、不每图重画。配色版本属于本项目主题适配，源文件/来源/hash与许可保留；不称为厂商官方配色。

技术名仍保留。深底主题的图标前景/留白同步适配，不能简单全部刷成一个颜色导致内部细节消失。经典/考拉用黑橙或主题深橙，科技用明亮主题色和深底；未知名称不套品牌。

## 代码入口

`style-kit.mjs`的resolveIcon(name)返回规范ID或null，iconImage(name,x,y,size,{style})核验预制配色文件SHA256后返回自包含SVG image片段。SVG资源内嵌为data URI，出图离线，无需请求CDN。导出器阻止外部网络/文件资源，允许自包含图像数据。下游正式渲染器仍需执行内容与图型校验，单纯匹配图标不等于业务正确。

## 新增资源

按明确技术名称从可追溯源添加原始SVG、许可、版本、别名和hash，检查脚本/事件属性/外部资源；更新资源目录及用例。不要每次绘图临时下载，也不默认把整套图标库作为模型输入。当前云厂商专属服务图标未成套内置，遇到未包含服务用准确文字/通用类型图，不宣称官方图标已存在。

来源：https://devicon.dev/ 、https://github.com/devicons/devicon/tree/v2.18.0 。
