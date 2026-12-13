# Notebook

Browse the [notes](https://note.shujie.cc/). This repository also contains
two applications you can run with Docker Compose.

- [Linkualog](linkualog/) includes the vocabulary editor, review tools, QQ bot and browser userscript.
- [KnoTodo](knotodo/) is a standalone calendar, timeline and task board application.

## Run the applications

Run Docker Compose from the repository root. On first setup, run
`cp .env.example .env` and configure the services you need in `.env`.

```bash
docker compose up -d --build
docker compose ps
```

Open [Linkualog](http://127.0.0.1:18080/) or [KnoTodo](http://127.0.0.1:18082/knotodo/).
Linkualog starts with an empty vocabulary on a fresh installation.
To start only KnoTodo, run `docker compose up -d --build knotodo`.

## Build the static site

Run these commands from the repository root with Python 3.13 and uv.

```bash
uv sync --frozen
PYTHONPATH=. uv run zensical build --clean -f zensical.toml
uv run python scripts/clean_public_site.py site-public
```

The Pages workflow publishes the notes from `site-public/`.
The [MIT license](linkualog/LICENSE) applies to the Linkualog code.

This repository is generated from the private notebook repository. Changes
made there reach this repository through the public sync workflow.
