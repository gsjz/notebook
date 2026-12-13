# Linkualog QQ Bot

`qq-bot/` 是 Linkualog 的可选 QQ 机器人入口。它连接 QQ 机器人网关，把聊天中的加词、上传、任务处理和复习命令转发给 `master-server`。
同一个机器人通过 [KnoTodo](../../knotodo/) 的 API 查询和添加待办。

## 功能

- 单聊和群聊 `@机器人` 触发
- `\add` 添加词条
- `\upload` 收集图片/PDF
- `\process` 处理上传任务
- `\task` 查看任务状态
- `\review` 进入复习
- `\todo` 查看或添加 KnoTodo 待办
- `\search` 查词
- `\status` 查看当前状态

发送 `\help` 可以查看完整命令。

## 配置

QQ Bot 和主服务共用仓库根目录的 `.env`。首次安装时，在根目录运行 `cp .env.example .env`。本地运行也兼容原来的 `linkualog/.env`。

必填：

- `QQ_APP_ID`
- `QQ_APP_SECRET`

本机运行时默认连接 `http://127.0.0.1:8080`；Docker 部署时 Compose 会设置为容器内的 `http://master-server:18081`。如需覆盖：

- `QQ_LINKUALOG_BASE_URL`
- `QQ_LINKUALOG_DATA_DIR`
- `QQ_KNOTODO_BASE_URL` 供机器人调用待办 API，Compose 使用 `http://knotodo:18083/knotodo`。
- `QQ_KNOTODO_PUBLIC_URL` 是机器人回复中的待办页面链接，可设为用户能访问的完整地址，路径以 `/knotodo/` 结尾。
- `QQ_LOCAL_DATA_DIR`
- `QQ_LINKUALOG_ENV_FILE`

QQ bot 复用 `MASTER_SERVER_LLM_PROVIDER` 时，现在也支持直接填写 Base URL，例如 `https://api.openai.com/v1`，运行时会自动补全 `/chat/completions`。

## 本地运行

先启动 `master-server`：

```bash
cd /path/to/linkualog/master-server
uv sync
uv run main.py
```

再启动 QQ bot：

```bash
cd /path/to/linkualog/qq-bot
uv sync
uv run main.py
```

## Docker 运行

在仓库根目录执行以下命令，Compose 会同时启动主服务和 KnoTodo。

```bash
docker compose --profile qq-bot up -d --build
docker compose --profile qq-bot ps
docker compose --profile qq-bot logs -f qq-bot
```

## 数据

以下路径均相对于仓库根目录。

- 词条保存在 `linkualog/data/vocabulary/`，Docker 以只读方式挂载给机器人。
- 待办保存在 `knotodo/data/`，机器人通过服务接口读写。
- 机器人把会话状态写入 `linkualog/qq-bot/local_data/`。
