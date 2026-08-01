# 算笺 / Suanjian

[中文](#中文说明) · [English](#english)

一款基于 Vue 3 的自然语言计算器工作台。公式按行即时计算，支持变量引用、语法配色、多工作表以及项目内 SQLite 持久化。

A Vue 3 natural-language calculator workspace with live line-by-line evaluation, variables, syntax colors, multiple worksheets, and project-local SQLite persistence.

![算笺项目截图 / Suanjian preview](img.png)

## 中文说明

### 功能特点

- 逐行即时计算，修改公式后结果自动更新
- 定义变量后可在后续公式中直接引用
- 支持百分比、括号、幂运算、中文数量单位和常用函数
- 变量、数字、运算符、函数与结果使用不同颜色
- 支持多个工作表、搜索、自动保存和软删除
- 支持中文、英文界面切换，默认使用中文
- 桌面端三栏布局，并适配手机和平板
- 数据保存到项目内固定的 SQLite 数据库
- 本地服务不可用时，浏览器会保留一份降级备份
- 已预留完整 Java REST 后端切换方案

### 环境要求

- Node.js 16 或更高版本
- npm 8 或更高版本

### 安装与启动

首次使用：

```bash
npm install
npm run dev
```

`npm run dev` 会自动同时启动两个进程：

| 服务 | 默认地址 | 用途 |
| --- | --- | --- |
| Vue 前端 | `http://localhost:5173` | 页面与开发热更新 |
| 本地 API | `http://127.0.0.1:8787/api/v1` | SQLite 数据读写 |

在终端按 `Ctrl + C` 会同时停止两个进程，SQLite 中的数据不会丢失。

其他启动命令：

```bash
# 只启动 Vue，不启动 SQLite API
npm run dev:web

# 只启动 SQLite API
npm run dev:db
```

### SQLite 数据

数据库固定保存在：

```text
data/suanjian.db
```

每次启动都会继续使用同一个文件。首次接入 SQLite 时，前端会自动迁移浏览器中已有的工作表。数据库文件已加入 `.gitignore`，因此上传 GitHub 时不会提交个人工作表数据。

数据访问链路：

```text
Vue → /api/v1 → Node.js 本地服务 → data/suanjian.db
```

### 中英文切换

页面右上角提供 `中文 / English` 选择器。默认语言为中文，选择结果保存在浏览器中，下次打开仍会使用上次的语言。

语言切换会更新菜单、按钮、保存状态、结果提示、日期格式和无障碍标签，不会自动翻译或修改用户已经输入的工作表内容。

### 计算示例

```text
时长 = 4 × 60
单个录音 = 5
工牌数 = 1万
录音条数 = 工牌数 × (时长 / 单个录音)
增长后 = 录音条数 × (1 + 12%)
均值 = 平均值(10, 20, 30)
```

支持的常见写法包括：

- 运算符：`+ - × * ÷ / ^`
- 中文运算：`加、减、乘、乘以、除、除以`
- 数量单位：`百、千、万、亿`
- 时间单位：`秒、分钟、小时、天`
- 百分比：`12%`、`100 的 15%`
- 函数：`总和()`、`平均值()`、`平方根()`、`最大值()`、`最小值()`
- 英文函数：`sum()`、`avg()`、`sqrt()`、`max()`、`min()`

### 生产构建

```bash
npm run build
npm start
```

此时 Node.js 本地服务会同时提供构建后的网页与 REST API，访问 `http://127.0.0.1:8787`。

### 切换 Java 后端

Vue 始终通过统一 REST 适配层读写数据。本地 Node.js SQLite 服务和未来 Spring Boot 服务使用同一套接口契约。

Java 服务完成后，在项目根目录新建 `.env.local`：

```dotenv
VITE_DATA_MODE=remote
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_API_TIMEOUT=8000
```

重启前端即可完成切换，不需要改动页面、工作表数据模型或计算器。完整接口定义参见 [docs/API.md](docs/API.md)。

### 测试

```bash
npm test
npm run build
```

测试覆盖计算器规则、变量链、SQLite 新增、查询、更新、乐观锁版本和软删除。

## English

### Features

- Live line-by-line calculation with instant result updates
- Reusable variables defined by earlier lines
- Percentages, parentheses, powers, Chinese numeric units, and common functions
- Distinct syntax colors for definitions, variables, numbers, operators, functions, and results
- Multiple worksheets, search, autosave, and soft deletion
- Chinese and English interface; Chinese is the default
- Responsive three-panel layout for desktop, tablet, and mobile
- A persistent SQLite database stored inside the project
- Browser fallback storage when the local service is unavailable
- A stable REST contract ready for a future Java backend

### Requirements

- Node.js 16 or newer
- npm 8 or newer

### Install and run

```bash
npm install
npm run dev
```

`npm run dev` starts both processes automatically:

| Service | Default URL | Purpose |
| --- | --- | --- |
| Vue frontend | `http://localhost:5173` | UI and hot module replacement |
| Local API | `http://127.0.0.1:8787/api/v1` | SQLite persistence |

Press `Ctrl + C` to stop both processes. Stored SQLite data is preserved.

Optional commands:

```bash
# Vue only, without the SQLite API
npm run dev:web

# SQLite API only
npm run dev:db
```

### SQLite storage

The database always uses the same project-local file:

```text
data/suanjian.db
```

Existing browser worksheets are migrated when SQLite is first connected. The database file is ignored by Git, so personal worksheet data will not be pushed to GitHub.

Data flow:

```text
Vue → /api/v1 → local Node.js service → data/suanjian.db
```

### Language switching

Use the `中文 / English` selector in the top-right corner. Chinese is the default. The selected language is remembered in the browser.

Switching languages updates menus, buttons, save states, result messages, date formatting, and accessibility labels. It does not translate or modify worksheet content.

### Formula examples

```text
duration = 4 * 60
clipLength = 5
badgeCount = 10000
recordings = badgeCount * (duration / clipLength)
growth = recordings * (1 + 12%)
average = avg(10, 20, 30)
```

Supported syntax includes arithmetic operators, percentages, variables, parentheses, powers, and functions such as `sum()`, `avg()`, `sqrt()`, `max()`, and `min()`.

### Production build

```bash
npm run build
npm start
```

The local Node.js service then serves both the built application and REST API at `http://127.0.0.1:8787`.

### Switching to the Java backend

The Vue application always communicates through the same REST adapter. The bundled Node.js SQLite service and the future Spring Boot service share one API contract.

Create `.env.local` in the project root after the Java service is available:

```dotenv
VITE_DATA_MODE=remote
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_API_TIMEOUT=8000
```

Restart the frontend. No UI, worksheet model, or calculator changes are required. See [docs/API.md](docs/API.md) for the complete contract.

### Tests

```bash
npm test
npm run build
```

Tests cover calculator rules, variable chains, SQLite create/read/update behavior, optimistic versions, and soft deletion.

## Design reference / 设计参考

The original reference image is preserved in the repository:

原始示例图已保存在项目中：

![Original reference / 原始示例图](docs/assets/reference-ui.png)
