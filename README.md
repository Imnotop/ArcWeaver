# ArcWeaver

基于 AI 的角色扮演聊天平台，支持多模型集成、世界书系统、位置感知对话、剧情管理与语音合成。

## 功能特性

### AI 智能分析

- **自动位置分析** — 每次对话后 AI 自动检测角色位置变动，更新角色所在地点
- **每轮综合分析** — 每 5 轮对话 AI 自动分析并提取角色经历、计划、关系变化与新角色
- **剧情追踪** — AI 自动分析所有对话，更新主线剧情、支线、事件与角色弧光
- **手动触发分析** — 支持手动触发位置分析、轮次分析和剧情分析

### AI 内容生成

- **一键生成世界书** — AI 自动生成世界观条目、地点、通讯方式与相关角色
- **一键生成剧情** — AI 自动生成完整剧情，包含主线、支线、事件与角色发展弧
- **世界书条目生成** — 基于已有世界观数据，AI 补充扩展世界设定

### 位置与通讯系统

- **位置系统** — 每个世界拥有独立地点，角色可自由移动，系统自动追踪角色位置
- **位置群聊** — 同一地点的角色自动加入群聊，支持多角色同时对话
- **通讯系统** — 世界可定义通讯方式（如魔法传音、信鸽），支持跨地点群聊
- **自动同步** — 角色移动时自动退出旧地点群聊、加入新地点群聊

### 角色与关系管理

- **角色卡** — 创建完整角色档案：姓名、头像、描述、性格、背景、系统提示词
- **角色记忆** — 自动记录角色经历、事件、发现，按重要性排序注入对话
- **角色计划** — 管理角色目标与计划，支持活跃/完成/暂停/放弃状态
- **关系网络** — 力导向图可视化角色关系，支持双向关系、强度、好感度、信任度
- **关系类型** — 10 种关系类型，支持中英文别名映射（如"生死之交"↔挚友）

### 世界书系统

- **世界观条目** — 关键词触发的设定注入，支持角色/地点/物品/规则/事件类型
- **优先级控制** — 条目支持优先级排序与启用/禁用
- **自动注入** — 对话中匹配关键词的条目自动注入 AI 上下文

### 对话系统

- **SSE 流式响应** — 实时流式输出 AI 回复
- **多种消息类型** — 对话、动作、心理、移动、事件、旁白
- **消息分支** — 支持对话分支与重新生成
- **自主性调节** — 可调节 AI 角色的自主行为等级
- **群聊对话** — AI 同时扮演多个角色，使用 `[角色名]` 前缀区分发言者

### 编年史

- **全局概览** — 整合所有世界、角色、记忆、关系、剧情与对话的统一视图

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16 (Turbopack) + React 19 |
| 数据库 | SQLite + Prisma ORM (17 个数据模型) |
| 状态管理 | Zustand 5 |
| UI 组件 | shadcn/ui + Radix UI (30+ 组件) |
| 样式 | Tailwind CSS 4 + 玻璃拟态 |
| 动画 | Framer Motion |
| AI 集成 | OpenAI SDK (兼容 10 种 LLM 提供商) |
| 图表 | Recharts (关系网络可视化) |
| Markdown | react-markdown + react-syntax-highlighter |

### 支持的 AI 模型

OpenAI · Claude · Gemini · DeepSeek · 通义千问 · Mimo · OpenRouter · KoboldAI · NovelAI · 本地模型 (Ollama)

## 快速开始

### 环境要求

- **Node.js** 18+ (推荐 20+)
- **npm** 或 **pnpm** 或 **yarn** 或 **bun**

> **Windows 用户**：项目完全兼容 Windows，所有脚本已做跨平台适配。如遇 `sharp` 安装失败，请安装 [Windows Build Tools](https://github.com/lovell/sharp/blob/main/docs/install.md#windows) 或运行 `npm install --ignore-scripts` 跳过原生模块编译。

### 安装与启动

```bash
# 1. 克隆项目
git clone https://github.com/Aixineiar/ArcWeaver.git
cd ArcWeaver

# 2. 一键安装依赖 + 初始化数据库 + 启动开发服务器
npm run dev:setup

# 或者分步执行：
npm install          # 安装依赖
npm run db:generate  # 生成 Prisma 客户端
npm run db:push      # 创建 SQLite 数据库和表结构
npm run dev          # 启动开发服务器
```

访问 http://localhost:3000

> **提示**：首次运行 `npm install` 后，`pre-setup` 脚本会自动从 `.env.example` 创建 `.env` 文件。如未自动创建，请手动复制：`cp .env.example .env`（Windows: `copy .env.example .env`）

### 配置 AI 模型

1. 启动应用后，进入 **设置** 页面
2. 点击 **添加 LLM 配置**
3. 填入你的 API Key、选择模型提供商和模型名称
4. 设为默认配置后即可开始对话

### 生产构建

```bash
npm run build   # 构建 + 自动复制静态资源
npm run start   # 启动生产服务器
```

## 项目结构

```
src/
├── app/
│   ├── page.tsx              # 单页应用入口
│   ├── layout.tsx            # 根布局
│   ├── globals.css           # 全局样式
│   └── api/                  # 30+ API 路由
│       ├── ai-analyze-location/   # 位置分析
│       ├── ai-round-analysis/     # 轮次分析
│       ├── ai-story-analysis/     # 剧情分析
│       ├── ai-generate-form/      # 一键生成
│       ├── characters/            # 角色管理
│       ├── worlds/                # 世界书管理
│       ├── sessions/              # 对话会话
│       ├── stories/               # 剧情管理
│       ├── relationships/         # 关系管理
│       └── ...
├── components/
│   ├── chat/                 # 对话界面
│   ├── character/            # 角色管理
│   ├── world/                # 世界书编辑
│   ├── relationship/         # 关系图谱
│   ├── story/                # 剧情管理
│   ├── chronicle/            # 编年史
│   ├── settings/             # 设置
│   ├── layout/               # 布局组件
│   └── ui/                   # shadcn/ui 组件
├── lib/
│   ├── ai-utils.ts           # AI 客户端与工具函数
│   ├── prompt-engine.ts      # 提示词引擎
│   ├── constants.ts          # 常量定义
│   ├── db.ts                 # 数据库客户端
│   ├── relationship-utils.ts # 关系工具
│   └── utils.ts              # 通用工具
└── stores/
    └── app-store.ts          # Zustand 全局状态
```

## 常见问题

<details>
<summary>Windows 上 npm install 报错 sharp 相关</summary>

`sharp` 是图像处理原生模块，Windows 上可能需要 Visual Studio Build Tools。解决方案：

1. 安装 [windows-build-tools](https://github.com/lovell/sharp/blob/main/docs/install.md#windows)
2. 或使用 `npm install --ignore-scripts` 跳过编译（不影响核心功能）
</details>

<details>
<summary>数据库创建失败</summary>

确保 `.env` 文件存在且包含 `DATABASE_URL=file:./db/custom.db`。可以运行 `npm run presetup` 自动创建 `.env` 文件。
</details>

<details>
<summary>AI 模型连接失败</summary>

1. 检查 API Key 是否正确
2. 检查 Base URL 是否正确（部分提供商需要自定义 URL）
3. 检查网络连接是否正常
4. 如使用本地模型，确保 Ollama 已启动并运行在 `localhost:11434`
</details>

## 许可证

[MIT](LICENSE)
