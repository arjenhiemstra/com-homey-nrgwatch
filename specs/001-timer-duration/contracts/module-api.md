# Contract: Module API

1. `GET /api/v2/ota` → `data.ota.installed_version`
2. One of:

| Path | Body |
|---|---|
| `POST /api/v2/command` | `{ "command": "timer", "duration": 25 }` |
| `POST /api/v2/vremote` | `{ "command": "timer", "duration": 25, "index": 0 }` |
| `POST /api/v2/rfremote/command` | `{ "command": "timer", "duration": 25, "index": 0 }` |

`index` is sent as a number. Success: `status: "success"`. Refusal: `status: "fail"` with
`data.failreason`.
