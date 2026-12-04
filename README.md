# Starlink ping

A page that sends a timestamp over a WebSocket once a second and graphs the round-trip time,
to show Starlink latency and dropouts. Static files served from GitHub Pages; the echo server
is API Gateway (WebSocket) + Lambda in AWS, defined in `cloudformation.yaml`.

## Using it

The connect key is **not** in the source. Open the page once with the key in the URL fragment
(the fragment never leaves the browser) and it's remembered in that browser's localStorage:

```
https://theogibbons.github.io/ping/#key=<connect key>
```

Or just open the page and paste the key into the form. "Change key" (bottom right) forgets it.

Point at the background graph to see a ping's round trip and time.

Browsers freeze or throttle hidden tabs (Edge's sleeping tabs / efficiency mode, phones in the
background). The page notices when it hasn't been able to run and shows that time in grey as
"asleep": not measured, and not counted as an outage. To keep measuring while you're in another
app, tell the browser to keep the site active (Edge: Settings > System and performance >
Performance > "Always keep these sites active"). The once-a-second tick runs in a Web Worker,
since browsers slow a hidden page's own timers to once a minute but leave workers alone.

The SFR / firewall-policy boxes only appear when the page is served from `dev.testsite.com`,
since they run PHP (`server-side/`) on that machine.

## Deploying the AWS side

The key lives locally in `.connect-key` (git-ignored) and in the stack as a `NoEcho` parameter.

```sh
AWS_PROFILE=theo AWS_REGION=ca-central-1 aws cloudformation deploy \
  --stack-name websocket-starlink-ping \
  --template-file cloudformation.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides "ConnectKey=$(cat .connect-key)"
```

To rotate the key, put a new one in `.connect-key`, redeploy, and re-open the `#key=` link on each device.
If the stack is ever recreated the API id changes: copy the `WebSocketUrl` output into `MySocketHandler.js`.

## Cost controls

- Stage throttle (`ThrottleRate` / `ThrottleBurst`, default 3/s, burst 6) caps traffic for all clients combined.
- `$connect` rejects anything without a valid daily token, so the URL alone is useless.
- The page keeps pinging while its tab is hidden (to monitor in the background): close the tab to stop.
  Roughly $5/month in API Gateway messages per tab left open around the clock; the stage throttle caps the total.
- The echo Lambda logs only warnings, and log groups keep 14 days.
