# Oddword – Free impostor party game for 3–16 players

Everyone gets the same secret word except one friend. Give a clue, listen for a bluff and vote on your phones. If your card is blank, can you talk your way through the round?

**[Try three sample rounds](https://rokas-c.github.io/oddword/#play) · [Download Oddword](https://rokas-c.github.io/oddword/#download) · [Žaisti lietuviškai](https://rokas-c.github.io/oddword/lt/)**

Oddword is an open-source social deduction game for people in the same room. Host on a **Samsung TV, Windows PC or Mac**. Everyone else scans a QR code and plays in a browser on the same Wi-Fi. You can play offline after downloading the host app. No phone installation or account required.

Choose from [four game modes](#game-modes) in **English or Lithuanian**. Classic, Undercover and Chaos work with three players. Double Impostor needs five.

[![A four-player Oddword round, from the host lobby to giving clues, voting and revealing the impostor](docs/screenshots/round.gif)](https://rokas-c.github.io/oddword/#how)

[Still screenshot](docs/screenshots/lobby.png) · [How to play](#join-and-play) · [Samsung TV setup](tv/README.md)

Select **Feedback & Suggestions** to open the [Oddword feedback form](https://tally.so/r/EqLq1A) on your phone. The form sends feedback to the developer through Tally. Your phone needs internet access and no account. See [feedback and privacy](docs/feedback.md).

## Download and play

[Oddword v1.4.7](https://github.com/rokas-c/oddword/releases/tag/v1.4.7) includes all three host apps. Choose one download for the device that will run your room.

| Device | Download |
| --- | --- |
| Samsung TV, Tizen 8 or later | [Samsung TV package](https://github.com/rokas-c/oddword/releases/download/v1.4.7/Oddword-Samsung-TV-1.4.7.wgt) |
| Mac with Apple silicon, macOS 13 or later | [Mac ZIP](https://github.com/rokas-c/oddword/releases/download/v1.4.7/Oddword-v1.4.7-macOS-arm64.zip) |
| Windows 10 or 11, x64 | [Windows ZIP](https://github.com/rokas-c/oddword/releases/download/v1.4.7/Oddword-v1.4.7-Windows-x64.zip) |

### Samsung TV

The TV hosts the room itself. Players only need a phone browser and the same Wi-Fi network.

1. In Apps2Samsung, select your TV in Developer Mode. Choose the downloaded WGT file and use Samsung Partner signing.
2. Launch **Oddword** on the TV. Scan the QR code with each phone. Select the code with OK to enlarge it.
3. Use the remote arrows to move, OK to select and Back to return. The first player can also change settings from their phone. Check the bottom-left corner for the installed version.

The app targets Tizen 8 or later. Earlier builds were tested on Tizen 10. See [the v1.4.6 performance checks](docs/verification.md) for what was measured in a browser. See the [TV guide](tv/README.md) for build and installation details.

**TV updates** — Select the version badge in the bottom-left corner to check for updates. The version badge turns amber when a newer TV package is available. Finish your game before installing the update through Apps2Samsung. See [Checking for updates](tv/README.md#checking-for-updates) for details.

### Mac and Windows

Extract the ZIP completely before opening the app. The host app contains everything needed to play.

| Computer | Start the room |
| --- | --- |
| Mac with Apple silicon, macOS 13 or later | Open **Oddword.app**. Press ⌘K to copy the join link. |
| Windows 10 or 11, x64 | Open **Oddword.exe** inside the extracted folder. Keep its supporting files together. Press Ctrl+K to copy the join link. |

Allow local network access on your private Wi-Fi. The Mac app is ad-hoc signed and has not been notarized. The Windows build has no publisher certificate. Your system may ask you to confirm opening it.

Keep the desktop app open. Closing it ends the room. Phones join in their browsers with the QR code on the computer.

## Returning to the room

If a player returns to the same address with their original cookie they resume automatically. For a different phone or browser, tap **Rejoin game** on the new phone, show the six digits to the host and ask them to choose **Reconnect player**. The host selects the original name and enters the code within three minutes. The previous device loses access. Closing the room clears the game.

Only the host device or first player with host controls can change the word. Tap **Change word** while waiting for confirmations. All players get fresh cards with their roles and speaking order preserved.

Private word cards show a local photo or a labeled picture clue. Characters, TV shows and movies without a direct picture use a short visual clue alongside their title. Impostors without words receive no picture. Undercover players see a picture for their own word. Open **How to play → Picture credits** for the sources and licenses.

## Join and play

1. Connect the phones and host device to the same local network. Scan the QR code **on your host screen** or type the address beneath it. The preview above uses a demo code.
2. Enter a nickname on each phone. The host can join on a phone too. Tap **Change avatar** under your name to pick a face, upload a photo or take one. Mix and match accessories, adjust the crop if needed and tap **Save avatar**.
3. Open **Game modes** on the host device or the first phone to join. Pick a mode and return to **Room** to choose word packs and start the game. Double Impostor needs five players. Other modes need three.

| Join the room | Give a clue | Vote on your phone |
| :---: | :---: | :---: |
| ![Enter a nickname to join](docs/screenshots/join.png) | ![Leo's turn with the secret word revealed](docs/screenshots/clue.png) | ![Choose a player to vote out](docs/screenshots/vote.png) |

The default port is 3220. The Mac app also tries ports 3221–3230 if needed.

## Game settings

| Lobby control | What it changes |
| --- | --- |
| Game modes | Choose Classic, Double Impostor, Undercover or Chaos. |
| Room theme | Set Classic, Christmas, Halloween, Summer, Outer space or Spring on every screen. |
| Impostor selection | Balanced favors players who have had fewer turns as impostor. Random gives everyone the same odds. |
| Opening rounds | Select 1–10 clue rounds. The default is 3. After an innocent player is voted out, each remaining player gives one clue before the next vote for the rest of the game. |
| Word packs | Select one or more categories, then tap **Use selected packs**. Mixed bag includes all ten categories. |
| Room language | Choose English or Lithuanian for everyone's cards. |

With four players and two rounds, everyone speaks twice and voting opens after the eighth clue. Settings stay in place for rematches. Return to the lobby to change them.

## English and Lithuanian

Oddword supports **Lithuanian** for menus, instructions, words and themes. New TV installations start in English and remember the selected language on that TV. Desktop apps start in Lithuanian. Select **LT** for Lithuanian menus or **EN** for English on each device. The browser remembers that choice. To play with Lithuanian cards, the host selects Lithuanian under **Room language** before starting. The card language is shared across the room, and Lithuanian guesses work without accents.

Word pairs live in [words.en.json](lib/words.en.json), [words.json](lib/words.json) and [family.json](lib/family.json). Restart the server after editing them.

## Game modes

- **Classic** gives the impostor no word. With **Final guess** enabled, an eliminated impostor can still win by guessing the group's word.
- **Double Impostor** starts with two impostors and at least three other players. Turn **Impostors know each other** on to show each impostor their partner on their private card. The group wins by voting both out. The impostors win when they equal the number of remaining group members. There is no final guess.
- **Undercover** gives one player a related word. Everyone sees just their own word. Nobody sees a role label until the result. Catch the player with the different word to win.
- **Chaos** changes the clue rule each round. You might have to whisper, mime, ask a question, use two words, make a sound or give a rhyme. The impostor has no word. Catch them to win.

Balanced selection is on by default. It accounts for games played and previous roles in the current room, including double games. Consecutive impostor turns are less likely but still possible. Rerolling a word keeps the same roles. Test games use a separate history.

## Voting and results

Tap your card to peek. When the screen shows your name, give a clue and tap **Done speaking**. The order stays the same until voting opens automatically at the end of the last round. In single-impostor games, the impostor wins by reaching the last two.

If the vote ties, only the remaining players outside the tie vote again, choosing among the tied players. If the revote ties, only the players still tied give one extra clue each. Everyone else still in the game can vote, including anyone who just dropped out of the tie. Repeat until one player gets the most votes. If everyone ties, each player gives one more clue before a fresh normal vote.

## Animation and feedback

- The background changes as the room moves from clues to voting and results. The host can choose **Room theme** in the lobby.
- Tap your card to flip it over privately. Tap again to hide it. Switching away from the game also hides it.
- Anonymous slips fall into the ballot box. A tie puts all the tied players on the showdown screen. Eliminated players appear as floating ghosts and can keep reacting while they watch.
- Tap the speaker to mute sound effects on your device. Some browsers require a tap before sounds can play.
- Devices with browser vibration support request a short buzz for your turn and a longer pattern when you are eliminated. Use the vibration button next to the wake control to toggle it. Device settings can block vibration.
- Turn on reduced motion in your device settings to skip the animated flips, ballot drops, showdowns and floating effects.

## At the table

- Tap **React** to send a short emoji reaction to every player’s phone and the shared screen. Your avatar responds to the emoji, and the reaction disappears after a few seconds.
- Use the pencil by your name to change your avatar. Wear up to four of the 48 accessories at once. Choose one from each tab (**Hats**, **Eyes**, **Face** and **Neck**). Tap the selected item again to remove it. **Mix outfit** picks a surprise combination and **Clear outfit** removes all accessories. Both keep your face or photo. Tap **Save avatar** to share your look with the room.
- You can still react during the elimination countdown. Tap the reveal to skip it on your own screen. The device's reduced motion setting turns off the countdown, animated eyes and victory confetti.
- During play, the game requests a screen wake lock. Tap the sun button to turn it off. On a local Wi-Fi address where the browser lacks this feature, a silent inline video tries to keep the screen awake. Some devices still dim or lock. Both methods stop when you leave the tab or the game ends.

## Test and take screenshots

For solo testing, open the host lobby, press **Shift+D**, add three bots and start the game.

| Host control | Action |
| --- | --- |
| Shift+D | Enter or leave test mode. Leaving removes bots and keeps human players. |
| +1 / +3 | Add simulated players, up to 16 total seats. |
| Play here | Join in a separate tab when running from a browser. |
| Pause / Resume | Stop or restart automatic bot actions. |
| Step | Advance one pending bot action while paused. |
| Clear bots | Remove bots from the lobby. |
| Shift+S | Hide test controls and replace the room address and QR with demo data. Press Shift+S or Esc to return. |

Bots simulate turns and make random legal votes and guesses. They do not speak or generate clues. The host handles runoffs and starts the next set of rounds. Before sharing screenshots, check player names and the browser address bar.

## Hosting and privacy

This build runs **one room on a trusted local network**. It uses HTTP, listens on all IPv4 interfaces and accepts host commands only through the local loopback address. Do not forward the port to the public internet. A public service would need encrypted transport, authenticated hosts and room access controls. The desktop app runs the local server.

Room state lives in memory. A cookie reconnects each player, and the browser stores the nickname, avatar, accessory, menu language, sound and screen preferences. Only the cropped 160 × 160 photo is sent to the room. Selecting a built-in face replaces the photo in your browser and on the server. If a phone cannot join, check that it uses the displayed LAN address and the same network. Guest Wi-Fi and VPNs may isolate devices.

## Development

To work from source, install Node.js 20 or newer. Run `npm test` to check the game and `npm start` to start the development server. Open [the host screen](http://127.0.0.1:3220/host) and stop the server with Ctrl+C.

- Run `./mac/build.sh` on an Apple silicon Mac with Command Line Tools and a universal Node.js binary. The packaged runtime is Node.js 26.15.1.
- Run `./windows/build.sh` on macOS to package the portable Windows app. It verifies the pinned Electron x64 archive before extraction. Set `ELECTRON_ZIP` to use an existing archive.

- On Windows x64, run `pwsh -File windows/build-msi.ps1` from the root using PowerShell 7.4+ and Node.js 20+. This produces `dist/Oddword.msi` for the current Windows user. The build verifies both download hashes before unpacking. Set `ELECTRON_ZIP` and `WIX_ZIP` to reuse local archives.

## License

Oddword’s original source code is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). Copyright © 2026 rokas-c and contributors. You may redistribute and modify the code under those terms. It comes without warranty. Third-party software, fonts, and [Wikimedia images](lib/pictures/credits.json) retain their respective licenses and attributions.

## Third-party components

- QR Code Generator by Kazuhiko Arase · [MIT license](lib/qr-LICENSE.txt)
- Lilita One · [Font license](lib/lilita-one-LICENSE.txt)
- Nunito · [Font license](lib/nunito-LICENSE.txt)
- [Wikimedia Commons picture credits and licenses](lib/pictures/credits.json) · thumbnails stored locally
- [Node.js runtime license](mac/Node-LICENSE.txt)
- [Electron](https://github.com/electron/electron) · Windows archive includes Electron and Chromium license files.
