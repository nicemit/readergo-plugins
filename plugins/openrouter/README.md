# OpenRouter (`readergo.llm.openrouter`)

Runtime-only provider plugin for ReaderGo.

## Registers

| Capability | Provider id | Role |
| --- | --- | --- |
| `llm-chat` | `openrouter` | Chat completions for agent SDKs |
| `decisions` | `openrouter` | System One Decisions HTTP (`choice` / `score` / `noul`) |

Both use the same `plugin-config` `apiKey` slot. Resolve in-process; never put keys on chat or agent-bus payloads. The decisions provider advertises `credential: { pluginId, slotId }` so Jev (and other UIs) can show the bound vault **label**.

## Requires (runtime)

`llm-chat`, `decisions`

The host must boot the `decisions` registry (`readergo.decisions` in `runtime-host`). If activate fails with `Missing capabilities: decisions`, rebuild/restart Local Runtime from the `readergo` repo (`npm run dev:local` / `npm run dev`) - plain `start` does not reload an already-running daemon.

## Consumers

- Agent chat / Pi / LangChain → `llm-chat`
- Jev → `decisions` (see [plugins/jev/README.md](../jev/README.md))

Host docs: [decisions.md](https://github.com/nicemit/readergo/blob/dev/docs/app/decisions.md).
