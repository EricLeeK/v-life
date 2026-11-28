# V-Life 界面设计与维护

以当前应用的页面、共享组件和样式为准。本文记录现行视觉语言及维护入口。需要判断功能是否对用户开放时，查看应用路由和功能开关。[应用路由](../src/App.tsx) · [功能开关](../src/lib/featureFlags.ts)

## 品牌与主题

- 侧栏展开使用彩色品牌标识，收起使用紧凑图标。浏览器和 PWA 使用同批导出的图标。更新品牌资产时，同时检查侧栏、启动页、浏览器标签和安装图标。[品牌标识](../public/v-life-logo.webp) · [紧凑图标](../public/v-life-icon.png) · [网页入口](../index.html) · [PWA 配置](../vite.config.ts)
- 浅色主题用冷灰底、白色卡片与石墨主操作。深色主题用近黑底、深灰卡片与浅色主操作。页面背景、表面、文字、边框与主操作通过各自的语义变量表达。分类、图表和状态色按用途取值，日程事件单独使用 Breezy 配色。主题变更时同步检查首屏、浏览器主题色和 UIArc 控件。[基础变量](../src/index.css) · [Tailwind 映射](../tailwind.config.ts) · [主题同步](../src/components/arc/ArcThemeSync.tsx)
- 常规页面用边框和轻阴影区分内容、控件与浮层。UIArc 组件通过 `.arc-runtime` 接入同一套明暗主题，适配层处理完整颜色，Tailwind 侧接收 HSL 通道。调整 UIArc 时从适配层和来源记录入手。[卡片样式](../src/styles/card-premium.css) · [控件样式](../src/styles/controls.css) · [ArcScope](../src/components/arc/ArcScope.tsx) · [主题适配](../src/styles/arc-warm.css) · [来源记录](../src/vendor/uiarc/provenance.json)
- 正文以 Inter 和系统字体为主。通用标题通过 `.heading-font` 使用圆体优先的字体栈，等宽数字角色用 JetBrains Mono。用现有排版组件处理中文标题分行、正文宽度和省略。[字体角色](../src/index.css) · [排版组件](../src/components/ui/typography.tsx) · [中文排版样式](../src/styles/typography.css) · [文本增强](../src/lib/textEnhancements.ts)
- 导航等常用图标通过 Kubai 与双色图标适配层接入。设置提供彩色、杏色、蓝灰、简约风四种图标风格。[图标适配](../src/components/icons/lucideBridge.tsx) · [图标偏好](../src/lib/iconStyle.ts)

## 页面结构与内容状态

- 桌面侧栏按「今天、生活、成长」分组，可收起至图标。手机采用底部导航与「更多」。页面共用外壳和页眉，项目与学习笔记有各自的全宽工作区。全局搜索支持功能入口和内容结果，可定位到对应记录。[应用外壳](../src/components/AppLayout.tsx) · [桌面侧栏](../src/components/AppSidebar.tsx) · [手机导航](../src/components/MobileNav.tsx) · [全局搜索](../src/components/arc/AppCommandPalette.tsx)
- 加载时保留可用的页面外壳，用骨架表示等待。读取失败时展示状态和重试入口。查询成功且无记录时才展示空态与适当的创建入口。列表有记录后，主空间交给真实内容。[路由骨架](../src/components/routeSkeletons.tsx) · [集合状态组件](../src/components/concepts/CollectionFeedback.tsx)
- Hairline 概念图按模块对应，空态可用完整图形，部分有数据页使用紧凑页眉图。图形是装饰，正文和操作可独立使用。图形目录仍收录考公和日报，当前网页中的备考与日报旧路由分别转到学习笔记与首页。[插画目录](../src/components/concepts/catalog.ts) · [绘制组件](../src/components/concepts/HairlineFigure.tsx) · [应用路由](../src/App.tsx)

## 动效与材质

- 动效曲线按动作选取。入场用 ease-out，退出用 ease-in，屏内位置或尺寸变化用 ease-in-out，持续匀速运动用 linear。拖拽释放和小范围反馈沿用对应的共享弹簧或曲线。[CSS 动效变量](../src/index.css) · [JS 动效变量](../src/lib/motion-tokens.ts)
- 由按钮、卡片打开的详情或抽屉，可以用共享元素或面板形变衔接来源与目标。检查展开、关闭、取消和焦点归还。系统偏好减少动态效果时，沿用共享实现的即时切换或淡入淡出。[连续性动效](../src/lib/continuity.ts) · [来源抽屉](../src/components/arc/OriginSheet.tsx) · [焦点归还](../src/lib/quietEscFocus.ts)
- 液态玻璃用于已接入的 Cirrus 对话表面和全局搜索等局部场景。普通卡片和表单使用各自的主题表面。改玻璃层时检查明暗主题、内容对比度，以及减少透明效果和强制颜色模式下的回退。[玻璃样式](../src/styles/liquid-glass.css) · [玻璃渲染](../src/hooks/useLiquidGlass.ts) · [Cirrus 对话](../src/components/CirrusChatThread.tsx)

## 当前参考页面

| 场景 | 参考实现 |
| --- | --- |
| 生活概览、模块入口与日常信息层级 | [首页](../src/pages/Index.tsx) |
| 日期筛选、指标、图表和表单抽屉 | [记账](../src/pages/Finance.tsx) |
| 日期视图、事件配色和重叠排布 | [日程](../src/pages/Schedule.tsx) |
| 全宽工作区、项目卡和拖放 | [项目页](../src/pages/Projects.tsx) · [看板维护说明](project-board/README.md) |
| 阅读、编辑与 Markdown 排版 | [学习笔记](../src/pages/LearningNotes.tsx) |
| 搜索浮层和对话 | [全局搜索](../src/components/arc/AppCommandPalette.tsx) · [AI 助手](../src/components/AIChatPanel.tsx) |

## 本地预览与素材维护

- 运行 `npm run dev` 后，从登录页进入游客参观，使用示例数据检查实际页面。检查与改动相关的桌面、手机、明暗主题、键盘操作和系统动效偏好。
- 插画预览包含当前和已退役页面的插画。开发环境的业务页面可用 `?design-state=empty` 或 `?design-state=populated` 切换测试数据。[本地插画预览](http://localhost:8080/design/hairline) · [开发预览源码](../src/pages/HairlineDesign.tsx) · [预览数据](../src/lib/designPreview.ts)
- 自定义插画源文件位于 [构建源目录](../scripts/hairline/figures/)。修改后执行 `node scripts/build-hairline-figures.mjs` 重生成静态模块。其余图形来自 Hairline 依赖，静态内核随附许可证。[生成脚本](../scripts/build-hairline-figures.mjs) · [生成模块](../src/components/concepts/generated/figures.js) · [静态内核](../public/hairline/)
- 迭代截图、录屏、比较稿和日志可放在本地忽略目录 `output/`。维护文档链接当前页面、组件和测试。业务方案保留日期与状态，便于追溯各次改动。
