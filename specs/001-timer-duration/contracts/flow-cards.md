# Contract: Flow Cards

| Card id | Driver | Title (en) | Argument |
|---|---|---|---|
| `cve_start_timer` | itho-cve-wifi | Start timer for [[duration]] minutes | number, min 1, max 255, step 1 |
| `wtw_start_timer` | itho-wtw-wifi | Start timer for [[duration]] minutes | same |

Card ids are permanent once released.

## Errors shown to the user

| Situation | Message |
|---|---|
| Firmware older than 3.4.0 or version unreadable | `errors.timer_firmware` |
| REST API v2 off | `errors.timer_api_v2` |
| Module refuses | module's reason (`API failure: ...`) |
| Duration out of range | `Invalid timer duration: <value>` |
