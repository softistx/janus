---
'@softistx/janus': patch
---

Pad a refused password sign-in to the difference, not a second verify: a wrong password against a stored hash cheaper than the current cost (another hasher's, or older parameters where `needsRehash` is true) now waits only what is missing to reach the estimated time of one current-cost verify, so it refuses in about the time of an unknown login instead of up to twice as long. The estimate is the median of the last nine dummy verifies of unknown logins, with one timed verify when none exists yet. `Clock` gains an optional `sleep(ms)` (used only by this padding); `fixedClock` implements it by advancing itself. A custom `Clock` needs no change; a frozen one without `sleep` never pads.
