# 算笺 Java 后端接口约定

本文档供项目内 SQLite 服务和后续 Spring Boot 项目共同实现。当前 Vue 前端默认通过同一套 REST 接口访问项目内的 `data/suanjian.db`，浏览器 `localStorage` 只作为断线备份。未来切换 Java 服务时无需修改页面业务代码。

## 1. 通用约定

- Vue 开发代理：`/api/v1`
- 本地 SQLite 服务：`http://127.0.0.1:8787/api/v1`
- 后续 Java 服务建议：`http://localhost:8080/api/v1`
- Content-Type：`application/json; charset=UTF-8`
- 时间格式：ISO 8601，例如 `2026-08-01T10:30:00+08:00`
- ID：字符串；Java 端建议使用 UUID
- 字段命名：JSON 使用 camelCase
- 当前版本不要求登录。正式部署时建议增加 Bearer Token。

成功响应：

```json
{
  "code": "OK",
  "message": "success",
  "data": {}
}
```

失败响应：

```json
{
  "code": "WORKSHEET_NOT_FOUND",
  "message": "工作表不存在",
  "data": null,
  "traceId": "01J4..."
}
```

## 2. 数据结构

### Worksheet

```json
{
  "id": "e536fd7a-6094-4c43-b3ba-f2f758401a19",
  "title": "录音工作量计划",
  "lines": [
    "时长 = 4 × 60",
    "单个录音 = 5",
    "录音条数 = 10000 × (时长 / 单个录音)"
  ],
  "version": 3,
  "createdAt": "2026-08-01T10:00:00+08:00",
  "updatedAt": "2026-08-01T10:30:00+08:00"
}
```

`version` 用于乐观锁，防止多端编辑时静默覆盖。

## 3. 工作表接口

### 3.1 查询工作表列表

`GET /worksheets?keyword=&page=1&pageSize=50`

响应 `data`：

```json
[
  {
    "id": "e536fd7a-6094-4c43-b3ba-f2f758401a19",
    "title": "录音工作量计划",
    "lines": ["时长 = 4 × 60"],
    "version": 3,
    "createdAt": "2026-08-01T10:00:00+08:00",
    "updatedAt": "2026-08-01T10:30:00+08:00"
  }
]
```

### 3.2 查询单个工作表

`GET /worksheets/{id}`

响应 `data` 为完整 `Worksheet`。

### 3.3 新建工作表

`POST /worksheets`

```json
{
  "title": "未命名工作表",
  "lines": [""]
}
```

成功状态码 `201`，响应 `data` 为创建后的 `Worksheet`。

### 3.4 更新工作表

`PUT /worksheets/{id}`

```json
{
  "title": "旅行预算",
  "lines": ["机票 = 2680 × 2", "总预算 = 机票 + 2480"],
  "version": 3
}
```

成功响应返回新版本工作表。版本冲突使用 HTTP `409`，错误码 `WORKSHEET_VERSION_CONFLICT`。

### 3.5 删除工作表

`DELETE /worksheets/{id}`

成功返回 HTTP `204`，无响应体。建议 Java 端实现软删除。

## 4. 服务端计算接口（可选）

浏览器已经内置计算引擎。此接口用于未来统一规则、审计复杂公式或实现更强的自然语言解析。

`POST /calculations/evaluate`

请求：

```json
{
  "lines": [
    "时长 = 4 × 60",
    "单个录音 = 5",
    "录音条数 = 10000 × (时长 / 单个录音)"
  ],
  "locale": "zh-CN"
}
```

响应：

```json
{
  "code": "OK",
  "message": "success",
  "data": {
    "results": [
      { "line": 1, "variable": "时长", "value": 240, "formatted": "240", "error": null },
      { "line": 2, "variable": "单个录音", "value": 5, "formatted": "5", "error": null },
      { "line": 3, "variable": "录音条数", "value": 480000, "formatted": "480,000", "error": null }
    ],
    "variables": { "时长": 240, "单个录音": 5, "录音条数": 480000 }
  }
}
```

单行解析失败不应让整个请求返回 `500`，而应在对应结果的 `error` 中返回可展示的信息。

## 5. CORS 与开发环境

Spring Boot 开发环境允许来源：

```text
http://localhost:5173
http://127.0.0.1:5173
```

允许方法：`GET, POST, PUT, DELETE, OPTIONS`。生产环境应将允许来源收紧为真实前端域名。

## 6. 本地 SQLite 实现

- 数据库文件：`data/suanjian.db`
- 数据表：`worksheets`
- 启动方式：`npm run dev`
- 健康检查：`GET /api/v1/health`
- 删除策略：软删除，设置 `deleted_at`
- 并发控制：`version` 乐观锁
- SQLite WAL 临时文件会在运行期间出现在 `data/` 下，关闭服务后由 SQLite 自行整理

数据库文件已加入 `.gitignore`，不会误提交用户数据，但会一直保留在项目目录中，重新启动时继续使用。

## 7. 前端切换到 Java

在项目根目录新建 `.env.local`：

```dotenv
VITE_DATA_MODE=remote
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_API_TIMEOUT=8000
```

重启前端开发服务后生效。请求封装位于 `src/services/workspaceApi.js`，如果 Java 端修改响应格式，只需集中调整这个文件。
