# KnoTodo

KnoTodo 是独立的日历、待办和看板应用。前端使用 React 19 和 Vite，后端使用 FastAPI、Pydantic 和 filelock。

## 功能

- 月历总览与日视图
- Todo、时间块、截止事项
- 模板与搜索
- 轻量看板（board / lane / card）
- 本地 JSON 持久化与备份

## Docker 部署

单独使用 KnoTodo 时，在仓库根目录使用 [compose.yaml](../compose.yaml) 启动服务。

```bash
docker compose up -d --build knotodo
docker compose ps knotodo
```

浏览器访问 <http://127.0.0.1:18082/knotodo/>，健康检查地址为 <http://127.0.0.1:18082/knotodo/api/health>。使用反向代理时保留 `/knotodo/` 路径前缀。容器中的 FastAPI 直接托管 `frontend/dist`。

执行 `docker compose up -d --build` 时，KnoTodo 和 Linkualog 一起启动，共享 Docker 网络。

## 数据

容器将日历、待办和看板写入 `knotodo/data/state.json`，备份保存在同目录的 `state.backup.json`。迁移时先停止旧服务，再复制整个数据目录。运行数据不纳入版本控制。

## 本地开发

在 `knotodo/` 目录使用 Python 3.13 和 Node.js 20。

```bash
uv sync
npm --prefix frontend ci
uv run main.py
```

默认启动 FastAPI 和 Vite，可使用以下地址调试。

- 前端开发服务：`http://127.0.0.1:4173`
- 后端 API：`http://127.0.0.1:8081`
- 健康检查：`http://127.0.0.1:8081/api/health`

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `KNOTODO_BACKEND_PORT` | `8081` | FastAPI 实际监听端口；Docker 部署设置为 `18083` |
| `KNOTODO_BASE_PATH` | 空 | 容器部署设置为 `/knotodo` |
| `KNOTODO_UID` / `KNOTODO_GID` | `1000` | 容器写入 `knotodo/data/` 时使用的用户和组 |
| `KNOTODO_LOG_LEVEL` | `INFO` | 日志级别 |
| `KNOTODO_SERVE_BUILT_FRONTEND` | `0` | 是否由 FastAPI 托管 `frontend/dist` |
| `KNOTODO_DISABLE_FRONTEND` | `0` | 是否禁用本地 Vite 开发服务 |
| `KNOTODO_DB_FILE` | 自动推导 | JSON 数据文件路径 |
| `KNOTODO_LOCK_FILE` | 自动推导 | 文件锁路径 |
| `KNOTODO_DB_BACKUP_FILE` | 自动推导 | 备份文件路径 |
| `KNOTODO_LOCK_TIMEOUT` | `10` | 文件锁超时时间（秒） |

## 项目结构

```text
knotodo/
├── api/                    # FastAPI 路由、请求模型、错误映射
├── core/                   # 日历 / todo / 看板核心逻辑与存储
├── frontend/               # React + Vite 前端
├── utils/                  # 运行辅助逻辑
├── main.py                 # 应用入口
└── data/                   # 运行数据和备份
```
