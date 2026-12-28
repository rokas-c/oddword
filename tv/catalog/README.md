# Apps2Samsung catalog draft

[Oddword's catalog file](https://github.com/Apps2Samsung/tizen-community-packages/blob/main/packages/rokas-c__oddword.json) explicitly selects Partner signing. That field drives the warning. The [manifest instructions](https://github.com/Apps2Samsung/tizen-community-packages/blob/main/packages/README.md) specify an HTTPS 16:9 screenshot and default to Public when the certificate field is omitted. [Baloney](https://github.com/Apps2Samsung/tizen-community-packages/blob/main/packages/duntik__tizen_game_baloney.json) uses an image in its own repository.

The [local draft](packages/rokas-c__oddword.json) uses the [1920 × 1080 menu capture](../../docs/screenshots/samsung-tv.png) with fictional players and a sample address. Confirm the raw URL works once the image is on main. The live catalog is managed in a separate repository.

## Signing audit

The widget requests internet for networking, [application.launch](https://github.com/Samsung/tizen-docs/blob/master/docs/application/web/reference/security-privileges.md) for the packaged room service and [network.public](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/network-api.html) to read the LAN address. The remote uses ordinary key events. Reading bundled pictures uses the service runtime. The input-device and filesystem-read declarations were removed. The widget keeps the existing app ID and local room service so phones can connect without a computer.

The [Tizen service guide](https://github.com/Samsung/tizen-docs/blob/master/docs/application/web/guides/applications/service-app.md) specifically mentions Partner for TV web services on Tizen 3.0. That statement does not establish whether current TVs allow this service under Samsung Public signing. Both generic Tizen Public chains failed on the test TV during certificate verification with error [118, -12]. This happens before the application starts.

## Before changing the catalog to Public

1. Finish any active game. Use a TV where testing the original package is safe. Confirm the signing identity is compatible before attempting an in-place update. Avoid uninstalling the app because that can erase local data.
2. Select **Samsung Public** in Apps2Samsung and confirm which signing profile it actually uses. An SDK Tizen certificate uses a different trust chain. A saved Partner default can also produce a misleading success.
3. Install and launch Oddword on a physical TV. Check the lobby, room address, QR and remote. Verify that `/health` on port 3220 reports a live host. Join, reconnect and play from multiple phones, reveal a picture, test feedback and restart with Lithuanian selected. Check an in-place update with the same author identity. Repeat on the oldest supported firmware if available.
4. After a successful Public test, omit `cert_level` from the draft and validate against the [catalog schema](https://github.com/Apps2Samsung/tizen-community-packages/blob/main/packages.schema.json). Ensure the latest published WGT has passed that check before submitting the catalog change. If the service fails under Public, keep Partner until a working alternative is available.
