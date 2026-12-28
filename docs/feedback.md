# Feedback & Suggestions

Select **Feedback & Suggestions** in the lobby and scan the second QR code. It opens [Oddword’s feedback form](https://tally.so/r/EqLq1A) on your phone. The game still works offline on local Wi-Fi. Only the phone needs internet access to send feedback.

Choose a topic and enter a message. The platform, game version and star rating are optional. No player account, name or email is required. Leave out personal information. Tally hosts the form and uses Google reCAPTCHA to limit spam.

## Managing feedback

Sign in to Tally as the owner and open **Oddword Feedback & Suggestions → Submissions** to read or export reports. Owner email notifications are enabled under **Settings**. The game never sees submitted messages. It generates the QR locally without sending Tally any player, game or network details.

Edit questions in Tally and publish the changes at the same address. This needs no game update. If the respondent link changes, update [the shared QR target](../lib/feedback.cjs) and its test, then rebuild the three hosts. Use the public responder link only. No account credentials belong in the repository.

## Earlier installations

The original v1.4.6 downloads save feedback on the game host. They need a game update to show the Tally QR. Old reports stay on the original device and are never uploaded automatically. Desktop reports under `~/.oddword-feedback` remain accessible from the source checkout with `node feedback.cjs list`. The old `--feedback-only` server has been retired.
