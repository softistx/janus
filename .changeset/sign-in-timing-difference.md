---
'@softistx/janus': patch
---

Pad a refused password sign-in to the difference, not a second verify: a wrong password against a stored hash cheaper than the current cost (another hasher's, or older parameters where `needsRehash` is true) now waits only what is missing to reach the measured time of one current-cost verify (measured once, memoised), so it refuses in about the time of an unknown login instead of up to twice as long. `Clock` gains an optional `sleep(ms)`; `fixedClock` implements it by advancing itself.

A custom `Clock` needs no change: `sleep` is optional and defaults to a real timer.
