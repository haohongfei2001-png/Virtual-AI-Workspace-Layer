# VAIWL 开发中心

**用户打开 ChatGPT 就能看见手头的工作，点一次进入原来的聊天，返回时还认得刚才的位置。** 整理与查找不打断原生输入。没有模型、网络慢或网页局部变化时，用户仍能继续工作。

## 开发入口

接手时核对 [AGENTS](AGENTS.md) 和当前分支，按[任务中心](TASK_CENTER.md#当前任务)找到最先中断的用户操作。开发者负责从复现、修复到同包复验的全过程。原 [A–G 计划](docs/DEVELOPMENT_PLAN.md)保留全部任务、依赖和历史裁决。各中心按用户操作索引这份计划，原始回执只在 [STATUS](docs/STATUS.md) 记录一次。

1. 先读[设计中心](DESIGN_CENTER.md)、[审美规范](AESTHETIC_CENTER.md)和[2026-12-29 权威原件](design/approved/2026-12-29/)。正式扩展须按本版高还原，沿现有任务实施。在[问题中心](ISSUE_CENTER.md#问题归类)追到最早作错的决定，找出共享该逻辑的其他入口。
2. 用原失败操作、共用入口和正常对照检验修改。优先缩小受影响的范围。正常路径一律退出、反复要求刷新或把全部聊天列为未知，都未解决问题。
3. 用同一候选连贯操作，对照[整页观感](AESTHETIC_CENTER.md#同屏对照)和[实际响应](PERFORMANCE_CENTER.md#速度与稳定性)。新证据改变结论才重开对应任务。保留低频但后果严重的反例。

## 一次运行

安装锁定的工具后，在仓库根目录执行下列命令。使用已有的隔离测试浏览器时，将 `FREE_CHROME_EXECUTABLE` 设为它的可执行文件，否则按 Playwright 锁定版本安装 Chromium。

```sh
npm ci --prefix extension/tooling --ignore-scripts --no-audit --no-fund
npm ci --prefix tests/b1/tooling --ignore-scripts --no-audit --no-fund
tests/b1/tooling/node_modules/.bin/playwright install chromium
node tools/check-product.mjs --output /tmp/vaiwl-candidate-1
```

每次选一个空缺的输出目录。[检查程序](tools/check-product.mjs)打包 Browser Local 扩展，读取候选自身的构建清单，在隔离配置中拦截请求、注入合成网页并使用实际扩展。项目页检测包含原生按钮、重复标签、文件页、撤销与卸载。其余检查分别使用模拟通信、原诊断构建或回环地址专用包，覆盖归属、焦点、最后滚动、页头遮挡及两种首页连续操作。结束时独立重建并比对 ZIP。终端给出每项日志与 `result.json` 的路径，任一失败均返回非零。报告中的 `ISOLATED_PASS` 只用于离线回归。

交付验收时用 `node tools/check-product.mjs --measure-return` 运行同一套检查并实测双向切换。任一方向 p95 未达到[性能目标](PERFORMANCE_CENTER.md#速度与稳定性)，即使功能检查全部通过，命令仍以失败退出。

先按[高速连续操作](PERFORMANCE_CENTER.md#高速连续操作)复测首击、固定节奏往返、连续输入，再看同包项目卡片、长聊天和刷新。不得让计时器等到界面就绪才开始下一次操作。远程终端在 Mac 上可用 `zsh tools/check-product-mac.zsh` 在独立后台进程运行同一条 `--measure-return`，无需更改显示或系统电源设置。报告保留启动环境，终端直跑结果另列。

提交推送时，现有 CI 在完整流程中追加 `node tools/check-product.mjs --core`，执行本批归属、滚动与候选包回归。完整流程保留原有单元、持久化、生命周期和旅程测试。单独运行一次快速检查不代表完整流程通过。

候选包在项目页用同一个输入框分五段键入 144 个字符，首尾间隔至少 64 秒。逐段检查焦点、光标、原生草稿、框架身份，最后回到原生再进入。此项同时进入 `--core`。新增归属复验覆盖同一聊天在两个项目出现、普通地址排在项目前面、先见成员后见项目、跨批次地址变化。

单独检查合成页面连续键入时，用下面的命令。它保留 16 格的原顺序。仅定位窄窗或宽窗问题时可额外设置 `FREE_UI10_TYPING_BY_WIDTH=1`，此时各宽度使用独立文档，不能证明跨宽度连续使用。

```sh
FREE_UI10_INTERACTIONS=1 FREE_UI10_TYPING_STRESS=1 node tests/host/ui10-package-matrix-browser.mjs /tmp/vaiwl-input.json MODERN
```

## 产品完工标准

| 用户要完成的事 | 验收依据 |
| --- | --- |
| 找对工作 | 近期真实项目与聊天可达，同名不混，原名与成员正确，普通聊天、未知归属、未加载历史均有准确入口。 |
| 自然接续 | 新聊天与可信活动及时出现，旧项自然下沉。切段、展开、阅读、返回后，用户能接着操作同一项。 |
| 放心使用原生功能 | 新建、搜索、模型、附件、输入法和生成均能使用。操作只执行一次，未发送内容不丢失。 |
| 长期使用与退出 | 刷新、休眠、多标签与升级可恢复，切换身份不泄露。人工资料受保护，停用后原生功能与布局完好。 |
| 用起来接近原生 | 同一正式候选按[同屏对照](AESTHETIC_CENTER.md#同屏对照)核对浅深色、窄窗、展开、侧栏、菜单与设置，证实定稿的外观和连续操作。点击、滚动和输入满足原预算。缺实装证据或仍有未获认可的偏差时保持待验。 |

按[验收矩阵](docs/research/FREE_PRO_ACCEPTANCE.md)在同一候选上逐项核对。本人日用先验 J1–J4 适用部分，完整 Free 看 FR-01 至 FR-15 及对应子场景。保留个人必需、发布完善、后续优化、取消简化四档。缺现场证据记待验，已复现的失败在相同条件复验前仍未通过。不得拼接不同版本的局部结果。

## 权限与范围

沿用[授权记录](docs/AUTHORITY.md)与[隐私和恢复规则](docs/PRIVACY_SAFETY_RECOVERY.md)。以所有者最新指令为准，历史单次授权不自动重置。真实账户、原生写入、费用和发布按实际授权分别处理。遇到冲突，在原任务写明冲突及影响，向所有者报告并继续独立工作。Free 优先，Pro 沿[原分工](docs/FREE_PRO_PRODUCT_SCOPE.md)接续。完工、可发布与已经发布分开报告。
