# 56对象、多限界上下文领域全景

这是`domain-landscape`独立组合模板。它不是ER图，也不把八个领域塞进单一domain-model上下文。当前数据为完整明确的合成教学事实，不代表用户实际系统，不承诺这套拆分适用于所有业务。

## 实际对象与聚合

| 限界上下文 | 聚合根 | 对象数 |
|---|---|---:|
| Catalog / 商品 | Product、Category、SKU | 7 |
| Inventory / 库存 | StockItem、WarehouseStock | 7 |
| Order / 订单 | Order、OrderSubmission | 7 |
| Payments / 支付退款 | Payment、Refund | 7 |
| Fulfillment / 履约 | FulfillmentOrder、Shipment | 7 |
| AfterSales / 售后 | ServiceCase、ReturnOrder | 7 |
| Promotion / 营销 | Campaign、CouponBatch、Coupon | 7 |
| Customer / 客户 | Customer、CustomerAccount | 7 |
| 合计 | 18个聚合，每聚合唯一根 | **56** |

实际数量由八个本域模型的nodes数组及浏览器中56个唯一data-node元素独立计算，标题、上下文、聚合框、索引行、字段和方法均不计入对象数。SKU、Coupon需要被别的域按ID引用，因此本教学模型将其作为各自聚合的根，避免把内部实体当成任意对外入口；未为凑数新增对象。

## 画前门禁与核心语义

每个上下文复用现有`validateModel(domain-model)`检查来源、单上下文、聚合根、对象类型、基数及本域跨聚合ID引用。组合模板还明确限制本域结构线：根端数量1、指向本聚合成员、不得重复；本域跨聚合ID引用的目标必须是根。未知字段、fields/methods、隐藏details等拒绝，不能接受后画不出来。

跨域模型独立存于crossRelations，只允许id-reference或event-contract。所有端点必须存在并属于不同域；ID目标必须是对方根；事件契约两端均为根，不混入事件节点或把事件当值对象。composition、FK类型、SQL references字段、悬空端点、跨域直接引用内部成员均拒绝。每条关系都有完整合成来源，明确“不表示SQL外键、所有权、同步调用或事件顺序”。

## 读图

- 每个对象卡片只有English名称（16px）与中文名（14px），没有字段、方法或[root]第三行。
- 聚合标题明确写出根的English与中文名；根卡片强调。实体实线卡片、值对象虚线卡片，图例解释这种区别。
- 38条黑色组合结构线只在各自聚合内。成员端基数直接保留，根端1由图例明确说明。
- X01–X16是16条跨域ID/事件契约；L01–L08是8条本域跨聚合ID引用。上下文标题下列出涉及的连接码；下面的索引完整保留源对象、目标对象、上下文和契约，不绘制一张无法跟踪的全局交叉线网，也不删跨域关系。
- 来源见同名model.json。来源引用通过不等于业务事实已被自动证明。

## 宽度与风格

默认宽2200px，八个上下文按三列、聚合按两列换行；1600px自动改为两列并增高。第三聚合在自己的上下文内换行。代码按实际浏览器字体测量英文长词、中文、聚合标题和索引，始终保持名称字号，不整体缩小或裁切内容。

默认考拉橙色，考拉独立留在底部空白区。十二主题可选，两种线条模式可选；白板根卡片有低密度斜线，便签适用成员卡片有折角，值对象虚线与根身份仍保留。主题只改变表达，不改变56个对象和所有引用。

在Skill目录执行：

```sh
node gallery/domain-landscape.mjs --out ../tech-diagram-workspace/iteration-10/landscape/default --width 2200
node gallery/domain-landscape.mjs --out ../tech-diagram-workspace/iteration-10/landscape/width-1600 --width 1600 --outline normal
node gallery/domain-landscape.mjs --out ../tech-diagram-workspace/iteration-10/landscape/all-styles --all-styles --outline both --width 2200
```

每张图写入SVG、真实PNG、model、report；目录有results及manifest，包含输入与渲染器SHA256、实际宽高、56覆盖与字体/碰撞检查。浏览器检查文本完整、英文/中文字号、文字/节点碰撞、上下文与聚合包含、组合线穿字和索引契约覆盖。本模板使用自己的组合检查，不宣称原15图型增加了一个“全景单域”语义类型，也不修改core、page或build。
