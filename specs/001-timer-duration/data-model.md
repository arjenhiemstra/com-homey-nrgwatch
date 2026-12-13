# Data Model: Timer With Custom Duration

Nothing is stored. One input and one check.

| Item | Type | Rule |
|---|---|---|
| `duration` (flow argument) | number | whole, 1-255 minutes |
| `installed_version` (read from module) | string | major.minor >= 3.4, pre-releases included |

The timer state lives on the unit. A new command replaces a running timer.
