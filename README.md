# 算笺

一个使用 Vue 3 制作的自然语言计算器工作台。支持工作表、SQLite 自动保存、变量引用、百分比、中文数量单位与逐行即时结果。

![img.png](img.png)

## 启动

```bash
npm install
npm run dev
```

一条命令会同时启动 Vue 页面与本地 SQLite 服务。浏览器访问终端显示的 Vue 地址，通常为 `http://localhost:5173`。

数据始终写入项目内的同一个文件：

```text
data/suanjian.db
```

首次使用 SQLite 时，页面会自动把原先浏览器 `localStorage` 中的工作表迁移进去。服务暂时不可用时仍会保留浏览器备份，但 SQLite 是正常运行时的数据源。

构建生产版本：

```bash
npm run build
npm start
```

此时本地服务会同时提供构建后的网页和 `/api/v1` 接口，默认地址为 `http://127.0.0.1:8787`。

## 输入示例

```text
时长 = 4 × 60
单个录音 = 5
工牌数 = 1万
录音条数 = 工牌数 × (时长 / 单个录音)
增长后 = 录音条数 × (1 + 12%)
```

也支持 `加、减、乘、除以`、`万/亿/千`、`总和()`、`平均值()`、`平方根()` 等写法。

## 切换到 Java 后端

Vue 页面始终通过统一 REST 适配层读写数据，本地 SQLite 服务与未来 Java 服务使用相同接口。Java 后端完成后，在 `.env.local` 中设置：

```dotenv
VITE_DATA_MODE=remote
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_API_TIMEOUT=8000
```

重启 Vue 即可切换，不需要修改页面、工作表模型或计算器。详细约定见 [docs/API.md](docs/API.md)。
