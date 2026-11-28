<p align="center">
  <img src="./public/v-life-logo.webp" width="112" height="112" alt="V-Life 标识">
</p>

<h1 align="center">V-Life</h1>

<p align="center">
  <a href="#-快速体验">快速体验</a> ·
  <a href="#-生活数据一处联动">功能地图</a> ·
  <a href="#-让-ai-读写你的生活数据">AI 接入</a> ·
  <a href="#-本地部署">本地部署</a>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20201A?logo=react&logoColor=61DAFB">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Edge-3ECF8E?logo=supabase&logoColor=white">
  <img alt="Vite 5" src="https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white">
</p>

V-Life 是一个 AI 辅助的个人生活管理 Web 应用。你可以在这里安排日程和待办、推进项目、整理学习笔记与随想，也可以记录财务、订阅和健康数据。内置 AI 助手、MCP 和 HTTP API 支持按权限查询与更新记录。

## ✨ 产品特性

- **首页概览**集中展示当天安排、待办进度和生活记录。
- **全局搜索**可查找功能和记录，打开结果即可跳到对应位置。
- **游客参观**内置示例数据，打开登录页即可体验主要流程。
- **自托管**使用 Supabase 提供的 Postgres、Auth、RLS 与 Edge Functions。

## 🧭 生活数据一处联动

| 场景 | 能力 |
| --- | --- |
| **今天** | 首页概览、日程、代办仓库与今日待办 |
| **组织** | 项目看板、周期目标、灵感随想、学习笔记 |
| **生活** | 食材保质期、用品成本、订阅服务、热量、体重与围度、16:8 进食窗口 |
| **财务** | 多币种记账、参考汇率换算、月度预算与分类统计 |
| **探索** | 塔罗、星座、生肖、周易、抽签、八字与历史记录 |

桌面侧栏按「今天、生活、成长」分组，移动端使用底部导航。在设置中可以隐藏不常用的模块，并切换明暗主题与图标风格。

## 🚀 快速体验

在本地启动后即可使用游客参观。

```bash
git clone https://github.com/EricLeeK/v-life.git
cd v-life
npm install
npm run dev
```

打开 `http://localhost:8080`，在登录页点击 **游客参观 / Guest Tour**。示例数据保存在浏览器内存中，不会写入后端。

## 🤖 让 AI 读写你的生活数据

### 1. 内置 AI 对话

右下角的 AI 助手支持 OpenAI 兼容接口，可配置 Gemini、GPT、Claude 或自定义服务地址。可选择确认执行、直接执行或仅对话模式。

### 2. Supabase MCP Server

在 **设置 → Agent 连接** 中生成 API Key，选择读取、新增或修改、删除权限与有效期。将地址和 API Key 填入客户端的远程 Streamable HTTP MCP 连接，认证使用 Bearer Token。支持 OAuth 的客户端也可在设置中完成授权。

```text
https://veabdivlfhctseihypzl.supabase.co/functions/v1/mcp-server/mcp
```

连接的权限和有效期可在设置中查看，授权可随时撤销。可用模块、字段和操作见 `vlife://capabilities`。[Agent 连接教程](docs/agent-connection-beginner-guide.md) · [接入与维护](docs/agent-access.md)

### 3. HTTP API

支持 API Key 和 OAuth 2.1，使用 `Authorization: Bearer <token>` 鉴权。

```text
https://shenghuo.homes/api/v1
```

通过 `/capabilities` 查看可用模块，通过 `/openapi.json` 获取接口定义。列表支持分页，写入支持 `Idempotency-Key`。MCP 与 HTTP API 共用数据权限、字段校验和审计。

## 管理员 CLI

站点管理员可在可信环境中用 CLI 查询概览、维护记录和导出备份。

```bash
export VLIFE_SUPABASE_URL="https://<project-ref>.supabase.co"
export VLIFE_SUPABASE_KEY="<service-role-key>"

node cli/vlife.mjs dashboard summary
node cli/vlife.mjs finance create --name="午饭" --amount=850 --currency=JPY --category="餐饮"
node cli/vlife.mjs data export --output=./backup.json
```

请将 `service-role key` 保存在服务端或可信的本地环境中。[CLI 使用说明](./cli/README.md)

## 🛠️ 本地部署

### 1. 配置环境变量

在仓库根目录创建 `.env.local`，填写 Supabase 项目配置。

```bash
VITE_SUPABASE_URL="https://<project-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<anon-key>"
VITE_SUPABASE_PROJECT_ID="<project-ref>"
```

前端只使用受 RLS 保护的 `anon key`。

### 2. 初始化数据库

```bash
supabase link --project-ref <project-ref>
supabase db push
```

迁移文件位于 `supabase/migrations/`，定义数据表、索引和权限策略。

### 3. 启动与检查

```bash
npm run dev       # http://localhost:8080
npm run build     # 生产构建
npm run test      # Vitest
npm run lint      # ESLint
```

## 🧱 技术结构

| 层 | 主要技术 |
| --- | --- |
| 前端 | React 19、TypeScript 5、Vite 5、React Router 6 |
| UI | Tailwind CSS 3、shadcn/ui、Radix UI、Recharts |
| 状态与校验 | TanStack Query、React Hook Form、Zod |
| 后端 | Supabase Postgres、Auth、RLS、Edge Functions |
| AI 与外部接入 | OpenAI 兼容接口、MCP Server、HTTP API |
| 质量 | Vitest、Testing Library、Playwright |

```text
v-life/
├── src/
│   ├── pages/             # 日程、项目、学习、生活记录与设置页面
│   ├── components/        # 布局、业务组件与 shadcn/ui
│   ├── contexts/          # 登录、语言与 Guest Tour
│   ├── hooks/             # Supabase 查询与 mutation
│   └── data/demoSeed.ts   # 游客模式示例数据
├── supabase/
│   ├── migrations/        # 数据表、索引与 RLS
│   └── functions/         # AI Chat、MCP 与自动备份
├── cli/                   # vlife.mjs 命令行客户端
└── tests/e2e/             # Playwright 场景
```

## 🤝 参与开发

界面组件、主题和动效的维护入口见设计文档。[V-Life 界面设计与维护](docs/interface-design.md)

Issue 和 PR 都欢迎。建议从小而清晰的改动开始，并在提交前运行：

```bash
npm run lint
npm run test
npm run build
```

## 📄 License

本项目保留所有权利。复用或分发代码请联系仓库维护者。
