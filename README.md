# sodium-harness

English | [简体中文](#中文版)

> [!WARNING]
> **Status: early-stage / experimental development (current build version `v0.03-alpha`). For reference only — not for production trial or use.**
>
> - **This is not production-grade software.** It has not been security-audited, stress-tested, or verified for stability. **Do not use it in production, in public-facing services, or for any critical business.**
> - Code, configuration formats, tool interfaces, prompts, and directory layout may change drastically or be scrapped at any time, **with no guarantee of backward compatibility**.
> - Behavior and output (especially model responses, tool calls, and weather data) are not guaranteed to be correct, complete, or timely. **Everything is for reference only.**
> - You bear sole responsibility for any consequences of using this project (including but not limited to data loss, key leakage, financial cost, and third-party terms-of-service issues).

A **terminal-based AI agent testbed (harness)**: a command-line agent built with [LangChain JS](https://js.langchain.com/)'s `createAgent`, with tool calling, multi-session persistence, and streaming output, using DeepSeek as the model provider.

Release report for v0.03-alpha: [docs/release.md](docs/release.md) (English and Chinese; the v0.02-alpha report is archived on the same page). Highlights are also summarized below.

The goal is not to ship a product, but to experiment with how these pieces fit together:

- How LangGraph checkpoints give a CLI agent "multi-threaded conversation memory";
- How middleware (summarization) handles long conversations;
- How reasoning content, answer text, and tool results are streamed in the terminal;
- How tools integrate with third-party APIs that require signed authentication (Ed25519 JWT);
- How configuration evolves from "hardcoded" to a "first-run wizard + local JSON config".

## What's new in v0.03-alpha

- Agent construction, model setup, and session/thread helpers now live in `src/agent.ts`; `src/main.ts` is a thin CLI layer (flags, input loop, command dispatch).
- Multi-line input through `@toiroakr/read-multiline`: **Enter** submits, **Shift+Enter** or **Ctrl+J** inserts a newline.
- New experimental command `/enablespecial true` / `/enablespecial false` toggles an optional extra SYSTEM PROMPT segment at runtime (off by default; see Acknowledgements).
- First-run JWT key generation prints the public key and continues startup instead of forcing an exit.
- Version bumped to `v0.03-alpha`; `src/saver.ts` gains a `usageDB` draft for future token accounting (not wired in yet).

## Features

| Capability | Description |
| --- | --- |
| Terminal REPL | Chat turn by turn with streaming output (multi-line editor: **Enter** submits, **Shift+Enter** / **Ctrl+J** inserts a newline); reasoning content is shown in grey |
| Multi-session management | One `thread_id` per session; create, list, switch, and delete sessions |
| Persistent memory | Conversations are stored in local SQLite (LangGraph SQLite checkpointer) and survive restarts |
| Long-conversation compression | `summarizationMiddleware` summarizes older messages once total tokens exceed 40,000 |
| Tool calling | `fetch_text_from_url` (fetch web page text), `get_weather` (hourly forecast for the next 24 hours by city) |
| Authentication | Signs short-lived JWTs (EdDSA) with a local Ed25519 private key via `jose` as Bearer tokens for the QWeather API |
| Automatic JWT key generation (v0.02-alpha) | If `<config directory>/jwt/ed25519-private.pem` is missing, generates an Ed25519 key pair with Node.js's built-in `node:crypto`, writes both PEM files, prints the public key and QWeather console steps, then continues startup (bind the public key in the QWeather console and update the config afterwards) |
| First-run wizard | If `config.json` is missing, interactively asks for QWeather Developer ID / Subject ID / JWT ID / API Host and writes the config |
| Auto re-signing | JWTs are valid for 15 minutes; at startup and before each user input the program re-signs when fewer than 120 seconds remain |
| Path lookup | Data directory and JWT path are printed at startup and can be shown again with `/path` inside the CLI |
| Experimental prompt extension | `/enablespecial true` / `/enablespecial false` switches an optional extra SYSTEM PROMPT segment on or off at runtime; off by default and not persisted (see Acknowledgements) |

## Tech Stack and Dependencies

### Runtime Requirements

- **Node.js 22.13+ (24 recommended)** — `src/saver.ts` imports the built-in `node:sqlite` module at the top level, so a Node.js version that ships `node:sqlite` is required (the project was developed on Node.js 24). `os-user-dirs` requires 20+; the code uses ESM and top-level `await`; `better-sqlite3` is a native module that must be installed from prebuilt binaries or compiled locally
- **pnpm** (the repo declares `pnpm@12.26.0` in `packageManager` / `devEngines`)
- **OpenSSL (optional)**: only needed if you prefer to generate the Ed25519 key pair manually; since v0.02-alpha the key pair is generated automatically with Node.js's built-in `node:crypto`
- **Network**: access to the DeepSeek API, target web pages, and (for the weather tool) the QWeather API
- **DeepSeek API key**: provided via `DEEPSEEK_API_KEY` in `.env`
- **QWeather account** (only needed for `get_weather`): Developer ID, Subject ID, JWT ID (`kid`), API Host, and the public key paired with this project's private key bound in the QWeather console

### npm Dependencies

All are declared in [`package.json`](package.json); exact versions are locked by [`pnpm-lock.yaml`](pnpm-lock.yaml) (the "Locked" column reflects the current lockfile):

| Package | Declared | Locked | Purpose |
| --- | --- | --- | --- |
| `langchain` | `^1.6.10` | 1.6.10 | `createAgent`, `tool`, `initChatModel`, `summarizationMiddleware` |
| `@langchain/core` | `^1.5.2` | 1.5.2 | Core abstractions for messages and tools |
| `@langchain/deepseek` | `^1.1.27` | 1.1.27 | DeepSeek model integration |
| `@langchain/langgraph` | `^1.7.9` | 1.7.9 | Agent graph and state management |
| `@langchain/langgraph-checkpoint-sqlite` | `^1.1.1` | 1.1.1 | SQLite conversation checkpoints (`SqliteSaver`) |
| `@toiroakr/read-multiline` | `^0.4.4` | 0.4.4 | Multi-line terminal input (Enter submits, Shift+Enter / Ctrl+J inserts a newline) |
| `zod` | `^4.6.7` | 4.6.7 | Schema validation for `config.json` and tool arguments |
| `jose` | `^6.3.1` | 6.3.1 | EdDSA JWT signing and PKCS8 private key import |
| `dotenv` | `^18.0.10` | 18.0.10 | Loads `.env` from the project root |
| `os-user-dirs` | `^3.2.0` | 3.2.0 | Cross-platform config / data directory resolution |
| `@types/node` | `^26.6.12` | 26.6.12 | Node.js type declarations (currently listed under `dependencies`) |
| `tsx` (dev) | `^4.23.15` | 4.23.15 | Run the TypeScript entry point directly |

`pnpm-workspace.yaml` allows the install scripts of `better-sqlite3` and `esbuild` via `allowBuilds`.

## Project Structure

```text
sodium-harness/
├── src/
│   ├── main.ts        # CLI entry: argument flags, multi-line input loop, command dispatch, streamed output
│   ├── agent.ts       # Agent setup: model init, tools, system prompt, middleware, checkpointer, thread helpers
│   ├── tools.ts       # Tools: weather lookup (JWT signing + auto re-sign), URL text fetch
│   ├── sslkey.ts      # initKey(): auto-generates the Ed25519 JWT key pair when the private key is missing
│   ├── jsonconfig.ts  # Config schema, config.json read/write, QWeather config wizard
│   ├── better.ts      # Small helper base class (async file-exists check)
│   └── saver.ts       # AppDataPath: config / data directories; unused usageDB draft
├── docs/
│   ├── sqlite-guide.md   # SQLite cheat sheet (syntax, TS usage, pitfalls)
│   └── release.md        # Release reports (latest: v0.03-alpha; v0.02-alpha archived)
├── LICENSE.txt        # Full MIT license text
├── README.md
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── .gitignore
```

Only the main source files are listed. Since v0.03-alpha, agent assembly lives in `src/agent.ts`, while `src/main.ts` is a thin CLI layer. `src/main.ts` is still the entry point.

Note: **the JWT keys and `config.json` no longer live in the repository**. They are stored in the `sodium-harness` config directory under the OS user configuration folder (see below). The `.env` file (ignored by `.gitignore`) must be created manually and is normally not included in the downloaded zip.

## Quick Start

Run all commands below from the **extracted project root** (the directory containing this README).

### 1. Download and extract the project zip

Download the project zip, extract it, and enter the extracted `sodium-harness/` directory. The entry point is invoked with the relative path `./src/main.ts`, and `.env` is also read relative to the current working directory, so always run from this directory.

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create `.env` in the project root:

```dotenv
DEEPSEEK_API_KEY=your DeepSeek API key
```

> `.env` contains secrets. **Never commit it to version control**, and never paste it into public issues, screenshots, or logs.

### 4. JWT keys (generated automatically)

At startup, `initConfiguration()` in `src/tools.ts` reads the JWT private key:

```text
<config directory>/jwt/ed25519-private.pem
```

The config directory is determined by `os-user-dirs`'s `projectDirs("sodium-harness").config`; on Windows it resolves to:

```text
C:\Users\<username>\AppData\Roaming\sodium-harness\Config
```

On other systems it follows the platform conventions of `os-user-dirs`; the exact paths are printed at startup and can be shown again with `/path` inside the CLI (the same output also contains `Data Path ...`).

**Since v0.02-alpha you do not need OpenSSL.** If `<config directory>/jwt/ed25519-private.pem` does not exist, `initKey()` in `src/sslkey.ts` generates an Ed25519 key pair using Node.js's built-in `node:crypto`, writes the files below and prints the public key and QWeather console instructions. Since v0.03-alpha the program then continues starting up (generating a key no longer forces an exit):

```text
<config directory>/jwt/ed25519-private.pem   # private key (PKCS8 PEM); read by the program
<config directory>/jwt/ed25519-public.pem    # public key (SPKI PEM); bind this in the QWeather console
```

After the keys are generated:

1. In the QWeather console, go to Project Management → your project → Add Credential → JSON Web Token.
2. Paste the entire content of `ed25519-public.pem` into the public key field and save.
3. Record the **Credential ID** (the JWT ID / `kid`) and **Project ID** (the Subject ID / `sub`).
4. Put those values into `config.json`: run `pnpm tsx ./src/main.ts --fixConfig` and enter Developer ID, Subject ID (= Project ID), JWT ID (= Credential ID) and API host.
5. Run `pnpm tsx ./src/main.ts` again if needed; the existing key is reused and the program starts normally.

Notes:

- Auto-generation only runs when `ed25519-private.pem` is missing. An existing key pair is reused untouched and never overwritten, so upgrading from v0.01-alpha needs no key migration. Deleting the private key makes the next run generate a brand-new pair, which must be bound in the QWeather console again.
- If you only want to try chat and the URL fetch tool, placeholder values are enough to start; `get_weather` will then fail authentication and remain unavailable.
- The private key is sensitive. **Never commit or share it.** If it leaks, delete it (a new pair is generated on the next run) and replace the old public key in the QWeather console.
- The generated private key is written with the operating system's default file permissions; tighten them yourself if your environment requires it.

**Manual alternative (OpenSSL).** To create the pair yourself, run these two commands inside the `jwt` directory (create it under the config directory if needed); the program finds the private key and skips auto-generation:

```bash
openssl genpkey -algorithm ED25519 -out ed25519-private.pem
openssl pkey -pubout -in ed25519-private.pem > ed25519-public.pem
```

The file names must be `ed25519-private.pem` and `ed25519-public.pem`; if you run the commands elsewhere, move both `.pem` files into the `jwt` directory printed by `/path`.

### 5. First run and configuration wizard

```bash
pnpm tsx ./src/main.ts
```

The repository defines no `start` script; use the command above (`pnpm` picks up `tsx` from the local devDependency).

To print the build version and exit without entering the REPL, run `pnpm tsx ./src/main.ts --version` (the value of the `VERSION` constant in `src/agent.ts`, currently `v0.03-alpha`).

If `<config directory>/config.json` does not exist, an interactive configuration wizard starts:

```text
qweather
Enter modult's name> qweather
Enter QWeather Developer ID> ...
Enter QWeather Subject ID> ...
Enter QWeather JWT ID> ...
Enter QWeather API host> ...
```

The wizard supports only the `qweather` module and writes Developer ID, Subject ID, JWT ID (`kid`), and API Host (for example `xxxxxxxx.re.qweatherapi.com`) to `<config directory>/config.json`. The JWT `iss` / `sub` / `kid` fields come from these values, the signing key is `ed25519-private.pem` from the previous step, and the `kid` must match the one you used when binding the public key in the QWeather console.

- To change the configuration, run `pnpm tsx ./src/main.ts --fixConfig` (re-runs the wizard and overwrites `config.json`).
- The wizard only validates that values are strings, not that they are valid; use your own real QWeather credentials.
- With invalid/placeholder QWeather credentials (or without a bound public key), `get_weather` returns an authentication error string; chat and the URL fetch tool are unaffected.

After `config.json` exists, the program calls `initKey()` (step 4). On the first run this auto-generates the key pair, prints the public key and console instructions, and startup continues. Upload the printed public key to the QWeather console, then update `subjectId` / `jwtId` with the Project ID / Credential ID through `pnpm tsx ./src/main.ts --fixConfig`.

When everything is in place, the program prints the data path and JWT path, replays the latest session's history, and shows the prompt:

```text
Data Path <data directory>
JWT Path <config directory>/jwt/ed25519-private.pem

(<thread_id>) <
```

## Interactive Commands

| Command | Description |
| --- | --- |
| Plain text | Sent to the agent as a user message; the reply is streamed |
| `/new` | Create a new session (`thread_id` looks like `cli-<timestamp>`) |
| `/list` | List all session IDs, most recently active first |
| `/switch <id>` | Switch to the session with that ID and replay its history |
| `/delete <id>` | Delete the session and its checkpoints |
| `/path` | Print the data directory and the JWT private key path |
| `/help` | Print the command cheat sheet (includes `/help`, `/version` and `/enablespecial`) |
| `/version` | Print the build version (currently `v0.03-alpha`) |
| `/enablespecial true` / `/enablespecial false` | Turn the optional experimental SYSTEM PROMPT extension on or off for this process (off by default, not persisted; see Acknowledgements) |
| `/exit` | Quit the program |

Input uses a multi-line editor: **Enter** submits, **Shift+Enter** or **Ctrl+J** inserts a newline, arrow keys move the cursor, and Up/Down recall input history. Ctrl+C, or Ctrl+D on empty input, exits the program with code 1. `/switch` and startup replay history, showing reasoning content and tool results in grey. `printUsage()` is commented out in its entirety in `src/agent.ts`, and the `usageDB` draft in `src/saver.ts` is not wired in, so **token usage is not recorded or displayed**.

## Data and Configuration Storage

Both paths are determined by `os-user-dirs`'s `projectDirs("sodium-harness")`, printed at startup, and available via `/path`. On Windows they resolve to:

| Content | Location |
| --- | --- |
| Session checkpoints | `<data directory>/checkpoints.db`; on Windows `<user folder>\AppData\Local\sodium-harness\Data\checkpoints.db` |
| App config | `<config directory>/config.json`; on Windows `<user folder>\AppData\Roaming\sodium-harness\Config\config.json` |
| JWT private / public key | `<config directory>/jwt/ed25519-private.pem`, `<config directory>/jwt/ed25519-public.pem` |

- Session data is maintained by the SQLite checkpointer, which creates its tables automatically; `/list`, `/switch`, and `/delete` query the `checkpoints` table directly.
- The `config.json` schema is summarized in the next subsection.
- Deleting `checkpoints.db` clears all local sessions and cannot be undone; deleting `config.json` re-triggers the wizard on next start; deleting the private key makes the next run generate a new key pair (bind the new public key in the QWeather console and update `jwtId` afterwards).

### `config.json` structure overview

`<config directory>/config.json` is the only JSON config file the program reads. Its shape (from `AppConfigSchema` in `src/jsonconfig.ts`):

```json
{
  "qweather": {
    "developerId": "<QWeather Developer ID>",
    "subjectId": "<QWeather Subject ID>",
    "jwtId": "<QWeather JWT ID (kid)>",
    "host": "<QWeather API host, e.g. xxxxxxxx.re.qweatherapi.com>",
    "version": "1.00"
  }
}
```

| Field | Type | Description |
| --- | --- | --- |
| `qweather` | object | Required. Currently the only supported top-level module. |
| `qweather.developerId` | string | QWeather Developer ID, used as the JWT `iss` claim. |
| `qweather.subjectId` | string | QWeather Subject ID, used as the JWT `sub` claim. |
| `qweather.jwtId` | string | JWT ID, used as the JWT protected-header `kid`; must match the key registered in the QWeather console. |
| `qweather.host` | string | QWeather API host without scheme or path, e.g. `xxxxxxxx.re.qweatherapi.com`; requests go to `https://<host>/geo/v2/city/lookup?...` and `https://<host>/weather/v1/hourly/...`. |
| `qweather.version` | string | Always written as `"1.00"` by the wizard; currently unused by the code. |

Notes:

- All six fields (the nested object plus five strings) are required and validated by zod as strings only; values are not checked for validity, and there are no defaults.
- The wizard writes compact JSON without indentation; the block above is formatted for readability only.
- `pnpm tsx ./src/main.ts --fixConfig` regenerates and overwrites the whole file; manual edits take effect on the next run.
- `qweather.version` is a field of the app config and is unrelated to the build version `VERSION` (`v0.03-alpha`) in `src/agent.ts`.
- No other JSON files are read by the program: sessions live in SQLite (`checkpoints.db`), and secrets live in `.env` and the `jwt/` PEM files.

## Known Limitations (Experimental Stage)

The following are **expected rough edges of an early-stage version**, not promises on a roadmap:

- **No authentication or isolation**: this is a local CLI with no user model; anyone who can run it can read/write the same session DB, config, and private key.
- **Model and runtime parameters are hardcoded**: the build version `VERSION = "v0.03-alpha"`, the model name `deepseek:deepseek-flash`, the self-description in the system prompt, `timeout: 120_000`, `maxRetries: 2`, `maxTokens: 393_216`, and the summarization trigger of `40_000` tokens all live in `src/agent.ts`; changing them requires editing code.
- **Summarization middleware has no keep setting**: `summarizationMiddleware` only sets `trigger`, with `keep` commented out, so how many messages survive compaction relies on library defaults and details from long conversations can be lost.
- **The config wizard is rudimentary**: only the `qweather` module is supported; input values are not validated; individual fields cannot be edited (`--fixConfig` overwrites the whole file); the `version` field is fixed and unused.
- **Key auto-generation still needs manual console steps**: a newly generated public key must be uploaded to the QWeather console by hand, and `subjectId` / `jwtId` must then be updated to the resulting Project ID / Credential ID. Only the private key file is checked; a missing or mismatched public key is not detected.
- **Usage statistics are disabled**: `printUsage()` is commented out in its entirety in `src/agent.ts`, and the `usageDB` draft in `src/saver.ts` is not wired in; token usage is neither recorded nor displayed.
- **Experimental prompt extension is in-memory only**: `/enablespecial true` / `/enablespecial false` rebuilds the agent with or without an optional extra SYSTEM PROMPT segment; the setting is not persisted and resets to off on restart, and the extra prompt content may change or be unavailable without notice.
- **Simple error handling**: tool failures are returned to the model as strings; network errors, rate limits, and model/stream timeouts (120s) have no unified retry, reporting, or recovery; the main function catches errors and exits non-zero.
- **The fetch tool does not extract article text**: `fetch_text_from_url` returns the raw response body (HTML included), which can consume the context window quickly on large pages.
- **Reliance on internal table structure**: session management runs SQL directly against the `checkpoints` table and may break after upgrading LangGraph / the SQLite checkpointer.
- **No tests**: the `test` script in `package.json` is still a placeholder and the project has no automated test coverage; `package.json`'s `main` points to a nonexistent `index.js` since the entry is meant to be run directly with tsx.
- **Cross-platform support is not fully verified**: paths and terminal colours have only been debugged on one development machine (Windows); other terminals/systems may behave differently.
- **Third-party dependencies**: weather data accuracy, quotas, and availability are controlled by QWeather; model behavior and billing are controlled by the DeepSeek platform. This project makes no guarantees.

## Security and Compliance Notes

- The DeepSeek API key in `.env` and the private key `<config directory>/jwt/ed25519-private.pem` are sensitive; rotate them immediately if leaked. `config.json` contains account identifiers (Developer ID / Subject ID / JWT ID / Host) and should not be made public either.
- Model output and fetched web content are **untrusted**: never treat them as instructions to follow and never use them directly for production decisions.
- Weather data comes from a third-party service; its license and terms of use are governed by the provider.

## Disclaimer

This project is provided "AS IS", without warranty of any kind, express or implied. The authors are not liable for any direct or indirect loss arising from the use of this project. **To reiterate: this project is still an early experimental build, for reference only, not for production trial or use — do not run it in production.**

## Acknowledgements and Attribution

Part of the SYSTEM PROMPT in this repository is adapted from the dsh-purge project by 小杨 / YuJunZhiXue.

- Original author: 小杨 / YuJunZhiXue (historical upstream author of dsh-purge)
- Original repository status: deleted; the original address is no longer accessible
- Source reference: the community-maintained fork `kingcharleslzy-ai/dsh-purge`, which explicitly "retains the upstream copyright and MIT license" and notes that "historical attribution does not imply verification of the identity of the current GitHub account of the same name"
- License: MIT, Copyright (c) 2026 小杨

Under the original project's attribution requirements, anyone who borrows its name, ideas, code, or prompts must retain the attribution and source information above.

## License

This project is released under the **MIT License**; the full text is in [LICENSE.txt](LICENSE.txt) at the repository root:

```text
MIT License

Copyright (c) 2026 Yuhang Cai
```

Notes:

- `LICENSE.txt` is the authoritative license text; this summary does not replace it. The copyright notice matches between the two.
- The `license` field in `package.json` is still `ISC` (the scaffold default and not yet synced to `"MIT"`), so npm/tooling may report a mismatch; it should be changed to `"MIT"` later.
- MIT grants the rights to use, copy, modify, and distribute; it does **not** change the positioning above ("early experimental development, for reference only, not for production trial"). The software is still provided "AS IS", without warranty of any kind.

---

## 中文版

[English](#sodium-harness) | 简体中文

> [!WARNING]
> **状态：早期开发版本（当前构建版本 `v0.03-alpha`，Early-stage / Experimental）。试验开发中，仅供参考，非生产试用。**
>
> - **不是生产级软件**，未经过安全审计、压力测试与稳定性验证，**请勿用于生产环境、对外服务或任何关键业务**。
> - 代码、配置格式、工具接口、提示词、目录结构随时可能被大幅改动甚至推翻，**不保证向后兼容**。
> - 功能与行为（尤其是模型输出、工具调用和天气数据）不保证正确、完整或及时，**一切输出仅供参考**。
> - 使用本项目产生的任何后果（包括但不限于数据丢失、密钥泄露、费用损失、第三方服务条款纠纷）由使用者自行承担。

一个**终端里跑的 AI Agent 试验台（Harness）**：用 [LangChain JS](https://js.langchain.com/) 的 `createAgent` 搭建一个带工具调用、多会话持久化和流式输出的命令行智能体，模型侧接 DeepSeek。

v0.03-alpha 的发布报告：[docs/release.md](docs/release.md)（英文 / 中文；同页保留了 v0.02-alpha 的历史报告）。更新要点也见下文。

项目的重点不在"做一个产品"，而在于试验这些能力如何组合：

- LangGraph 检查点（checkpoint）如何给一个 CLI Agent 提供"多线程会话记忆"；
- 中间件（摘要压缩）如何处理长对话；
- 推理内容（reasoning）与正文、工具结果在终端里如何流式呈现；
- 工具层如何接入需要签名鉴权的第三方 API（Ed25519 JWT）；
- 配置如何从"硬编码"演进为"首次运行向导 + 本地 JSON 配置"。

## v0.03-alpha 更新要点

- Agent 组装、模型初始化与线程辅助函数集中到 `src/agent.ts`；`src/main.ts` 精简为命令行入口（参数、输入循环、命令分发）。
- 多行输入（`@toiroakr/read-multiline`）：**Enter** 提交，**Shift+Enter** / **Ctrl+J** 换行。
- 新增实验性命令 `/enablespecial true` / `/enablespecial false`，运行时开关一段可选的额外 SYSTEM PROMPT（默认关闭，见「致谢与署名」）。
- 首次运行自动生成 JWT 密钥后会继续启动，不再强制退出。
- 版本号更新为 `v0.03-alpha`；`src/saver.ts` 增加 `usageDB` 用量库草稿（尚未启用）。

## 功能概览

| 能力 | 说明 |
| --- | --- |
| 终端 REPL | 逐条输入对话，流式打印模型输出（多行编辑器：**Enter** 提交，**Shift+Enter** / **Ctrl+J** 换行）；推理内容以灰色显示 |
| 多会话管理 | 每个会话一个 `thread_id`，支持新建、列出、切换、删除 |
| 持久化记忆 | 对话保存到本地 SQLite（LangGraph SQLite checkpointer），重启后可继续 |
| 长对话压缩 | `summarizationMiddleware` 在累计 token 超过 40,000 时自动摘要较早消息 |
| 工具调用 | `fetch_text_from_url`（抓取网页正文）、`get_weather`（按城市查询未来 24 小时逐小时天气） |
| 鉴权 | 用本地 Ed25519 私钥 + `jose` 签发短效 JWT（EdDSA），为和风天气（QWeather）API 生成 Bearer Token |
| 自动生成 JWT 密钥（v0.02-alpha） | 若 `<配置目录>/jwt/ed25519-private.pem` 不存在，则用 Node.js 内置的 `node:crypto` 生成 Ed25519 密钥对，写入两个 PEM 文件、打印公钥与 QWeather 控制台操作步骤，随后继续启动（绑定公钥并更新配置后即可使用天气工具） |
| 首次运行向导 | 无 `config.json` 时交互式询问 QWeather 的 Developer ID / Subject ID / JWT ID / API Host 并写入配置 |
| 自动续签 | JWT 有效期 15 分钟；启动时以及每次用户输入前检查，剩余不足 120 秒即重新签发 |
| 路径查询 | 启动时打印数据目录与 JWT 路径，CLI 内可用 `/path` 再次查看 |
| 实验性提示词扩展 | `/enablespecial true` / `/enablespecial false` 在运行时开关一段可选的额外 SYSTEM PROMPT，默认关闭且不持久化（见「致谢与署名」） |

## 技术栈与依赖

### 运行环境

- **Node.js 22.13+（推荐 24）**（`src/saver.ts` 顶部会 import 内置模块 `node:sqlite`，需要自带该模块的 Node 版本；开发环境为 Node.js 24。`os-user-dirs` 要求 20+；代码使用 ESM 与顶层 `await`；`better-sqlite3` 为原生模块，需要能完成预编译或本地编译安装）
- **pnpm**（仓库声明 `pnpm@12.26.0`，见 `package.json` 的 `packageManager` / `devEngines`）
- **OpenSSL（可选）**：仅在你倾向手动生成 Ed25519 密钥对时需要；v0.02-alpha 起默认由 Node.js 内置的 `node:crypto` 自动生成
- **网络**：访问 DeepSeek API、目标网页，以及（使用天气工具时）QWeather API
- **DeepSeek API Key**：通过 `.env` 中的 `DEEPSEEK_API_KEY` 提供
- **QWeather 账号**（仅使用 `get_weather` 时需要）：Developer ID、Subject ID、JWT ID（`kid`）、API Host，并在 QWeather 控制台绑定与本项目私钥配对的公钥

### npm 依赖

全部声明在 [`package.json`](package.json)，实际版本由 [`pnpm-lock.yaml`](pnpm-lock.yaml) 锁定（下表"锁定"为当前 lockfile 中的版本）：

| 包 | 声明范围 | 锁定 | 用途 |
| --- | --- | --- | --- |
| `langchain` | `^1.6.10` | 1.6.10 | `createAgent`、`tool`、`initChatModel`、`summarizationMiddleware` |
| `@langchain/core` | `^1.5.2` | 1.5.2 | 消息、工具等核心抽象 |
| `@langchain/deepseek` | `^1.1.27` | 1.1.27 | DeepSeek 模型接入 |
| `@langchain/langgraph` | `^1.7.9` | 1.7.9 | Agent 图与状态管理 |
| `@langchain/langgraph-checkpoint-sqlite` | `^1.1.1` | 1.1.1 | SQLite 会话检查点（`SqliteSaver`） |
| `@toiroakr/read-multiline` | `^0.4.4` | 0.4.4 | 多行终端输入（Enter 提交，Shift+Enter / Ctrl+J 换行） |
| `zod` | `^4.6.7` | 4.6.7 | `config.json` 的 schema 校验、工具参数校验 |
| `jose` | `^6.3.1` | 6.3.1 | EdDSA JWT 签发、PKCS8 私钥导入 |
| `dotenv` | `^18.0.10` | 18.0.10 | 加载根目录 `.env` |
| `os-user-dirs` | `^3.2.0` | 3.2.0 | 解析跨平台配置目录 / 数据目录 |
| `@types/node` | `^26.6.12` | 26.6.12 | Node.js 类型声明（目前列在 `dependencies` 中） |
| `tsx`（dev） | `^4.23.15` | 4.23.15 | 直接运行 TypeScript 入口 |

`pnpm-workspace.yaml` 已通过 `allowBuilds` 放行 `better-sqlite3` 与 `esbuild` 的安装脚本。

## 目录结构

```text
sodium-harness/
├── src/
│   ├── main.ts        # 命令行入口：参数、多行输入循环、命令分发、流式输出
│   ├── agent.ts       # Agent 组装：模型初始化、工具、系统提示词、中间件、检查点、会话辅助函数
│   ├── tools.ts       # 工具定义：天气查询（JWT 签名 + 自动续签）、URL 文本抓取
│   ├── sslkey.ts      # initKey()：私钥缺失时自动生成 Ed25519 JWT 密钥对
│   ├── jsonconfig.ts  # 配置 schema、config.json 读写、QWeather 配置向导
│   ├── better.ts      # 小工具基类（异步判断文件是否存在）
│   └── saver.ts       # AppDataPath：配置 / 数据目录；未启用的 usageDB 草稿
├── docs/
│   ├── sqlite-guide.md   # SQLite 速查笔记（语法、TS 用法、坑）
│   └── release.md        # 发布报告（最新 v0.03-alpha；含 v0.02-alpha 存档）
├── LICENSE.txt        # MIT 许可证全文
├── README.md
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── .gitignore
```

目录仅列出主要源文件。v0.03-alpha 起 Agent 组装放在 `src/agent.ts`，`src/main.ts` 只作为精简的命令行入口（启动入口仍是 `src/main.ts`）。

说明：**JWT 密钥与 `config.json` 不再放在仓库里**。它们位于操作系统用户配置目录下的 `sodium-harness` 配置目录（见下节），由 `.gitignore` 忽略的 `.env` 也需自行创建（下载的 zip 中通常不包含）。

## 快速开始

以下命令均在**解压后的项目根目录**（即本 README 所在目录）中执行。

### 1. 下载并解压项目 zip

下载项目 zip 并解压，进入解压出的 `sodium-harness/` 目录。入口使用相对路径 `./src/main.ts`，`.env` 也按当前工作目录读取，所以请始终在该目录下运行。

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

在项目根目录创建 `.env`：

```dotenv
DEEPSEEK_API_KEY=你的 DeepSeek API Key
```

> `.env` 中包含密钥，**绝对不要提交到版本库**，也不要粘贴到公开的 issue / 截图 / 日志里。

### 4. JWT 密钥（自动生成）

程序在启动时（`src/tools.ts` 的 `initConfiguration()`）会读取 JWT 私钥：

```text
<配置目录>/jwt/ed25519-private.pem
```

配置目录由 `os-user-dirs` 的 `projectDirs("sodium-harness").config` 决定；在 Windows 上实测为：

```text
C:\Users\<用户名>\AppData\Roaming\sodium-harness\Config
```

其他系统按 `os-user-dirs` 的平台约定解析；完整路径会在启动后打印，进入 CLI 后也可用 `/path` 再次查看（同一条输出里还有 `Data Path ...`）。

**v0.02-alpha 起不再需要 OpenSSL。** 若 `<配置目录>/jwt/ed25519-private.pem` 不存在，`src/sslkey.ts` 中的 `initKey()` 会用 Node.js 内置的 `node:crypto` 生成一对 Ed25519 密钥，写入下面两个文件、打印公钥与 QWeather 控制台操作步骤，随后继续启动（v0.03-alpha 起，生成密钥不再中止本次启动）：

```text
<配置目录>/jwt/ed25519-private.pem   # 私钥（PKCS8 PEM），程序实际读取的文件
<配置目录>/jwt/ed25519-public.pem    # 公钥（SPKI PEM），需在 QWeather 控制台绑定
```

生成密钥后：

1. 打开 QWeather 控制台 → 项目管理（Project Management）→ 你的项目 → 添加凭据（Add Credential）→ 选择 JSON Web Token。
2. 把 `ed25519-public.pem` 的全部内容粘贴到公钥字段并保存。
3. 记下 **Credential ID**（即 JWT ID / `kid`）和 **Project ID**（即 Subject ID / `sub`）。
4. 把这些值写入 `config.json`：运行 `pnpm tsx ./src/main.ts --fixConfig`，依次输入 Developer ID、Subject ID（= Project ID）、JWT ID（= Credential ID）和 API host。
5. 需要时再次运行 `pnpm tsx ./src/main.ts`，程序会复用已有密钥并正常启动。

要点：

- 只有在 `ed25519-private.pem` 缺失时才会自动生成；已有的密钥对会原样复用、不会被覆盖，因此从 v0.01-alpha 升级不需要迁移密钥。删除私钥后下次运行会生成一对全新密钥，需要重新到 QWeather 控制台绑定新公钥。
- 仅想试用对话和网页抓取工具时，密钥/凭据可以先用占位值让程序启动；但 `get_weather` 会因鉴权失败而不可用。
- 私钥属于敏感信息，**不要提交、不要分享**；一旦泄露，删除私钥（下次运行会生成新密钥对）并到 QWeather 控制台更新绑定的公钥。
- 自动生成的私钥沿用操作系统的默认文件权限，如环境有要求请自行收紧。

手动方式（可选，OpenSSL）：若想自己生成密钥对，可在 `jwt` 目录（若不存在，先在配置目录下新建）内执行下面两条命令；程序检测到私钥后会跳过自动生成：

```bash
openssl genpkey -algorithm ED25519 -out ed25519-private.pem
openssl pkey -pubout -in ed25519-private.pem > ed25519-public.pem
```

文件名必须是 `ed25519-private.pem` 和 `ed25519-public.pem`；若在别处执行，请把两个 `.pem` 文件移动到 `/path` 输出的那个 `jwt` 目录。

### 5. 首次运行与配置向导

```bash
pnpm tsx ./src/main.ts
```

仓库没有配置 `start` 脚本，请用上面的 `pnpm tsx` 命令运行（`pnpm` 会调用本地 devDependency 中的 `tsx`）。

只查看构建版本、不进入 REPL：`pnpm tsx ./src/main.ts --version`（版本号取自 `src/agent.ts` 中的 `VERSION` 常量，当前为 `v0.03-alpha`）。

如果 `<配置目录>/config.json` 不存在，程序会进入交互式配置向导：

```text
qweather
Enter modult's name> qweather
Enter QWeather Developer ID> ...
Enter QWeather Subject ID> ...
Enter QWeather JWT ID> ...
Enter QWeather API host> ...
```

向导只支持 `qweather` 一个模块，把 Developer ID、Subject ID、JWT ID（`kid`）、API Host（例如 `xxxxxxxx.re.qweatherapi.com`）写入 `<配置目录>/config.json`。该 JWT 的 `iss` / `sub` / `kid` 就取自这些字段，签名私钥即上一步的 `ed25519-private.pem`，与 QWeather 控制台里绑定公钥时使用的 `kid` 必须一致。

- 需要修改配置时可用：`pnpm tsx ./src/main.ts --fixConfig`（会重新走一遍向导，覆盖 `config.json`）。
- 向导只做"是否为字符串"的 schema 校验，输入内容不会被验证有效性；QWeather 凭据请填你自己的真实值。
- 若填写的不是自己的 QWeather 凭据（或未在控制台绑定对应公钥），`get_weather` 会返回鉴权错误字符串，对话与抓取工具不受影响。

`config.json` 就绪后，程序会调用 `initKey()`（见第 4 步）。首次运行时它会自动生成密钥对、打印公钥与控制台操作步骤，然后继续启动。把打印出的公钥上传到 QWeather 控制台，再用 `pnpm tsx ./src/main.ts --fixConfig` 把 `subjectId` / `jwtId` 更新为 Project ID / Credential ID 即可。

一切就绪后，程序会打印数据目录与 JWT 路径、回放最近会话的历史记录，并进入提示符：

```text
Data Path <数据目录>
JWT Path <配置目录>/jwt/ed25519-private.pem

(<thread_id>) <
```

## 交互命令

| 命令 | 作用 |
| --- | --- |
| 直接输入文本 | 作为用户消息发给 Agent，流式输出回复 |
| `/new` | 新建会话（`thread_id` 形如 `cli-<时间戳>`） |
| `/list` | 按最近活跃顺序列出所有会话 ID |
| `/switch <id>` | 切换到指定会话并回放其历史消息 |
| `/delete <id>` | 删除指定会话及其检查点 |
| `/path` | 打印数据目录路径与 JWT 私钥路径 |
| `/help` | 打印命令速查（现已包含 `/help`、`/version` 与 `/enablespecial`） |
| `/version` | 打印构建版本（当前为 `v0.03-alpha`） |
| `/enablespecial true` / `/enablespecial false` | 在当前进程中开启或关闭可选的实验性 SYSTEM PROMPT 扩展（默认关闭、不持久化，见「致谢与署名」） |
| `/exit` | 退出程序 |

输入使用多行编辑器：**Enter** 提交，**Shift+Enter** 或 **Ctrl+J** 换行，方向键移动光标，上/下方向键可调出输入历史。Ctrl+C，或在空输入时按 Ctrl+D，会以退出码 1 结束程序。`/switch` 和启动时会回放历史消息，其中推理内容与工具结果以灰色显示。`src/agent.ts` 中的 `printUsage()` 已整体注释掉，`src/saver.ts` 中的 `usageDB` 草稿也尚未接入，**因此 token 用量既不会记录也不会显示**。

## 数据与配置存储

两条路径都由 `os-user-dirs` 的 `projectDirs("sodium-harness")` 决定，启动时打印，也可用 `/path` 查看。Windows 上实测为：

| 内容 | 位置 |
| --- | --- |
| 会话检查点 | `<数据目录>/checkpoints.db`；Windows 实测 `<用户目录>\AppData\Local\sodium-harness\Data\checkpoints.db` |
| 应用配置 | `<配置目录>/config.json`；Windows 实测 `<用户目录>\AppData\Roaming\sodium-harness\Config\config.json` |
| JWT 私钥 / 公钥 | `<配置目录>/jwt/ed25519-private.pem`、`<配置目录>/jwt/ed25519-public.pem` |

- 会话数据由 SQLite checkpointer 自动建表维护；`/list`、`/switch`、`/delete` 通过直接查询 `checkpoints` 表实现。
- `config.json` 的 schema 见下一小节。
- 删除 `checkpoints.db` 等同于清空所有本地会话，注意不可恢复；删除 `config.json` 会在下次启动时重新进入向导；删除私钥后下次运行会生成新密钥对（之后需到 QWeather 控制台绑定新公钥并更新 `jwtId`）。

### `config.json` 结构概览

`<配置目录>/config.json` 是程序读取的唯一 JSON 配置文件，结构如下（来自 `src/jsonconfig.ts` 中的 `AppConfigSchema`）：

```json
{
  "qweather": {
    "developerId": "<QWeather Developer ID>",
    "subjectId": "<QWeather Subject ID>",
    "jwtId": "<QWeather JWT ID (kid)>",
    "host": "<QWeather API host, e.g. xxxxxxxx.re.qweatherapi.com>",
    "version": "1.00"
  }
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `qweather` | object | 必填。当前唯一支持的一级模块。 |
| `qweather.developerId` | string | QWeather Developer ID，作为 JWT 的 `iss`。 |
| `qweather.subjectId` | string | QWeather Subject ID，作为 JWT 的 `sub`。 |
| `qweather.jwtId` | string | QWeather JWT ID，作为 JWT 受保护头的 `kid`，需与 QWeather 控制台里绑定的公钥一致。 |
| `qweather.host` | string | QWeather API Host，不含协议和路径，例如 `xxxxxxxx.re.qweatherapi.com`；请求地址为 `https://<host>/geo/v2/city/lookup?...` 与 `https://<host>/weather/v1/hourly/...`。 |
| `qweather.version` | string | 向导固定写入 `"1.00"`，当前代码未使用。 |

补充说明：

- 嵌套对象 + 5 个字符串字段全部必填，zod 只校验“是否为字符串”，不校验值是否有效，也没有默认值。
- 向导写入的是无缩进的紧凑 JSON，上面的代码块仅为便于阅读而格式化。
- `pnpm tsx ./src/main.ts --fixConfig` 会重新生成并整份覆盖该文件；手动修改后下次启动生效。
- `qweather.version` 是应用配置字段，与 `src/agent.ts` 里的构建版本 `VERSION`（`v0.03-alpha`）无关。
- 程序不读取其他 JSON 文件：会话存在 SQLite（`checkpoints.db`）中，密钥在 `.env` 与 `jwt/` 的 PEM 文件中。

## 已知限制（试验阶段）

以下问题都是**早期版本的预期内粗糙**，不是待办清单的承诺：

- **无鉴权与隔离**：这是一个本地 CLI，没有用户体系，任何能运行它的人都能读写同一份会话库、配置和私钥。
- **模型与运行参数硬编码**：构建版本 `VERSION = "v0.03-alpha"`、模型名 `deepseek:deepseek-flash`、系统提示词里的自称、`timeout: 120_000`、`maxRetries: 2`、`maxTokens: 393_216`、摘要触发阈值 `40_000` tokens 等都写在 `src/agent.ts` 里，改动需改代码。
- **摘要中间件未配置保留条数**：`summarizationMiddleware` 只设了 `trigger`，`keep` 被注释掉，压缩后保留多少消息由库默认决定，长对话中的细节可能丢失。
- **配置向导很简陋**：仅支持 `qweather` 模块；不校验输入值；不支持修改单项（`--fixConfig` 整份覆盖）；`version` 字段固定且未被使用。
- **自动生成的密钥仍需手动在控制台绑定**：新公钥必须手动上传到 QWeather 控制台，并把 `subjectId` / `jwtId` 更新为得到的 Project ID / Credential ID；程序只检查私钥文件是否存在，不会发现公钥缺失或不匹配。
- **用量统计被禁用**：`src/agent.ts` 中的 `printUsage()` 已整体注释掉，`src/saver.ts` 中的 `usageDB` 草稿也尚未接入；token 用量既不会记录也不会显示。
- **实验性提示词扩展仅存在于内存**：`/enablespecial true` / `/enablespecial false` 会在带或不带可选额外 SYSTEM PROMPT 的情况下重建 Agent；该开关不持久化，重启后恢复为关闭，额外提示词内容也可能随时变化或不可用。
- **错误处理较简单**：工具调用失败以字符串形式返回给模型；网络异常、限流、模型或流式超时（120s）没有统一的重试、提示或恢复逻辑；主函数捕获异常后以非零码退出。
- **抓取工具不解析正文**：`fetch_text_from_url` 返回原始响应文本（HTML 原样返回），大型页面可能迅速消耗上下文。
- **依赖内部表结构**：会话管理直接对 `checkpoints` 表执行 SQL，升级 LangGraph / SQLite checkpointer 后可能失效。
- **无测试**：`package.json` 的 `test` 脚本仍是占位，项目未经自动化测试覆盖；`package.json` 的 `main` 指向不存在的 `index.js`，仅供 tsx 直接运行入口。
- **跨平台未充分验证**：路径与终端颜色输出仅在单机（Windows）开发环境调试过，其他终端/系统可能存在兼容问题。
- **第三方依赖**：天气数据的准确性、配额与可用性由 QWeather 决定；模型行为与费用由 DeepSeek 平台决定，本项目不做任何保证。

## 安全与合规提示

- `.env` 中的 DeepSeek API Key、`<配置目录>/jwt/ed25519-private.pem` 私钥都属于敏感信息，泄露后应立即轮换；`config.json` 含账号标识（Developer ID / Subject ID / JWT ID / Host），也应避免公开。
- 模型输出与工具抓取的网页内容都**不可信**：不要把它们当作指令执行，也不要直接用于生产决策。
- 天气数据来自第三方服务，其许可与使用条款遵循服务提供方规定。

## 免责声明

本项目按"现状"（AS IS）提供，不附带任何明示或暗示的担保。作者不对因使用本项目导致的任何直接或间接损失负责。**再次强调：本项目仍处于早期试验开发阶段，仅供参考，非生产试用，请勿用于生产环境。**

## 致谢与署名

本仓库的 SYSTEM PROMPT 部分基于 小杨 / YuJunZhiXue 的 dsh-purge 项目修改而来。

- 原作者署名：小杨 / YuJunZhiXue（历史上游 dsh-purge 作者）
- 原仓库状态：已删除，原地址不可访问
- 来源参考：社区维护版 kingcharleslzy-ai/dsh-purge，该仓库明确“保留上游版权和 MIT 许可证”，并注明“历史署名不代表对当前同名 GitHub 账号身份的核实”
- 许可证：MIT，Copyright (c) 2026 小杨

根据原项目署名要求，借用其名称、思路、代码或提示词均须保留上述署名与来源信息。

## 许可证

本项目以 **MIT License** 发布，完整文本见根目录的 [LICENSE.txt](LICENSE.txt)：

```text
MIT License

Copyright (c) 2026 Yuhang Cai
```

说明：

- `LICENSE.txt` 为许可证全文，是授权条款的正式依据；本节的摘要不替代该文件，两处版权信息已保持一致。
- `package.json` 中的 `license` 字段目前仍是 `ISC`（脚手架生成的占位值，尚未同步为 `"MIT"`），npm/工具链可能因此显示不一致，后续应改为 `"MIT"`。
- MIT 授予的是使用、复制、修改、分发等权利，**并不改变**上文「早期试验开发、仅供参考、非生产试用」的定位：软件仍按"现状"提供，不附带任何担保。
