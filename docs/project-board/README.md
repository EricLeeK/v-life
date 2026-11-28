# 项目看板维护

看板位于 `/projects`。项目和学习笔记同属全宽工作区，通用布局和视觉变量见 [界面设计与维护](../interface-design.md)。

## 看板与交互

- 事项分为任务、习惯和里程碑。进度统计纳入任务与里程碑的权重，习惯独立打卡。默认显示待办、进行中、等待中、已完成，“本周”只在有对应数据时显示。[项目页面](../../src/pages/Projects.tsx) · [看板模型](../../src/components/projects/board-model.ts)
- 事项封面读取 `cover_preset`，自动模式在里程碑使用鼠尾草色。项目图标可从预设选择，空值由项目名称匹配。颜色和纸纹属于看板内的局部表达。[事项卡片](../../src/components/projects/ProjectWorkCard.tsx) · [图标预设](../../src/components/projects/project-icons.ts) · [看板样式](../../src/components/projects/project-board.css)
- 看板处理跨列、列内拖动和位置恢复。调整时检查普通浏览和编辑模式、筛选后的落位、取消，以及保存失败后的回读。[看板网格](../../src/components/projects/WeightedTaskGrid.tsx) · [看板回归](../../src/components/projects/WeightedTaskGrid.test.tsx) · [移动事务迁移](../../supabase/migrations/20261101110000_project_board_textures_and_move.sql)
- 共享排序列表用于项目侧栏与待办分类。事项看板的拖拽另有布局与帧序列回归。[共享排序列表](../../src/components/sortable/SortableList.tsx) · [编辑布局测试](../../tests/e2e/project-edit-layout.spec.ts) · [落位检查](../../scripts/drag-weight/project-drop-check.mjs)
