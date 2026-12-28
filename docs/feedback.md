# Feedback & Suggestions

In the lobby select **Feedback & Suggestions** and scan the second QR code. The form accepts bugs, feature ideas, word category suggestions and general feedback. It works without cookies, a login or joining a room.

## Where reports go

By default each game host is independent. The form uses the same Wi-Fi and HTTP as the game. It says who receives the message before sending. Desktop reports stay under the current OS user's home directory in `.oddword-feedback`. The Tizen service uses the widget's private data directory under `data/feedback`. Physical Tizen writes still need verification. A storage error returns a failure and keeps the message in the form. A TV uninstall may erase its local data.

**Local reports do not reach the developer automatically.** For distributed builds use a single owner-controlled HTTPS collector so the developer can receive and manage submissions across installations. Keep sensitive information out of reports.

## One inbox for all installations

1. On a computer you control, run the existing server in feedback-only mode. Replace the example origin with the HTTPS address you control.

   ```sh
   ODDWORD_PORT=3221 ODDWORD_FEEDBACK_ORIGIN=https://feedback.example.org node server.cjs --feedback-only
   ```

2. Route that HTTPS origin to loopback port 3221 on the same machine using your HTTPS reverse proxy. Overwrite `X-Real-IP` with the actual client address. Never accept that header from the caller unchanged. Keep game port 3220 private. Only the form, its script, its stylesheet and submission are available in feedback-only mode. Check the proxy's log retention settings.
3. Put the quoted origin, for example `"https://feedback.example.org"`, in [lib/feedback-origin.json](../lib/feedback-origin.json) before building all three apps. Use a bare HTTPS origin without a trailing slash. This file is public. Never put secrets in it. The form loads on the phone and the TV makes no external feedback request.
4. Scan the code on a different network, submit a test message and verify it locally. Keep the collector running. The app has no hosted service subscription or added dependency. You supply connectivity and HTTPS hosting.

## Review and manage

Run these commands from the source checkout under the account running the collector. Set `ODDWORD_INBOX` to the same private directory for both processes if you use a custom path.

```sh
node feedback.cjs list
node feedback.cjs resolve <id>
node feedback.cjs delete <id>
```

Replace `<id>` with the report ID shown by the first command. Resolve keeps a record, and delete permanently removes one. There is no HTTP inbox, shared admin key or public issue tracker. Each file contains a timestamp, topic and message. Treat the text as untrusted input.

A submission must be same-origin JSON. The handler rejects a filled honeypot, invalid topics, messages outside 5–1,200 characters, oversized requests and repeated text. A ten-minute window allows four attempts per address and eighty across the process. Addresses are held in memory during the window. Limits reset on process restart. Delete old reports to stay below the 1,000-file cap. These controls limit casual spam. Use request limits on the HTTPS proxy as well.
