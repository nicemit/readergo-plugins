# Jev (`readergo.feature.jev`)

System One decisions UI and agent/MCP tools. Jev does **not** own OpenRouter HTTP or API keys.

## Role

| Surface | Behavior |
| --- | --- |
| Chat model UI | When Chat’s model field contains `jev`, the Chat body shows the decision form |
| Settings → Configure extensions | Provider / model prefs plus **which vault credential label** the decisions provider uses (Met / Unmet, never the secret) |
| Agent / MCP tools | `jev_decide`, `jev_choice`, `jev_score`, `jev_noul` |
| Runtime agent | `agent-bus` peer; calls host `decisions.decide` |

There is **no** right sidebar panel. Open Chat and type a jev model id.

## Requires

- **Browser / catalog manifest:** `agent-bus`, `chat-model-ui`
- **Runtime activate:** `agent-bus`, `decisions`, `plugin-config`

Do not put `decisions` in browser `requires` - that capability is runtime-only and browser activation will fail.

## Local develop

From `readergo-plugins`:

```bash
npm run build
PORT=3005 npm run serve
```

Point the app at `http://localhost:3005/catalog.json`, install/update this plugin from `/plugins`, bind OpenRouter under Settings → Credentials, open Chat, set model to `~typesafe/jev-latest` (or any string containing `jev`).

Host docs: [decisions.md](https://github.com/nicemit/readergo/blob/dev/docs/app/decisions.md) in the `readergo` repo.
