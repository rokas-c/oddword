# Oddword

A social deduction game for people in the same room. Host on Windows or macOS and join by phone. Give a one-word clue that proves you know the secret word without giving it away to the impostor.

**3–16 players** · **English and Lithuanian** · **150 word pairs per language** · **No phone app required**

![Oddword host lobby with four players, a demo QR code and game settings](docs/screenshots/lobby.png)

## Quick launch

Install [Node.js](https://nodejs.org/) 20 or newer on the host computer, then extract the entire project folder. No additional packages are needed.

| Host computer | How to start |
| --- | --- |
| Windows | Double-click **Start Oddword.cmd** in File Explorer. |
| macOS | Double-click **Start Oddword.command** in Finder. |
| Linux | Run `node server.cjs` in the project folder and open the [host screen](http://127.0.0.1:3210/host). |

Both launchers open the host screen in your default browser. Keep the terminal open while playing. If the browser stays closed, open [the host screen](http://127.0.0.1:3210/host) on the same computer.

If macOS reports a permissions error, open Terminal in the extracted folder and run `chmod +x "Start Oddword.command"` once. You can also start the game directly with `node server.cjs --open`.

## Join and play

1. Connect the phones and host computer to the same local network. Scan the QR code **on your host screen** or type the address beneath it. The screenshot above uses a demo code.
2. Enter a nickname on each phone. The host can join on a phone too. Tap **Change avatar** under your name to pick a face, upload a photo or take one. Adjust the crop and tap **Save avatar**.
3. Choose the lobby settings and select **Start game** once at least three players have joined.

| Join the room | Give a clue | Vote on your phone |
| :---: | :---: | :---: |
| ![Enter a nickname to join](docs/screenshots/join.png) | ![Leo's turn with the secret word revealed](docs/screenshots/clue.png) | ![Choose a player to vote out](docs/screenshots/vote.png) |

Press **Ctrl+C** in the terminal to close the room. To use a different port, set the environment variable `ODDWORD_PORT` before starting the server.

## Game settings

| Lobby control | What it changes |
| --- | --- |
| Mode | Choose No Word or Related Word. |
| Before each vote | Select 1–10 clue rounds. The default is 3. |
| Word pack | Pick a category or use Mixed bag to draw from all five. |
| Words | Choose English or Lithuanian for everyone's cards. |

With four players and two rounds, everyone speaks twice and voting opens after the eighth clue. Settings stay in place for rematches. Return to the lobby to change them.

## English and Lithuanian

Oddword supports **Lithuanian** for menus, instructions, words and themes. English is the default. Select **LT** for Lithuanian menus or **EN** for English on each device. The browser remembers that choice. To play with Lithuanian cards, the host selects Lithuanian under **Words** before starting. The card language is shared across the room, and Lithuanian guesses work without accents.

Word pairs live in [words.en.json](lib/words.en.json) and [words.json](lib/words.json). Restart the server after editing them.

## Game rules

- **No Word** gives the impostor a role card. If they go first, they also see the theme. An eliminated impostor can steal the win by guessing the group's word.
- **Related Word** gives the impostor a different but similar word. Nobody sees a role label. There is no final guess.

Tap your card to peek. When the screen shows your name, say a new one-word clue and tap **Done speaking**. The order stays the same until voting opens automatically at the end of the last round. If the vote ties, only the remaining players outside the tie vote again, choosing among the tied players. If the revote ties, only the players still tied give one extra clue each. Everyone else still in the game can vote, including anyone who just dropped out of the tie. Repeat until one player gets the most votes. If everyone ties, each player gives one more clue before a fresh normal vote. If an innocent player is eliminated, survivors keep their cards and play the same number of rounds again. The impostor wins by reaching the last two.

## Test and take screenshots

For solo testing, open the host lobby, press **Shift+D**, add three bots and start the game.

| Host control | Action |
| --- | --- |
| Shift+D | Enter or leave test mode. Leaving removes bots and keeps human players. |
| +1 / +3 | Add simulated players, up to 16 total seats. |
| Play here | Join as a player in a separate tab. |
| Pause / Resume | Stop or restart automatic bot actions. |
| Step | Advance one pending bot action while paused. |
| Clear bots | Remove bots from the lobby. |
| Shift+S | Hide test controls and replace the room address and QR with demo data. Press Shift+S or Esc to return. |

Bots simulate turns and make random legal votes and guesses. They do not speak or generate clues. The host handles runoffs and starts the next set of rounds. Before sharing screenshots, check player names and the browser address bar.

## Hosting and privacy

This build runs **one room on a trusted local network**. It uses HTTP, listens on all IPv4 interfaces and accepts host commands only through the local loopback address. Do not forward the port to the public internet. A public service would need encrypted transport, authenticated hosts and room access controls. The game requires a running Node.js server.

Room state lives in memory. A cookie reconnects each player, and the browser stores the nickname, avatar, menu language and sound preference. Only the cropped 160 × 160 photo is sent to the room. Selecting a built-in face replaces the photo in your browser and on the server. If a phone cannot join, check that it uses the displayed LAN address and the same network. Guest Wi-Fi and VPNs may isolate devices.

## Development

Run `npm test` from the project directory. Tests use Node's built-in test runner.

When adding the macOS launcher to Git from Windows, run `git add --chmod=+x "Start Oddword.command"` before committing so that Mac users can launch it from Finder.

## Third-party components

- QR Code Generator by Kazuhiko Arase · [MIT license](lib/qr-LICENSE.txt)
- Lilita One · [Font license](lib/lilita-one-LICENSE.txt)
- Nunito · [Font license](lib/nunito-LICENSE.txt)
