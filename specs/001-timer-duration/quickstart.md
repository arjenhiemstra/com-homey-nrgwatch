# Quickstart: validate the timer

## Without hardware

A throwaway Node script with a fake web client (stub the `homey` module) checks:

1. Version `3.4.0-beta1` and `3.4.0` → one POST with `command: "timer"`, right path per configuration.
2. Version `3.3.1`, empty or unreadable → error `TIMER_FIRMWARE`, no POST.
3. Duration 0, 256, 2.5 → error, no request.
4. API v2 off → error `TIMER_API_V2`, no request.
5. `setFanMode()` sends the same requests as before the refactor.

```bash
npm run lint                          # no new problems
homey app validate --level verified
```

## On a device (firmware 3.4.0)

1. Flow with "Start timer for 10 minutes": unit runs high and returns after about 10 minutes.
2. Run again with 25 during the timer: new duration applies.
3. CVE: check whether remaining time shows.
4. WTW with RF remote: same test; note the remote type if refused.
5. Older firmware: flow fails with the firmware message and the unit does not change.

Report anything not tested on a device as untested.
