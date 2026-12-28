# Oddword 1.4.6 local verification

This report covers local browser, server and packaging checks. The release has not been benchmarked on a physical Samsung TV.

## Images

The old private endpoint served whichever word was current when the request arrived. Every card used the same URL. Separately, the artwork index intentionally reused photographs for unrelated-looking clues. The 607 keys led to just 534 files. A shared phone could also submit a previously saved avatar with a different nickname.

- Reviewed all 607 English entries in thumbnail grids and checked the reverse Lithuanian mapping. There were no conflicting translations. The revised set has 421 distinct photo files and 186 distinct, labeled pictogram clues. These are associations, including for fictional characters and titles. Their appearance depends on the phone's emoji support.
- Requests now use a random identifier per seat and deal. Both servers validate the viewer before reading the file and recheck after reading. Old or cross-seat requests return 404. Loading and error states stay attached to their own element. Phone and TV state reads that predate a write are discarded.
- Tested 108 deals across two languages, six packs and three modes, changing seats and restarting. The full suite also covers Double Impostor, handoff and photo validation. In the browser, delayed the old image across a redeal, forced a missing image, uploaded a photo, restored a preset and changed player names on one device.

## Rendering and networking

The packaged TV widget ran in Chromium on a Mac with a 1920 × 1080 viewport and sixfold CPU throttling. The settings test used a 16-player roster. Each trial opened and dismissed the rounds, packs, theme and language dialogs five times each. The median main-thread time for 20 cycles fell from 851 ms in v1.4.5 to 688 ms in v1.4.6 over three alternating trials per build. These totals measure browser work across all cycles, not input latency.

Separate tests compared the working build just before this optimization pass with the optimized widget.

- A trace counted 74 paints on the full-screen elimination button. Removing the offscreen focus outline by itself cut that count to two. The final package also recorded two. Visible controls retain a blue focus ring. Median main-thread work during a 6.5-second reveal fell from 481 ms to 250 ms across three alternating trials before final picker styling. Both builds maintained roughly 60 FPS in the browser.
- In a room of 16, four instrumented phone browsers requested state 44 times during ten idle seconds before event notifications, and eight times afterward. State response bodies totaled 109,373 and 19,982 bytes respectively. This excludes HTTP headers and notification traffic. Across six settings changes, median elapsed time until all four phones reflected the selection dropped from 563 ms to 54 ms on this local setup.
- A simulated frame clock verified 60 canvas draws per second with normal cadence and 30 under sustained pressure. This limits the victory effect. It cannot guarantee the frame rate of a TV. A browser stress check repeated 100 dialog and reveal cycles after warm-up with no growth in DOM nodes or event listeners after garbage collection.
- The package excludes unused photos and clears old generated files on rebuild. It shrank from 19,902,199 to 15,623,398 bytes. One authorized picture is prepared per private card.

## Architecture

Samsung documents [WebAssembly support from Tizen 5.5](https://developer.samsung.com/smarttv/develop/extension-libraries/webassembly/webassembly.html). Its [TV engine matrix](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html) lists Chromium 108, 120 and 130 for Tizen 8, 9 and 10 respectively. The reveal trace showed about 6 ms of JavaScript work in 6.5 seconds. The expensive work was painting. No Rust or WebGL migration was justified, and no Rust binary was benchmarked. HTML and CSS handle the reveal, Canvas 2D handles confetti, and the same JavaScript runs on every supported version.

## Verification and limits

Run `npm test` at the project root and `npm run build && npm test` inside `tv`. The two suites passed 56 and 4 tests respectively. Browser checks included 720p and 1080p layouts, D-pad focus, dialog dismissal, skip and return from the reveal, a 16-player game, a simulated offline update check, English on a fresh widget and Lithuanian across service restart. The previous TV version did not record a durable language setting. An in-place physical update still needs checking.

The Mac package passed local signature verification. Windows packaging and shared files were checked on macOS. Native Windows execution remains untested. The mobile feedback form was submitted at 320 pixels without cookies. Collector isolation, file management, validation and throttling passed. See [feedback deployment](feedback.md) and [physical Samsung testing and catalog status](../tv/catalog/README.md) for the open steps.
