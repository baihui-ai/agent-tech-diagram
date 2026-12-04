# 订单、客户与支付：11对象中等专题

这是[原22对象六聚合教学模型](domain-fulfillment-22.json)的**限定投影视图**，不是删减后的全量架构，也不是用户生产事实。仅展示订单、客户、支付三个聚合：商品、库存、发运未显示，其对象/关系仍保留在原模型中。本图caption及scope均明确这一范围。

## 独立预期

- 11个原节点，3个聚合：orders有Order/OrderLine/OrderAddress/OrderTotal；customers有Customer/CustomerContact/CustomerName/CustomerPhone；payments有Payment/PaymentAttempt/PaidAmount。
- 3根、3实体、5值对象，三个聚合全部成员均保留。
- 保留范围内10条原边：8条成员组合及ref_0（Order→Customer，customerId）、ref_2（Payment→Order，orderId）。其余涉及外部三聚合的边只是不在本视图展示，不表示已删除。
- 原ID、label/english、kind、group、evidence、基数、reference和关系类型逐项不变；原sources完整保留，另加projection_scope说明来自原文件及视图范围。
- focus仍为Order；文字锁定包括11名称、10原关系标签及范围说明。中等是实际内容量11对象，不以像素大小或density参数伪装复杂度。
- 默认SVG/PNG应完整呈现，最小有效文字12px。新阅读UI默认150%对应至少18px视觉字号，原尺寸为100%对应1:1源尺寸；适宽若低于12px必须提示，不能将缩略图当作可读验收。

## 本轮证据

`tech-diagram-workspace/iteration-9/independent/medium-domain-probe/projection-oracle.json`在调用实现前登记原始11节点、10边、3组及原文件hash。`results.json`记录9项投影完整性比较均true（成员/关系/组深比较、ID、数量、原模型未改），真实模型校验与默认考拉SVG/PNG均通过；源图约2935×1411，最小有效字号12。

这是一个代表主题结果；全12主题整合与150%/焦点/全窗口/390px阅读UI由主Agent整合后另行实测，不提前声称通过。旧22模型及其他生产文件未修改。
