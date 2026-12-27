# sodium-harness v0.03-alpha — Release Report / 发布报告

English | [中文版](#中文版)

## English

> [!WARNING]
> **sodium-harness is still in early experimental development; for reference only — not for production trial or use.** This report covers a minor version update and does not imply that the project is ready for production.

| Item | Value |
| --- | --- |
| Version | **v0.03-alpha** (previous: v0.02-alpha) |
| Release date | 2026-12-27 |
| Update type | Refactor, interaction improvements, experimental prompt extension |
| Scope | CLI entry, agent module split, multi-line input, experimental `/enablespecial`, startup flow, usage DB draft, docs |
| New dependencies | `@toiroakr/read-multiline` `^0.4.4` (locked 0.4.4) |
| Runtime note | A Node.js version with the built-in `node:sqlite` module is now required (Node.js 22.13+; developed on 24) |
| Related files | `src/agent.ts` (new), `src/main.ts`, `src/saver.ts`, `src/sslkey.ts`, `package.json`, `pnpm-lock.yaml`, `README.md`, `docs/release.md` |

### Summary of changes

- **Module split**: agent construction (model, tools, SYSTEM PROMPT, summarization middleware, SQLite checkpointer) and session/thread helpers moved from `src/main.ts` into the new `src/agent.ts`; `src/main.ts` is now a thin CLI layer (flags, input loop, command dispatch, streamed output).
- **Multi-line input**: chat input now uses `@toiroakr/read-multiline` (`^0.4.4`). **Enter** submits, **Shift+Enter** or **Ctrl+J** inserts a newline; arrow keys move the cursor and Up/Down recall input history. The prompt is `(<thread_id>) <`.
- **Experimental `/enablespecial`**: `/enablespecial true` / `/enablespecial false` rebuilds the agent with or without an optional extra SYSTEM PROMPT segment. It is off by default, in-memory only (resets on restart), and listed by `/help`. The optional prompt segment is adapted from the dsh-purge project by 小杨 / YuJunZhiXue — see Acknowledgements.
- **Startup flow**: first-run auto-generation of the JWT key pair no longer forces an early exit; after printing the public key and QWeather console steps, the same run continues. `setup()` still returns 1 when keys were just generated, but `main.ts` does not propagate that return value in this version.
- **Usage DB draft**: `src/saver.ts` adds `baseUsage` (zod) and a `usageDB` class backed by Node.js's built-in `node:sqlite` (`<data directory>/usage.db`). It is not instantiated or wired in yet, so no usage data is recorded or displayed. Because `node:sqlite` is imported at module load, Node.js 22.13+ (24 recommended) is now required.
- Version bumped to `v0.03-alpha` (`--version` and `/version` print it); README (English + 中文) and this report were updated.

### What changed

#### 1. `src/agent.ts` (new) and `src/main.ts` (rewritten)

- `src/agent.ts` now owns agent construction: `initChatModel("deepseek:deepseek-flash", …)`, tools (`getWeather`, `fetchTextFromUrl`), the SYSTEM PROMPT, `summarizationMiddleware` (`trigger: { tokens: 40_000 }`), and the `SqliteSaver` checkpointer (`<data directory>/checkpoints.db`). It exports `Config`, `VERSION`, `appData`, `exp`, `threadId`, `agent`, `checkIDExists`, `getHistory`, `printHistory`, `setup`, `checkJWT`, `newtd`, `getList`, `switchtoId`, `deletetd`, and `enablespecial`.
- `src/main.ts` now only handles CLI concerns: `--fixConfig` / `--version`, calling `Agent.setup(rl)`, printing the data/JWT paths and history, reading chat input, dispatching commands, and streaming model output.
- Model parameters are unchanged: `deepseek:deepseek-flash`, timeout 120 000 ms, `maxRetries: 2`, `maxTokens: 393_216`, thinking enabled with `reasoning_effort: "low"`.
- Session behavior is unchanged: the same SQLite checkpointer and `thread_id` scheme are used, so existing `checkpoints.db` histories keep working.

#### 2. Multi-line input via `@toiroakr/read-multiline`

- New dependency `@toiroakr/read-multiline` `^0.4.4` (0.4.4 in the lockfile).
- The chat loop calls `readMultiline("(<thread_id>) < ")`; the old single-line prompt `(<thread_id>)->>>` for chat is gone (the config wizard still uses Node's `readline`).
- Key behavior (as documented by the library): **Enter** submits, **Shift+Enter** or **Ctrl+J** inserts a newline, arrow keys move across lines, and history navigation is available. **Ctrl+C**, or **Ctrl+D** on empty input, returns an error from `readMultiline`; `src/main.ts` then returns exit code 1.
- The `readline` interface used by the config wizard is created with `terminal: false`; the wizard prompts are unchanged.

#### 3. Experimental `/enablespecial` prompt extension

- `/enablespecial true` / `/enablespecial false` calls `enablespecial(option)` in `src/agent.ts`, which rebuilds the agent via `constructAgent(option)`.
- When enabled, an optional extra SYSTEM PROMPT segment is appended to the base prompt; when disabled, only the base prompt is used. The switch is not persisted: every start uses the off state.
- `/help` now lists `/enablespecial` and `/version`.
- **Attribution**: the optional SYSTEM PROMPT segment is adapted from the dsh-purge project by 小杨 / YuJunZhiXue. Per the original attribution requirements, borrowing its name, ideas, code, or prompts requires retaining the attribution and source information in the Acknowledgements section below.

#### 4. Startup flow: key generation no longer exits

- `setup()` (now in `src/agent.ts`) still: initializes the checkpointer → runs the configuration wizard if `config.json` is missing → calls `initKey()` → calls `initConfiguration()` → loads the latest thread.
- When `initKey()` returns `ReturnCode.Changed`, `setup()` returns `1` early. However, `src/main.ts` calls `await Agent.setup(rl)` without using the return value, so the process continues startup in the same run (contrast with the v0.02-alpha report, where this situation ended with exit code 1).
- The generated key is written to `<config directory>/jwt/ed25519-private.pem` and `ed25519-public.pem`; the public key and QWeather binding steps are printed. After uploading the public key to the QWeather console and obtaining the Credential ID (`kid`) and Project ID (`sub`), run `pnpm tsx ./src/main.ts --fixConfig` to update `subjectId` / `jwtId`.
- `src/sslkey.ts` behavior is unchanged (only unused imports were removed): an existing private key is never overwritten, and the OpenSSL manual route still works. JWT validity (15 minutes) and the `< 120 s` auto-renewal check before each input are unchanged.

#### 5. Usage DB draft and Node.js requirement

- `src/saver.ts` adds a `baseUsage` zod schema (`input`, `output`, `total`, `cache`), a `usages` type, and a `usageDB` class that opens `<data directory>/usage.db` with `DatabaseSync` from `node:sqlite` and creates a `usage` table. Its `update()` method is empty; the class is described in the source as an unused part reserved for future capacity and is not instantiated anywhere.
- `printUsage()` is commented out in its entirety in `src/agent.ts`; token usage is neither recorded nor displayed in this release.
- `node:sqlite` is a top-level import in `src/saver.ts`, so every run requires a Node.js version that provides it. README runtime requirements were updated to **Node.js 22.13+ (24 recommended)**.

#### 6. Other changes

- Version constant moved with the agent code and bumped to `VERSION = "v0.03-alpha"` in `src/agent.ts`.
- `README.md` was updated in both languages: v0.03-alpha highlights, new dependency/runtime requirements, project structure, commands, prompt examples, and the Acknowledgements section.
- `docs/release.md` now carries this v0.03-alpha report; the v0.02-alpha report is archived at the bottom of the same file.

#### 7. Unchanged parts

- `config.json` schema, the QWeather configuration wizard, `src/tools.ts`, `src/jsonconfig.ts`, and `src/better.ts` are unchanged.
- JWT signing (EdDSA), claims (`iss` / `sub` / `kid`), expiry (15 minutes) and auto re-signing are unchanged.
- Existing commands (`/new`, `/list`, `/switch`, `/delete`, `/path`, `/help`, `/version`, `/exit`) and flags (`--fixConfig`, `--version`) keep their behavior, apart from `/help` listing the new command.
- No new dependency besides `@toiroakr/read-multiline`; `pnpm-lock.yaml` was updated for 0.4.4. No changes to the model, tools, checkpointer, or system-prompt base text.

### Upgrade notes (v0.02-alpha → v0.03-alpha)

- Run `pnpm install` to get the new `@toiroakr/read-multiline` dependency (the lockfile is updated).
- Use a Node.js version with the built-in `node:sqlite` module (Node.js 22.13+, 24 recommended); Node.js 20 can no longer load `src/saver.ts`.
- **No data, config, or key migration is needed**: `checkpoints.db`, `config.json`, and `<config directory>/jwt/` are reused as-is.
- Chat input is now a multi-line editor: **Enter** submits, **Shift+Enter** / **Ctrl+J** adds a newline. Scripts that piped single-line input or relied on the old `->>>` prompt may need adjustment.
- If you relied on a first-run exit code of 1 to detect key generation, note that it no longer exits early; the run continues after generating the key. Check the printed public key message instead.
- `/enablespecial` is off by default; existing behavior is unchanged unless you turn it on.

### Behavior changes and compatibility

| Scenario | v0.02-alpha | v0.03-alpha |
| --- | --- | --- |
| Agent construction code | In `src/main.ts` | In new `src/agent.ts`; `src/main.ts` is a thin CLI layer |
| Chat input | Single-line `readline.question`, prompt `(<thread_id>)->>>` | Multi-line `@toiroakr/read-multiline`, prompt `(<thread_id>) <`; Enter submits, Shift+Enter / Ctrl+J newline |
| First-run JWT key generation | Program exited with code 1 after generating | Prints the public key/instructions and continues startup (the `setup()` return value is ignored by `main.ts`) |
| Experimental prompt extension | Not available | `/enablespecial true` / `/enablespecial false` (off by default, in-memory only) |
| `printUsage()` | Commented out | Still fully commented out; `usageDB` draft added but unused |
| Node.js requirement | Node.js 20+ | Node.js 22.13+ (24 recommended) — top-level `node:sqlite` import in `src/saver.ts` |
| `/help` output | Listed `/help` and `/version` | Also lists `/enablespecial` |

### Security and attribution notes

- If `/enablespecial true` is enabled, the extra SYSTEM PROMPT segment is appended to the system prompt sent to the DeepSeek model; check the model provider's data-handling terms before enabling it. The content of this optional segment is experimental and may change or be unavailable without notice.
- The attribution requirements for dsh-purge apply to the optional SYSTEM PROMPT segment and any borrowed name, idea, code, or prompt: keep the attribution and source information below whenever reusing them.
- The DeepSeek API key in `.env`, the private key `<config directory>/jwt/ed25519-private.pem`, and account identifiers in `config.json` are sensitive, as before.
- Model output and fetched web content remain untrusted. The project is still **early-stage experimental, for reference only, not for production trial or use**.

### Known limitations (this release)

- `/enablespecial` is experimental and in-memory only; it resets to off on restart, and the optional prompt content may change or be unavailable.
- `usageDB` in `src/saver.ts` is a draft only: not instantiated, `update()` is empty, and its `CREATE TABLE` statement currently has a trailing comma; nothing records or displays token usage. `printUsage()` is fully commented out.
- First-run key handling still requires manual steps: upload `ed25519-public.pem` to the QWeather console, then update `subjectId` / `jwtId` with `--fixConfig`. Only the existence of the private key file is checked.
- Multi-line key bindings depend on the terminal (per the library, **Ctrl+J** is the universal newline fallback; **Shift+Enter** needs a terminal that distinguishes it).
- No automated tests or CI exist in this repository; the `test` script is still a placeholder. See [README](../README.md) for the other long-standing experimental limitations.

### Verification scope

- This report is based on a static review of `src/agent.ts`, `src/main.ts`, `src/saver.ts`, `src/sslkey.ts`, `src/jsonconfig.ts`, `src/tools.ts`, `src/better.ts`, `package.json`, `pnpm-lock.yaml`, and `README.md`.
- No end-to-end runtime verification was performed in the documentation environment (starting `tsx` was blocked by the sandbox in an earlier attempt), and no automated tests exist. Key-binding behavior is taken from the `@toiroakr/read-multiline` v0.4.4 documentation.
- Running the first-start flow locally once is recommended to confirm behavior.

### Changed files

| File | Type | Description |
| --- | --- | --- |
| `src/agent.ts` | New | Agent construction, model/tools/prompt/middleware/checkpointer, session helpers, `enablespecial()` |
| `src/main.ts` | Modified | Thin CLI layer: flags, `Agent.setup()`, multi-line input loop, command dispatch, streamed output |
| `src/saver.ts` | Modified | `baseUsage` schema and unused `usageDB` draft using `node:sqlite`; data/config directory helper unchanged |
| `src/sslkey.ts` | Modified | Unused imports removed; Ed25519 key generation behavior unchanged |
| `package.json` | Modified | Added `@toiroakr/read-multiline` `^0.4.4` |
| `pnpm-lock.yaml` | Modified | Lockfile updated (`@toiroakr/read-multiline@0.4.4`) |
| `README.md` | Modified | v0.03-alpha highlights, structure, commands, dependencies, acknowledgements (English + 中文) |
| `docs/release.md` | Modified | This v0.03-alpha report; v0.02-alpha report archived below |

### Acknowledgements and Attribution

Part of the SYSTEM PROMPT in this repository is adapted from the dsh-purge project by 小杨 / YuJunZhiXue.

- Original author: 小杨 / YuJunZhiXue (historical upstream author of dsh-purge)
- Original repository status: deleted; the original address is no longer accessible
- Source reference: the community-maintained fork `kingcharleslzy-ai/dsh-purge`, which explicitly "retains the upstream copyright and MIT license" and notes that "historical attribution does not imply verification of the identity of the current GitHub account of the same name"
- License: MIT, Copyright (c) 2026 小杨

Under the original project's attribution requirements, anyone who borrows its name, ideas, code, or prompts must retain the attribution and source information above.

---

## 中文版

> [!WARNING]
> **sodium-harness 仍处于早期试验开发阶段，仅供参考，非生产试用。** 本报告描述的是一次小版本更新，不代表项目已可用于生产环境。

| 项目 | 内容 |
| --- | --- |
| 版本 | **v0.03-alpha**（上一版本：v0.02-alpha） |
| 发布日期 | 2026-12-27 |
| 更新类型 | 重构、交互改进、实验性提示词扩展 |
| 影响范围 | 命令行入口、Agent 模块拆分、多行输入、实验性 `/enablespecial`、启动流程、用量库草稿、文档 |
| 新增依赖 | `@toiroakr/read-multiline` `^0.4.4`（锁定 0.4.4） |
| 运行环境提示 | 需要自带内置 `node:sqlite` 模块的 Node.js（Node.js 22.13+；开发环境为 24） |
| 相关文件 | `src/agent.ts`（新增）、`src/main.ts`、`src/saver.ts`、`src/sslkey.ts`、`package.json`、`pnpm-lock.yaml`、`README.md`、`docs/release.md` |

### 更新摘要

- **模块拆分**：Agent 组装（模型、工具、SYSTEM PROMPT、摘要中间件、SQLite 检查点）与会话辅助函数从 `src/main.ts` 移到新增的 `src/agent.ts`；`src/main.ts` 精简为命令行入口（参数、输入循环、命令分发、流式输出）。
- **多行输入**：聊天输入改用 `@toiroakr/read-multiline`（`^0.4.4`）。**Enter** 提交，**Shift+Enter** 或 **Ctrl+J** 换行；方向键移动光标，上/下方向键调出输入历史。提示符为 `(<thread_id>) <`。
- **实验性 `/enablespecial`**：`/enablespecial true` / `/enablespecial false` 在带或不带可选额外 SYSTEM PROMPT 的情况下重建 Agent。默认关闭、仅存在于内存（重启后恢复关闭），并已列入 `/help`。该可选提示词段落基于 小杨 / YuJunZhiXue 的 dsh-purge 项目修改而来，见「致谢与署名」。
- **启动流程**：首次运行自动生成 JWT 密钥对后不再强制退出；打印公钥与 QWeather 控制台操作步骤后，本次运行继续。`setup()` 在刚生成密钥时仍返回 1，但 `main.ts` 目前没有传播这个返回值。
- **用量库草稿**：`src/saver.ts` 新增 `baseUsage`（zod）与基于 Node.js 内置 `node:sqlite` 的 `usageDB` 类（`<数据目录>/usage.db`）。它尚未被实例化或接入，因此不会记录或显示任何用量。由于 `node:sqlite` 在模块加载时即被 import，现在需要 Node.js 22.13+（推荐 24）。
- 版本号更新为 `v0.03-alpha`（`--version` 与 `/version` 输出它）；README（英文 + 中文）与本发布报告已同步更新。

### 变更内容

#### 1. 新增 `src/agent.ts`，重写 `src/main.ts`

- `src/agent.ts` 现在负责 Agent 组装：`initChatModel("deepseek:deepseek-flash", …)`、工具（`getWeather`、`fetchTextFromUrl`）、SYSTEM PROMPT、`summarizationMiddleware`（`trigger: { tokens: 40_000 }`）以及 `SqliteSaver` 检查点（`<数据目录>/checkpoints.db`）。它导出 `Config`、`VERSION`、`appData`、`exp`、`threadId`、`agent`、`checkIDExists`、`getHistory`、`printHistory`、`setup`、`checkJWT`、`newtd`、`getList`、`switchtoId`、`deletetd`、`enablespecial`。
- `src/main.ts` 只处理命令行相关逻辑：`--fixConfig` / `--version`、调用 `Agent.setup(rl)`、打印数据/JWT 路径与历史、读取聊天输入、分发命令、流式输出模型回复。
- 模型参数不变：`deepseek:deepseek-flash`、超时 120 000 ms、`maxRetries: 2`、`maxTokens: 393_216`、开启 thinking 且 `reasoning_effort: "low"`。
- 会话行为不变：仍使用同一个 SQLite checkpointer 与 `thread_id` 方案，已有的 `checkpoints.db` 历史可继续使用。

#### 2. 多行输入（`@toiroakr/read-multiline`）

- 新增依赖 `@toiroakr/read-multiline` `^0.4.4`（lockfile 中为 0.4.4）。
- 聊天循环调用 `readMultiline("(<thread_id>) < ")`；原先的单行聊天提示符 `(<thread_id>)->>>` 已移除（配置向导仍使用 Node 的 `readline`）。
- 按键行为（依据该库文档）：**Enter** 提交，**Shift+Enter** 或 **Ctrl+J** 换行，方向键跨行移动，支持输入历史导航。**Ctrl+C**，或在空输入时按 **Ctrl+D**，会让 `readMultiline` 返回错误，`src/main.ts` 随后以退出码 1 结束。
- 配置向导使用的 `readline` 以 `terminal: false` 创建；向导提示内容不变。

#### 3. 实验性 `/enablespecial` 提示词扩展

- `/enablespecial true` / `/enablespecial false` 调用 `src/agent.ts` 中的 `enablespecial(option)`，通过 `constructAgent(option)` 重建 Agent。
- 开启时会在基础提示词后追加一段可选的额外 SYSTEM PROMPT；关闭时只使用基础提示词。该开关不持久化：每次启动都是关闭状态。
- `/help` 现在列出 `/enablespecial` 与 `/version`。
- **署名**：该可选 SYSTEM PROMPT 段落基于 小杨 / YuJunZhiXue 的 dsh-purge 项目修改而来。根据原项目署名要求，借用其名称、思路、代码或提示词均须保留下方「致谢与署名」中的署名与来源信息。

#### 4. 启动流程：生成密钥后不再退出

- `setup()`（现已移入 `src/agent.ts`）流程仍为：初始化检查点 → 若缺少 `config.json` 则运行配置向导 → 调用 `initKey()` → 调用 `initConfiguration()` → 载入最近会话。
- 当 `initKey()` 返回 `ReturnCode.Changed` 时，`setup()` 提前返回 `1`。但 `src/main.ts` 调用 `await Agent.setup(rl)` 时没有使用返回值，因此进程会在同一次运行中继续启动（与 v0.02-alpha 报告中该情况以退出码 1 结束不同）。
- 生成的密钥仍写入 `<配置目录>/jwt/ed25519-private.pem` 与 `ed25519-public.pem`，并在终端打印公钥与 QWeather 绑定步骤。把公钥上传到 QWeather 控制台、拿到 Credential ID（`kid`）与 Project ID（`sub`）后，运行 `pnpm tsx ./src/main.ts --fixConfig` 更新 `subjectId` / `jwtId`。
- `src/sslkey.ts` 行为不变（仅移除未使用的 import）：已有的私钥不会被覆盖，OpenSSL 手动方式仍可用。JWT 有效期（15 分钟）与每次输入前“剩余不足 120 秒自动续签”的检查也不变。

#### 5. 用量库草稿与 Node.js 要求

- `src/saver.ts` 新增 `baseUsage` zod schema（`input`、`output`、`total`、`cache`）、`usages` 类型，以及 `usageDB` 类：用 `node:sqlite` 的 `DatabaseSync` 打开 `<数据目录>/usage.db` 并创建 `usage` 表。其 `update()` 方法为空；源码注释说明这是为将来预留、当前未使用的部分，且该类没有被实例化。
- `src/agent.ts` 中的 `printUsage()` 已整体注释掉；本版本不会记录或显示 token 用量。
- `node:sqlite` 是 `src/saver.ts` 的顶层 import，因此每次运行都要求自带该模块的 Node.js。README 的运行环境已更新为 **Node.js 22.13+（推荐 24）**。

#### 6. 其他改动

- 版本常量随 Agent 代码迁移，并在 `src/agent.ts` 中更新为 `VERSION = "v0.03-alpha"`。
- `README.md` 中英文两版同步更新：v0.03-alpha 更新要点、新依赖/运行环境、目录结构、命令、提示符示例以及「致谢与署名」。
- `docs/release.md` 现在收录本 v0.03-alpha 报告；v0.02-alpha 报告存档于同一文件底部。

#### 7. 未变更的部分

- `config.json` 的 schema、QWeather 配置向导、`src/tools.ts`、`src/jsonconfig.ts`、`src/better.ts` 均未改动。
- JWT 签名方式（EdDSA）、Claims（`iss` / `sub` / `kid`）、有效期（15 分钟）与自动续签策略不变。
- 既有命令（`/new`、`/list`、`/switch`、`/delete`、`/path`、`/help`、`/version`、`/exit`）与参数（`--fixConfig`、`--version`）行为不变，只是 `/help` 列出了新命令。
- 除 `@toiroakr/read-multiline` 外没有新增依赖；`pnpm-lock.yaml` 已更新到 0.4.4。模型、工具、检查点与系统提示词基础文本未变。

### 升级说明（v0.02-alpha → v0.03-alpha）

- 运行 `pnpm install` 获取新增的 `@toiroakr/read-multiline` 依赖（lockfile 已更新）。
- 使用自带内置 `node:sqlite` 模块的 Node.js 版本（Node.js 22.13+，推荐 24）；Node.js 20 已无法加载 `src/saver.ts`。
- **无需迁移数据、配置或密钥**：`checkpoints.db`、`config.json`、`<配置目录>/jwt/` 均可继续原样使用。
- 聊天输入现在是多行编辑器：**Enter** 提交，**Shift+Enter** / **Ctrl+J** 换行。以管道输入单行文本、或依赖旧 `->>>` 提示符的脚本可能需要调整。
- 如果你曾依赖首次运行以退出码 1 来判断“刚生成了密钥”，请注意现在不会再提前退出，生成密钥后会继续运行；请改为检查终端中的公钥提示。
- `/enablespecial` 默认关闭，不开启时行为与之前一致。

### 行为变化与兼容性

| 场景 | v0.02-alpha | v0.03-alpha |
| --- | --- | --- |
| Agent 组装代码位置 | 在 `src/main.ts` 中 | 在新增的 `src/agent.ts` 中；`src/main.ts` 为精简的命令行入口 |
| 聊天输入 | 单行 `readline.question`，提示符 `(<thread_id>)->>>` | 多行 `@toiroakr/read-multiline`，提示符 `(<thread_id>) <`；Enter 提交，Shift+Enter / Ctrl+J 换行 |
| 首次运行生成 JWT 密钥 | 生成后以退出码 1 结束 | 打印公钥与操作指引并继续启动（`main.ts` 未使用 `setup()` 的返回值） |
| 实验性提示词扩展 | 无 | `/enablespecial true` / `/enablespecial false`（默认关闭、仅内存） |
| `printUsage()` | 已注释掉 | 仍整体注释；新增了未接入的 `usageDB` 草稿 |
| Node.js 要求 | Node.js 20+ | Node.js 22.13+（推荐 24）——`src/saver.ts` 顶层 import `node:sqlite` |
| `/help` 输出 | 列出 `/help` 与 `/version` | 另外列出 `/enablespecial` |

### 安全与署名提示

- 开启 `/enablespecial true` 后，额外的 SYSTEM PROMPT 段落会被追加到发送给 DeepSeek 模型的系统提示词中；启用前请确认模型服务方的数据处理条款。该可选段落属于实验内容，可能随时变化或不可用。
- dsh-purge 的署名要求适用于该可选 SYSTEM PROMPT 段落，以及任何借用的名称、思路、代码或提示词：复用时请保留下方致谢与来源信息。
- `.env` 中的 DeepSeek API Key、`<配置目录>/jwt/ed25519-private.pem` 私钥以及 `config.json` 中的账号标识仍与以前一样属于敏感信息。
- 模型输出与抓取的网页内容仍不可信。本项目仍处于**早期试验开发阶段，仅供参考，非生产试用**。

### 已知限制（本版本）

- `/enablespecial` 是实验性的，只存在于内存中；重启后恢复关闭，可选提示词内容也可能变化或不可用。
- `src/saver.ts` 中的 `usageDB` 只是草稿：未被实例化，`update()` 为空，其 `CREATE TABLE` 语句末尾目前还多一个逗号；不会记录或显示任何 token 用量。`printUsage()` 整体仍被注释掉。
- 首次运行的密钥处理仍需手动步骤：上传 `ed25519-public.pem` 到 QWeather 控制台，再用 `--fixConfig` 更新 `subjectId` / `jwtId`。程序只检查私钥文件是否存在。
- 多行输入的按键依赖终端（据该库文档，**Ctrl+J** 是通用的换行回退键；**Shift+Enter** 需要能区分它的终端）。
- 仓库仍没有自动化测试或 CI，`test` 脚本仍是占位。其他长期存在的试验性限制见 [README](../README.md)。

### 验证范围

- 本报告基于对 `src/agent.ts`、`src/main.ts`、`src/saver.ts`、`src/sslkey.ts`、`src/jsonconfig.ts`、`src/tools.ts`、`src/better.ts`、`package.json`、`pnpm-lock.yaml`、`README.md` 的静态核对。
- 文档整理环境中未完成端到端运行验证（此前尝试启动 `tsx` 被沙箱阻止），项目也没有自动化测试。按键行为依据 `@toiroakr/read-multiline` v0.4.4 的文档。
- 建议在本地实际运行一次首次启动流程以确认行为。

### 文件变更清单

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `src/agent.ts` | 新增 | Agent 组装：模型/工具/提示词/中间件/检查点、会话辅助函数、`enablespecial()` |
| `src/main.ts` | 修改 | 精简的命令行入口：参数、`Agent.setup()`、多行输入循环、命令分发、流式输出 |
| `src/saver.ts` | 修改 | 新增 `baseUsage` schema 与基于 `node:sqlite` 的未启用 `usageDB` 草稿；数据/配置目录辅助不变 |
| `src/sslkey.ts` | 修改 | 移除未使用的 import；Ed25519 密钥生成行为不变 |
| `package.json` | 修改 | 新增 `@toiroakr/read-multiline` `^0.4.4` |
| `pnpm-lock.yaml` | 修改 | lockfile 更新（`@toiroakr/read-multiline@0.4.4`） |
| `README.md` | 修改 | v0.03-alpha 更新要点、结构、命令、依赖、致谢与署名（英文 + 中文） |
| `docs/release.md` | 修改 | 本 v0.03-alpha 报告；下方存档 v0.02-alpha 报告 |

### 致谢与署名

本仓库的 SYSTEM PROMPT 部分基于 小杨 / YuJunZhiXue 的 dsh-purge 项目修改而来。

- 原作者署名：小杨 / YuJunZhiXue（历史上游 dsh-purge 作者）
- 原仓库状态：已删除，原地址不可访问
- 来源参考：社区维护版 kingcharleslzy-ai/dsh-purge，该仓库明确“保留上游版权和 MIT 许可证”，并注明“历史署名不代表对当前同名 GitHub 账号身份的核实”
- 许可证：MIT，Copyright (c) 2026 小杨

根据原项目署名要求，借用其名称、思路、代码或提示词均须保留上述署名与来源信息。

---

## Archive: v0.02-alpha release report (2026-12-18)

The previous bilingual report is preserved below for reference. / 以下保留上一版本的双语发布报告作为存档。

### v0.02-alpha English

> [!WARNING]
> **sodium-harness is still in early experimental development; for reference only — not for production trial or use.** This report covers a minor version update and does not imply that the project is ready for production.

| Item | Value |
| --- | --- |
| Version | **v0.02-alpha** (previous: v0.01-alpha) |
| Release date | 2026-12-18 |
| Update type | Feature update: **automatic generation of the Ed25519 key pair used for JWT** |
| Scope | Startup flow on first run / when the JWT private key is missing; config and key locations are unchanged |
| New dependencies | None (uses Node.js's built-in `node:crypto`) |
| Related files | `src/sslkey.ts` (new), `src/better.ts` (new), `src/jsonconfig.ts`, `src/main.ts`, `.gitignore`, `README.md`, `docs/release.md` |

#### v0.02-alpha — Summary of changes

- **Keys are generated automatically**: since v0.02-alpha, on first run (or when `<config directory>/jwt/ed25519-private.pem` does not exist), the program generates an Ed25519 key pair with Node.js's built-in `node:crypto` and writes:
  - `<config directory>/jwt/ed25519-private.pem` (private key, PKCS8 PEM)
  - `<config directory>/jwt/ed25519-public.pem` (public key, SPKI PEM)
- After generating, it prints the **public key** and QWeather console binding steps to the terminal, then exits with **exit code 1** — this is expected on first key generation, not a crash.
- After uploading the public key to the QWeather console and obtaining the **Credential ID (`kid`)** and **Project ID (`sub`)**, the user updates `jwtId` / `subjectId` in `config.json` with `pnpm tsx ./src/main.ts --fixConfig` and runs the program again to enter the normal chat flow.
- **Existing keys are not overwritten**: an existing `ed25519-private.pem` is reused untouched, so v0.01-alpha users need no migration; generating keys manually with OpenSSL still works (optional).
- The version is updated to `v0.02-alpha`; both `--version` and the in-CLI `/version` print the new version.

#### v0.02-alpha — Background and problem

In v0.01-alpha, the user had to prepare the JWT private key in advance: install OpenSSL, run two commands by hand, put the generated PEM files under `jwt/` in the system config directory, and make sure the file names were correct. If the private key was missing, the program simply threw an `ENOENT` error during `initConfiguration()` and exited (`Can not init tools configuration...`), which is unfriendly to new users and easy to trip over with a wrong path or file name.

The goal of v0.02-alpha is to remove that manual prerequisite: when the private key is missing, the program generates an Ed25519 key pair itself and prints clear follow-up instructions.

#### v0.02-alpha — What changed

##### v0.02-alpha — 1. New automatic key-generation module `src/sslkey.ts`

- Adds `initKey(modult: keyOfModults): Promise<ReturnCode>`:
  - first checks whether `<config directory>/jwt/ed25519-private.pem` exists;
  - if not, calls `node:crypto`'s `generateKeyPair('ed25519')` (wrapped as async via `util.promisify`);
  - exports the private key as PKCS8 PEM and the public key as SPKI PEM, writing them to `jwt/ed25519-private.pem` and `jwt/ed25519-public.pem` (UTF-8);
  - prints to the terminal: the missing-private-key notice, a note that the private key content is hidden, the full public key PEM, the full paths of both generated files, and the QWeather console binding steps;
  - returns `ReturnCode.Changed` (value 1);
  - if the private key already exists, returns `ReturnCode.None` (value 2) without writing anything;
  - returns `ReturnCode.errNothing` (value 0) for an unknown module.
- Adds the `keyOfModults` enum, currently containing only `QWeather = 0`, reserving a place for keys of other modules in the future.

##### v0.02-alpha — 2. Startup flow integration in `src/main.ts`

- `VERSION` is updated from `v0.01-alpha` to `v0.02-alpha`.
- After the config check (a missing `config.json` triggers the wizard) and before JWT initialization (`initConfiguration()`), it calls:

  ```ts
  if (await key.initKey(key.keyOfModults.QWeather) === key.ReturnCode.Changed) {
    return 1;
  }
  ```

  i.e. when keys were just generated, this run ends with exit code 1 so the user can first bind the public key in the QWeather console; the next run reuses the generated keys and continues the normal startup flow.
- Everything else (model initialization, summarization middleware, session checkpointer, JWT renewal, command handling) is unchanged.

##### v0.02-alpha — 3. Small refactors and supporting changes

- **New `src/better.ts`**: `class better` provides an async `exists(path)` file-existence check (wrapping `fs.access`).
- **`src/jsonconfig.ts`**: `jsonConfig` now extends `better`; the old `exists()` is renamed `is_exists()` and calls `super.exists()`; the `AppConfigSchema` and the wizard's fields and behavior are unchanged (`main.ts` is updated to call `Config.is_exists()` accordingly).
- **`.gitignore`**: now ignores the `release/` directory (local release/packaging artifacts, not version-controlled).
- **`README.md`**: updated in both languages — version, feature table, runtime requirements (OpenSSL is now optional), directory structure, step 4 key instructions changed to "automatic generation + manual option still available", first-run flow, known limitations; and now links to this release report.
- **New `docs/release.md`**: this file.

##### v0.02-alpha — 4. Unchanged parts

- The `config.json` schema (`qweather.developerId` / `subjectId` / `jwtId` / `host` / `version`) is unchanged.
- JWT signing (EdDSA), claims (`iss` / `sub` / `kid`), the 15-minute validity and the "auto re-sign when fewer than 120 seconds remain" policy are unchanged; `src/tools.ts` is untouched.
- The CLI flags (`--fixConfig`, `--version`) and CLI commands (`/new`, `/list`, `/switch`, `/delete`, `/path`, `/help`, `/version`, `/exit`) behave as before.
- The model name, reasoning parameters, summarization trigger, etc. are still hardcoded in `src/main.ts`; the dependency list and lockfile are unchanged (no new npm packages).

#### v0.02-alpha — First-run flow (new users)

1. After extracting the project, run `pnpm install` and create `.env` in the project root (`DEEPSEEK_API_KEY`).
2. Run `pnpm tsx ./src/main.ts`. If there is no `config.json`, the configuration wizard starts first: enter `qweather` as the module name, then enter Developer ID, Subject ID, JWT ID and API Host as prompted (if `kid`/`sub` are not known yet, placeholders are fine; update them with `--fixConfig` later).
3. The program finds the JWT private key missing, auto-generates an Ed25519 key pair under `jwt/` in the config directory, prints the public key and binding steps, and exits with code 1.
4. Open the QWeather console: Project Management → your project → Add Credential → choose **JSON Web Token** → paste the entire content of `ed25519-public.pem` into the public key field and save → record the **Credential ID** and **Project ID**.
5. Run `pnpm tsx ./src/main.ts --fixConfig` and update the config to: Subject ID = Project ID, JWT ID = Credential ID (also confirm Developer ID and API Host are correct).
6. Run `pnpm tsx ./src/main.ts` again; the private key now exists, so it is not regenerated and the program enters chat directly.

Mapping between config fields and the JWT:

| `config.json` field | JWT location | Value |
| --- | --- | --- |
| `qweather.developerId` | `iss` | QWeather Developer ID |
| `qweather.subjectId` | `sub` | QWeather **Project ID** |
| `qweather.jwtId` | protected header `kid` | QWeather **Credential ID** |
| `qweather.host` | — | QWeather API Host (e.g. `xxxxxxxx.re.qweatherapi.com`) |
| `qweather.version` | — | Fixed to `"1.00"` by the wizard; currently unused |

#### v0.02-alpha — Upgrade notes (v0.01-alpha → v0.02-alpha)

- **No data or configuration migration needed**: the format of `checkpoints.db` and `config.json` is unchanged; existing `<config directory>/jwt/ed25519-private.pem` / `ed25519-public.pem` are reused directly and are never overwritten.
- No new npm dependencies; keep running with `pnpm install` / `pnpm tsx ./src/main.ts` as before. `--version` and `/version` show `v0.02-alpha`.
- If you had **not** prepared keys before (or lost them after switching machines), this startup generates a new pair and exits with code 1; follow steps 4–6 in the previous section to bind the new public key in the QWeather console and update `jwtId`, then continue.
- If you **already** had keys and a valid `config.json`, the first launch after upgrading does not generate new keys; behavior is essentially the same as v0.01-alpha.
- **Note for scripts**: exit code 1 on first key generation is by design — do not treat that exit as a startup failure; check the terminal for `Created new private key and public key` and the public key content.

#### v0.02-alpha — Behavior changes and compatibility

| Scenario | v0.01-alpha | v0.02-alpha |
| --- | --- | --- |
| Private key missing | Throws (`ENOENT`) while `initConfiguration()` reads the key; the process exits with an error code | `initKey()` generates the key pair, prints the public key and instructions, and the process exits with code 1; the next run can proceed |
| Private key exists | Reads it and signs JWTs | Same as v0.01-alpha (no overwrite, no regeneration) |
| OpenSSL | Required (manual key generation) | Optional (only needed if you want to generate keys yourself) |
| `exists()` method | `jsonConfig.exists()` | `jsonConfig.is_exists()` (inherits the new `better.exists()`) |

#### v0.02-alpha — Security notes

- The auto-generated private key is saved as a regular file with **the operating system's default file permissions**; the code does not explicitly set stricter permissions such as `0600`. Users with security requirements should tighten access to this file themselves.
- The private key is sensitive: **never commit it, share it, or paste it into logs or screenshots**. When generating, the terminal prints the full public key (not the private key content); the public key may be shared for binding, but should only be bound to your own QWeather project.
- Deleting the private key makes the next run generate a brand-new pair, and the credential tied to the old public key becomes invalid; consider deleting or updating the old credential in the QWeather console at the same time.
- The DeepSeek API Key in `.env` and the account identifiers in `config.json` remain protected as before; the project as a whole is still **not recommended for production use**.

#### v0.02-alpha — Known limitations (this release)

- Auto-generation only checks whether the **private key file exists**; a missing, corrupted or mismatched public key is not detected or repaired, and only surfaces as an authentication error when calling `get_weather`.
- Automatic key generation currently covers only the QWeather module (`keyOfModults.QWeather`).
- There is no command for key rotation, backup, or `--rotate`; regeneration can only be triggered by deleting the private key file.
- The QWeather console steps printed to the terminal are hardcoded text and may drift from the provider's actual UI after interface changes; the official QWeather console is authoritative.
- After the first key generation, the two steps "upload the public key → update `jwtId`/`subjectId`" still have to be done manually; the flow is not fully automatic.
- There are still no automated tests; `printUsage()` is still commented out; see [README](../README.md) for other existing experimental limitations.

#### v0.02-alpha — Verification scope

- This report is based on a static review of the workspace sources: `src/sslkey.ts`, `src/better.ts`, `src/jsonconfig.ts`, `src/main.ts`, `src/saver.ts`, `src/tools.ts`, `.gitignore`, `README.md`.
- The documentation environment could not start `tsx` (the esbuild child process was blocked by the sandbox), so **end-to-end runtime verification was not completed**, and the public key was not actually bound in the QWeather console; the behavior described above comes from the source logic, not from measurement.
- The project currently has no automated tests or CI; running the first-start flow locally once is recommended to confirm.

#### v0.02-alpha — Changed files

| File | Type | Description |
| --- | --- | --- |
| `src/sslkey.ts` | New | `initKey()` auto-generating the Ed25519 key pair; `ReturnCode`, `keyOfModults` |
| `src/better.ts` | New | `better` helper base class with an async file-existence check |
| `src/jsonconfig.ts` | Modified | Extends `better`; `exists()` → `is_exists()`; schema and wizard logic unchanged |
| `src/main.ts` | Modified | Version bumped to `v0.02-alpha`; calls `initKey()` and returns exit code 1 when keys were newly generated |
| `.gitignore` | Modified | Now ignores `release/` |
| `README.md` | Modified | Both language versions updated for v0.02-alpha automatic key generation |
| `docs/release.md` | New | This release report |

---

### v0.02-alpha 中文版

> [!WARNING]
> **sodium-harness 仍处于早期试验开发阶段，仅供参考，非生产试用。** 本报告描述的是一次小版本更新，不代表项目已可用于生产环境。

| 项目 | 内容 |
| --- | --- |
| 版本 | **v0.02-alpha**（上一版本：v0.01-alpha） |
| 发布日期 | 2026-12-18 |
| 更新类型 | 功能更新：**自动生成 JWT 所需的 Ed25519 密钥对** |
| 影响范围 | 首次运行 / JWT 私钥缺失时的启动流程；配置与密钥存放位置不变 |
| 新增依赖 | 无（使用 Node.js 内置 `node:crypto`） |
| 相关文件 | `src/sslkey.ts`（新增）、`src/better.ts`（新增）、`src/jsonconfig.ts`、`src/main.ts`、`.gitignore`、`README.md`、`docs/release.md` |

#### v0.02-alpha — 更新摘要

- **自动生成密钥**：v0.02-alpha 起，首次运行（或 `<配置目录>/jwt/ed25519-private.pem` 不存在）时，程序会用 Node.js 内置的 `node:crypto` 自动生成 Ed25519 密钥对，写入：
  - `<配置目录>/jwt/ed25519-private.pem`（私钥，PKCS8 PEM）
  - `<配置目录>/jwt/ed25519-public.pem`（公钥，SPKI PEM）
- 生成后会在终端打印**公钥内容**与 QWeather 控制台的绑定步骤，随后程序以**退出码 1** 结束——这是首次生成密钥时的预期行为，不是崩溃。
- 用户把公钥上传到 QWeather 控制台、拿到 **Credential ID（`kid`）** 与 **Project ID（`sub`）** 后，用 `pnpm tsx ./src/main.ts --fixConfig` 更新 `config.json` 中的 `jwtId` / `subjectId`，再次运行即可正常进入对话。
- **不覆盖已有密钥**：已经存在的 `ed25519-private.pem` 会被原样复用，v0.01-alpha 用户升级无需迁移；手动用 OpenSSL 生成密钥的方式仍然可用（可选）。
- 版本号更新为 `v0.02-alpha`，`--version` 与 CLI 内的 `/version` 均输出新版本号。

#### v0.02-alpha — 背景与问题

v0.01-alpha 中，JWT 私钥必须由用户提前自行准备：需要安装 OpenSSL、手动执行两条命令、把生成的 PEM 文件放到系统配置目录的 `jwt/` 下，并确保文件名正确。如果私钥缺失，程序只会在 `initConfiguration()` 阶段抛出 `ENOENT` 错误并退出（`Can not init tools configuration...`），对新用户不够友好，也容易因为路径/文件名写错而卡在启动阶段。

v0.02-alpha 的目标是消除这一步手工前置操作：让程序在发现私钥缺失时自己生成一对 Ed25519 密钥，并给出清晰的后续操作指引。

#### v0.02-alpha — 变更内容

##### v0.02-alpha — 1. 新增自动生成密钥模块 `src/sslkey.ts`

- 新增 `initKey(modult: keyOfModults): Promise<ReturnCode>`：
  - 先检查 `<配置目录>/jwt/ed25519-private.pem` 是否存在；
  - 不存在时调用 `node:crypto` 的 `generateKeyPair('ed25519')`（经 `util.promisify` 包装为异步）；
  - 私钥导出为 PKCS8 PEM、公钥导出为 SPKI PEM，分别写入 `jwt/ed25519-private.pem` 与 `jwt/ed25519-public.pem`（UTF-8）；
  - 在终端打印：私钥缺失提示、隐藏私钥内容的提示、公钥 PEM 全文、两个生成文件的完整路径，以及 QWeather 控制台的绑定步骤；
  - 返回 `ReturnCode.Changed`（值为 1）；
  - 私钥已存在时直接返回 `ReturnCode.None`（值为 2），不做任何写入；
  - 未知模块返回 `ReturnCode.errNothing`（值为 0）。
- 新增枚举 `keyOfModults`，目前仅包含 `QWeather = 0`，为后续扩展其他模块的密钥预留位置。

##### v0.02-alpha — 2. 启动流程接入 `src/main.ts`

- `VERSION` 由 `v0.01-alpha` 更新为 `v0.02-alpha`。
- 在配置检查（`config.json` 不存在则进入向导）之后、JWT 初始化（`initConfiguration()`）之前，调用：

  ```ts
  if (await key.initKey(key.keyOfModults.QWeather) === key.ReturnCode.Changed) {
    return 1;
  }
  ```

  即刚生成密钥时直接以退出码 1 结束本次运行，让用户先去 QWeather 控制台绑定公钥；下次运行会复用已生成的密钥并继续正常启动流程。
- 其余流程（模型初始化、摘要中间件、会话检查点、JWT 续签、命令处理）未改动。

##### v0.02-alpha — 3. 小型重构与配套改动

- **新增 `src/better.ts`**：`class better` 提供异步的 `exists(path)` 文件存在性检查（封装 `fs.access`）。
- **`src/jsonconfig.ts`**：`jsonConfig` 改为继承 `better`；原来的 `exists()` 改名为 `is_exists()` 并调用 `super.exists()`；`AppConfigSchema` 与配置向导的字段、行为保持不变（`main.ts` 中已同步改为 `Config.is_exists()`）。
- **`.gitignore`**：新增忽略 `release/` 目录（本地发布/打包产物目录，不纳入版本管理）。
- **`README.md`**：中英文两版同步更新——版本号、功能表、运行环境（OpenSSL 变为可选）、目录结构、第 4 步密钥说明改为"自动生成 + 手动方式仍可用"、首次运行流程、已知限制；并链接到本发布报告。
- **新增 `docs/release.md`**：即本文件。

##### v0.02-alpha — 4. 未变更的部分

- `config.json` 的 schema（`qweather.developerId` / `subjectId` / `jwtId` / `host` / `version`）不变。
- JWT 的签名方式（EdDSA）、Claims（`iss` / `sub` / `kid`）、15 分钟有效期与"剩余不足 120 秒自动续签"的策略不变；`src/tools.ts` 未修改。
- 命令行参数（`--fixConfig`、`--version`）与 CLI 命令（`/new`、`/list`、`/switch`、`/delete`、`/path`、`/help`、`/version`、`/exit`）的行为不变。
- 模型名、推理参数、摘要触发阈值等仍硬编码在 `src/main.ts`；依赖清单与 lockfile 不变（没有新增 npm 包）。

#### v0.02-alpha — 首次运行流程（新用户）

1. 解压项目后执行 `pnpm install`，并在项目根目录创建 `.env`（`DEEPSEEK_API_KEY`）。
2. 运行 `pnpm tsx ./src/main.ts`。若没有 `config.json`，先进入配置向导：模块名输入 `qweather`，再按提示输入 Developer ID、Subject ID、JWT ID、API Host（此时若还不知道 `kid`/`sub`，可先填占位值，之后用 `--fixConfig` 更新）。
3. 程序发现 JWT 私钥缺失，自动生成 Ed25519 密钥对，写入配置目录下的 `jwt/`，打印公钥与绑定步骤，然后以退出码 1 结束。
4. 打开 QWeather 控制台：项目管理（Project Management）→ 目标项目 → 添加凭据（Add Credential）→ 选择 **JSON Web Token** → 把 `ed25519-public.pem` 的全部内容粘贴到公钥字段并保存 → 记下 **Credential ID** 与 **Project ID**。
5. 运行 `pnpm tsx ./src/main.ts --fixConfig`，把配置更新为：Subject ID = Project ID，JWT ID = Credential ID（同时确认 Developer ID 与 API Host 正确）。
6. 再次运行 `pnpm tsx ./src/main.ts`，此时私钥已存在，程序不会重新生成，直接进入对话。

配置字段与 JWT 的对应关系：

| `config.json` 字段 | JWT 位置 | 填写内容 |
| --- | --- | --- |
| `qweather.developerId` | `iss` | QWeather Developer ID |
| `qweather.subjectId` | `sub` | QWeather **Project ID** |
| `qweather.jwtId` | 受保护头 `kid` | QWeather **Credential ID** |
| `qweather.host` | — | QWeather API Host（例如 `xxxxxxxx.re.qweatherapi.com`） |
| `qweather.version` | — | 向导固定写入 `"1.00"`，当前未使用 |

#### v0.02-alpha — 升级说明（v0.01-alpha → v0.02-alpha）

- **无需迁移任何数据或配置**：`checkpoints.db`、`config.json` 格式不变；已有的 `<配置目录>/jwt/ed25519-private.pem` / `ed25519-public.pem` 会被直接复用，不会被覆盖。
- 没有新增 npm 依赖；仍按原有方式 `pnpm install` / `pnpm tsx ./src/main.ts` 运行即可。`--version` 与 `/version` 会显示 `v0.02-alpha`。
- 如果你之前**没有**准备过密钥（或换机器后密钥丢失），本次启动会自动生成一对新密钥并以退出码 1 结束；按上一节的步骤 4–6 在 QWeather 控制台绑定新公钥并更新 `jwtId` 后即可继续。
- 如果你之前**已有**密钥且 `config.json` 正确，升级后首次启动不会生成新密钥，行为与 v0.01-alpha 基本一致。
- **脚本注意**：首次生成密钥时的退出码 1 是设计行为，不要把这一次退出当作启动失败；请检查终端中是否打印了 `Created new private key and public key` 与公钥内容。

#### v0.02-alpha — 行为变化与兼容性

| 场景 | v0.01-alpha | v0.02-alpha |
| --- | --- | --- |
| 私钥不存在 | 在 `initConfiguration()` 读取密钥时抛错（`ENOENT`），进程以错误码退出 | `initKey()` 自动生成密钥对、打印公钥与操作指引，进程以退出码 1 退出；再次运行可继续 |
| 私钥已存在 | 直接读取并签发 JWT | 与 v0.01-alpha 相同（不覆盖、不重生成） |
| OpenSSL | 必需（手动生成密钥） | 可选（仅在想自己生成密钥时需要） |
| `exists()` 方法 | `jsonConfig.exists()` | `jsonConfig.is_exists()`（继承自新增的 `better.exists()`） |

#### v0.02-alpha — 安全注意事项

- 自动生成的私钥保存为普通文件，**沿用操作系统的默认文件权限**，代码未显式设置 `0600` 等更严格权限；对安全性有要求的用户请自行收紧该文件的访问权限。
- 私钥属于敏感信息，**不要提交到版本库、不要分享、不要粘贴到日志或截图中**。生成时终端会打印公钥全文（不打印私钥内容），公钥可公开用于绑定，但仍只应绑定到你自己的 QWeather 项目。
- 删除私钥会让下次运行生成一对全新密钥，旧公钥对应的凭据随即失效；建议同时到 QWeather 控制台删除或更新旧凭据。
- `.env` 中的 DeepSeek API Key 与 `config.json` 中的账号标识仍按原有方式保护，本项目整体仍**不建议用于生产环境**。

#### v0.02-alpha — 已知限制（本版本）

- 自动生成只检查**私钥文件是否存在**；公钥缺失、损坏或与 QWeather 控制台绑定的公钥不匹配时不会被检测或自动修复，只会在调用 `get_weather` 时得到鉴权错误。
- 密钥自动生成目前仅覆盖 QWeather 模块（`keyOfModults.QWeather`）。
- 没有提供密钥轮换、备份或 `--rotate` 之类的命令；重新生成只能通过删除私钥文件触发。
- 终端打印的 QWeather 控制台操作步骤是硬编码文本，服务商界面调整后可能与实际不一致，以 QWeather 官方控制台为准。
- 首次生成密钥后需要手动完成"上传公钥 → 更新 `jwtId`/`subjectId`"两步，无法全自动闭环。
- 仍然没有自动化测试；`printUsage()` 仍被注释掉；其他既有试验性限制见 [README](../README.md)。

#### v0.02-alpha — 验证范围

- 本报告基于对工作区源码的静态核对：`src/sslkey.ts`、`src/better.ts`、`src/jsonconfig.ts`、`src/main.ts`、`src/saver.ts`、`src/tools.ts`、`.gitignore`、`README.md`。
- 文档整理环境无法启动 `tsx`（esbuild 子进程被沙箱阻止），因此**未完成端到端运行验证**，也未实际在 QWeather 控制台完成公钥绑定；上述行为描述均来自源码逻辑，而非实测结果。
- 项目目前没有自动化测试或 CI，建议在本地实际运行一次首次启动流程以确认。

#### v0.02-alpha — 文件变更清单

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `src/sslkey.ts` | 新增 | 自动生成 Ed25519 密钥对的 `initKey()`、`ReturnCode`、`keyOfModults` |
| `src/better.ts` | 新增 | 异步文件存在性检查的小工具基类 `better` |
| `src/jsonconfig.ts` | 修改 | 继承 `better`；`exists()` → `is_exists()`；schema 与向导逻辑不变 |
| `src/main.ts` | 修改 | 版本号升至 `v0.02-alpha`；接入 `initKey()` 并在新生成密钥时返回退出码 1 |
| `.gitignore` | 修改 | 新增忽略 `release/` |
| `README.md` | 修改 | 中英文两版同步 v0.02-alpha 的自动密钥生成说明 |
| `docs/release.md` | 新增 | 本发布报告 |
