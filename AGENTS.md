# VAIWL执行约束

**每次开发前必须先通读最新版[开发中心](DEVELOPMENT_CENTER.md)。** 新任务、续做、缺陷修复和已获授权的分支开发都适用。按[读取顺序](#唯一读取顺序和正式附件)核对现状，先[审视整个产品定义](DEVELOPMENT_CENTER.md#开发入口)，再决定[原任务](TASK_CENTER.md#当前任务)怎么改。

## 2026-12-29 设计裁定

涉及正式扩展界面时，还须对照[设计中心](DESIGN_CENTER.md)、[审美规范](AESTHETIC_CENTER.md)和[权威原件](design/approved/2026-12-29/)。后续开发须高还原本版。旧文中「完整 v2.7」保留未被替代的功能与安全要求，冲突的外观、交互和控件位置以本次定稿为准。保留历史证据，不把原型或旧图的通过结果计作本版实装验收。单独采纳设计不启动扩展开发。

2026-12-29 用户要求借鉴 Turndeck 的研发体系并继续完成产品。[开发中心](DEVELOPMENT_CENTER.md)统筹现有单一计划，[任务中心](TASK_CENTER.md)给出复验顺序。请用同一候选完成归属、导航、输入、恢复与退出复验。提交前运行 [候选包联测](tools/check-product.mjs)，在 STATUS 分开记录隔离回放、实际账户和本人日用。

2026-10-22用户采纳[PR16体验裁决](https://github.com/haohongfei2001-png/Virtual-AI-Workspace-Layer/pull/16#issuecomment-6335005042)：本人Mac Chrome主用连续体验为个人交付标准。原计划及81项原表现按①个人必需/②发布完善/③后续优化/④取消简化分层；历史结果不改PASS，取消的全历史与逐消息完整审计不转为发布欠账。安全、权限、正确归属、资产、完整v2.7不削弱。

## 正式工作源与权限

用户已批准完整Free持续工程，并正式采纳VA-HOST/1.1 FINAL四份完整技术文件。继续原目录 `/Users/hhf/Documents/GitHub/Virtual-AI-Workspace-Layer`、同一工作树、分支 `codex/vaiwl-free-first-20261013` 和现有Draft PR #16；base保持PR #15。不得另建仓库、worktree、模块分支、额外PR或第二份开发计划，不在main从零重做。

历史文档固化任务的执行者只修改正式计划/规格/必要Canonical引用，不修改src/simulator/tests/STATUS/既有工程证据，不操作Mac/真实ChatGPT、不接管或暂停Codex。Codex原持续工程权限不因这次文档写入被撤回；在自然checkpoint保全自己的未提交/未推送成果，再正常同步最新文档。真实账户/原生写入/PAIA/费用/merge/部署/发布须按AUTHORITY保留独立许可，文档采纳不自动扩权。

## 唯一读取顺序和正式附件

通读开发中心后，核对最新实际HEAD/工作区/owner，再读取STATUS（只看实际记录）、AUTHORITY、唯一 `docs/DEVELOPMENT_PLAN.md`，随后CORE_MECHANISMS_V2_8与当前任务的TECHNICAL_ARCHITECTURE/DATA_MODEL/PRIVACY_SAFETY_RECOVERY/INTERACTION_SPEC/FREE_PRO_ACCEPTANCE。

生产Host任务必须直接读取仓库 `docs/specs/chatgpt-host/` 的四份现行原件：

- `VAIWL_CHATGPT_HOST_SPEC.md`：VA-HOST/1.1 FINAL，16项修订、完整机制、固定G/U边界。
- `VAIWL_HOST_CONTRACTS.d.ts`：完整类型与legacy shim，不能只编译声明而不接实际调用。
- `VAIWL_OFFLINE_ACCEPTANCE.md`：保留原81项全部子场景/历史，按最新个人/发布适用层；独立oracle/变异与J1–J4；原任务/FR逐项对应在FREE_PRO_ACCEPTANCE。
- `VAIWL_CODEX_HANDOFF.md`：直接实施交接，不要求用户另传ZIP或转述。

附件内Round60/head/日期/未提交等是形成时的历史语境；当前正式采用由本计划/最新用户授权确定，不回退或重做后续已完成模块。四文件属于唯一DEVELOPMENT_PLAN引用的技术规格和验收附件，不是独立路线。AI_NAMING_EVALUATION只属后置Pro；FREE_PRO_PRODUCT_SCOPE是范围摘要，旧基线/原始证据不冒充当前代码。

## 当前执行优先级

第一切片为 **B1.F + B2.F1 + C2：空缓存→文档/主体/context→P/C/NONE/UNKNOWN渐进映射→现有FreeUI→真实原生目标/创建入口→唯一四格返回**。在C2/C5/F3最早安排实际Chrome离线frame/manual surface/声明式退出及disable/uninstall验证，不到UI末尾才测试。

公共合同稳定后并行纯parser/send模型、DOM/actions/mount、独立fixture/oracle；共享broker/service/client/navigation/schema和Git只有一个集成writer。随后按原任务完成B2.F2/F3、C3/C4、B4/B5、C5/C6和F1/F3/F4。十万级合成优化目标/原FAIL保留，但不得无限前置于生产适配。缺S/G/U条件仅阻塞对应验收，继续全部无依赖Free任务，不再全面研究或抢跑Pro。

## 硬边界

- Free卡=(scope,nativeProjectId)，只显示原生名/成员；IDless按钮用临时LiveNativeHandle原生激活后提升，不造持久假ID；NONE需要正向语义，UNKNOWN与未加载历史保持可达。
- 不从Workspace/Placement/DisplayIdentity生成Free卡或标题，不删除旧Pro人工作品、工作集/片段/humanRefs。
- HELLO只给文档传输资格，BIND仍需scope；principal/context/body/route分别核验。页面verified、nonce、locator、profile和roster第一项不授权；peek本地、refresh单飞，IDB事务不联网。
- strict UserSendEvent、短期hint、durable observed-self-send锚、可信原生最近活动和ActivityDecision分层；原生更新时间provisional、同域顺序不造日期；观察锚始终provisional且无sentAt，校准due不删除确证ACK，重复不续起点，事件键不随current leaf/observedAt变化。
- 新发送/当前项优先，旧锚可逆下沉；6秒elapsed deadline、30秒/12请求/2重试跨lease/重启/多tab预算保持。不隐式抓全历史、后台开大量隐藏聊天或要求周期导出/ZIP/人工日期维护。
- 生产双框架进入文档流，只有空退出开关使用浏览器 popover。通过 popover-open 驱动独立 reading/纯 history 的限定 CSS mask，禁止HTML inert/hidden/display和native DOM/handler替换；composer/模型/工具/文件/账户/弹层原生优先，唯一阅读四格返回与完整v2.7不削减。可手关不使敏感残留通过。
- 导航先计划，同步决定default，actionId一次派发；未知结果不自动补跳/重发。有未保存风险或风险未知且无native入口时不整页卸载；草稿/Range仅RAM，原节点失效不回写旧草稿。新建仅用户原生入口，取消不造卡，后台代理属独立E。
- 复用同库CAS/inverse/恢复、Native/Evidence/Shared目录、staged HEADER、request-deadline、scope-wide foreground和纯instant缓存；不重建loader/数据库/调度/恢复引擎，不换synthetic标签为production，不改hash算法或放宽护栏。
- native delta与有界continuation/admission同CAS提交，evidence幂等补观察；pending受retention保护，恢复不重放原生send/create或旧授权。
- 离线浏览器使用新隔离Profile/本地fixture，阻断worker外网；不读日常ChatGPT/Chrome/凭证，不改系统代理/DNS/根证书，不绕管理策略。实际PAIA/物理IME/真实跨端不能用占位模拟认证。
- 提交前后核对HEAD，非强制快进/expected-head；并发时吸收最新tree只整合自己的差异，不reset/clean/force-push、不覆盖其他writer、不修改父PR/base/main。

## 完成表达

文档正式采用、合成可运行、完整Host离线候选、LIVE_VERIFIED、FREE-ACCEPTED、RELEASE-READY、PUBLISHED分开。81项及子场景必须实际记录L/D/S/G/U；WEB_MECHANISM_ONLY不计MV3，stop不等于disable，不把旧次数相加为新全套。正常支持profile不能全部UNKNOWN/NATIVE_ONLY过测。实施者继续维护原STATUS/工程证据，只记录本次有直接证据的结果。
