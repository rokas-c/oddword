# Oddword for Samsung TV

Open **Oddword** on the TV and leave it in the foreground. Scan the on-screen QR code with a phone on the same trusted Wi-Fi. Each player opens the link in their browser. The TV hosts the room on TCP port 3220. No laptop or external server is required.

Use the remote arrows to move, OK to select and Back to dismiss a dialog or leave a menu. From the room, Back asks before ending the game. Select the QR code to enlarge it. The first phone also has room controls. Rooms live in memory. Exit ends the room, and a service without a host screen times out after two minutes.

## Checking for updates

Highlight Feedback & Suggestions beneath the QR code and press Down, then OK to open the version badge in the bottom-left corner. You can also reach the badge by pressing Down from the last control. Green means the installed version is current. Amber shows the newer version. Use **Check again** to refresh the result.

Finish your game before updating. In Apps2Samsung on a phone or computer, select the TV and open **On the TV → Oddword → Update**. A new release may take time to reach the catalog.

After the room opens, the TV checks the latest public GitHub release for a matching Samsung TV package. It caches the result for two hours and retries after ten minutes if the check fails. The request sends no player or room data. Play works offline over local Wi-Fi. Updates are installed through Apps2Samsung.

## Build and install

Run `npm ci`, `npm run build` and `npm test` inside this directory on a Mac with Node.js 20+ and the zip utility. The build reuses the parent project's game rules, web UI and local pictures. It writes an unsigned WGT beside the project directory. Install the WGT as a local file in Apps2Samsung. For the published version use the catalog's current Samsung Partner setting. The widget declares only public privileges. Samsung Public signing still needs the [device check](catalog/README.md). Keep the same signing identity and app ID for in-place updates.

The target is Samsung Tizen 8 or later. Earlier builds were checked on a Tizen 10 QLED. The v1.4.6 performance results come from [browser tests](../docs/verification.md). Phones and the TV use local HTTP, so avoid public networks and do not forward the port to the internet.

## TV performance checks

The widget and joined phones listen for changes from the room service. Notifications carry no game data. A change triggers a fresh, authorized view for each device. While connected, each device also checks in every 4.25 seconds. If streaming is unavailable, it polls every 850 ms. Hidden tabs close their streams until they return. The room's `/health` response reports whether the host is checking in, whether the screen rendered and whether the stream is connected.

The TV build adapts the shared renderer and party effects while leaving the phone files unchanged. After editing the shared UI, rebuild and check these cases on the TV.

- Switch repeatedly between Room and Game modes using OK and Back. Both panels stay mounted with only the active one visible. Check focus after returning from each settings dialog.
- Change the mode, rounds and theme from the first phone while the TV shows the other tab. Check the selection, player minimum and Start button when switching back. The TV can also change settings directly, using the confirmed room view in the response.
- Join enough players to scroll the lobby. Check that the QR code stays visible and avatar animations resume as each row scrolls into view.
- Advance clues through a round boundary. Check the speaker, upcoming player, progress bar and spotlight.
- Send a reaction during a vote. Check that the ballot animation finishes, vote counts advance and the remote keeps focus.
- Finish the vote and check the reveal, including skipping with OK. Reopen the room after the victory animation.
