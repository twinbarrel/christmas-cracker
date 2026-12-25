# Christmas cracker

A Christmas cracker for two phones. One person starts a cracker, the other scans the code, you point the phones at each other, a hand apart, and both tap until it bangs. Then scratch off a toy, a crown, a joke and a bit of trivia.

It is a plain web page with no build step: serve this folder and open `index.html`.

The phones talk through free public MQTT relays (listed in `link.js`). Only tap counts and prize numbers are sent.

The crown selfie uses MediaPipe's face detector (`vendor/face`, Apache 2.0), running on the phone. Pictures are never uploaded.
