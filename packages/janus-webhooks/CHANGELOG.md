# @nxgt/janus-webhooks

## 0.19.10

### Patch Changes

- [#1249](https://github.com/softistx/janus/pull/1249) [`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations now resolve under `"moduleResolution": "nodenext"` (and
  `"node16"`) as well as `"bundler"`: their relative imports carry the `.js` Node
  needs. Declaration maps (`.d.ts.map`) no longer ship. The API does not change,
  and there is nothing to adapt.
  
  `@softistx/mail` and `@softistx/telemetry` do not yet ship declarations that
  resolve under `nodenext`: with `janus-mail` or `janus-telemetry`, keep
  `bundler` if `skipLibCheck` is off.
- Updated dependencies [[`f72f1ea`](https://github.com/softistx/janus/commit/f72f1eacc6f5171f8e8166fd4159fb3d41e55c5d)]:
  - @softistx/janus@0.102.1

## 0.19.9

### Patch Changes

- Updated dependencies [[`7826cf6`](https://github.com/softistx/janus/commit/7826cf6131936746538ae9ee5356f84627a420b6)]:
  - @softistx/janus@0.102.0

## 0.19.8

### Patch Changes

- Updated dependencies [[`6337a68`](https://github.com/softistx/janus/commit/6337a68c1ef81392be40f30f8d73f2c866ebe275)]:
  - @softistx/janus@0.101.0

## 0.19.7

### Patch Changes

- Updated dependencies [[`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4), [`c21041b`](https://github.com/softistx/janus/commit/c21041b5fd4f89cefd81d4e20ead7445d014658f), [`c8db68c`](https://github.com/softistx/janus/commit/c8db68ca729915f66b2f717d351156c722da68c4)]:
  - @softistx/janus@0.100.0

## 0.19.6

### Patch Changes

- Updated dependencies [[`d1098c5`](https://github.com/softistx/janus/commit/d1098c5b860144048da22348c8c6418471589cbe)]:
  - @softistx/janus@0.99.0

## 0.19.5

### Patch Changes

- Updated dependencies [[`7ec09fd`](https://github.com/softistx/janus/commit/7ec09fdf2c5185b3bead8cd39e62e6cccb92ab0b)]:
  - @softistx/janus@0.98.0

## 0.19.4

### Patch Changes

- Updated dependencies [[`74f98cf`](https://github.com/softistx/janus/commit/74f98cf79fdb520f63a059da512f4925d441dcbb)]:
  - @softistx/janus@0.97.0

## 0.19.3

### Patch Changes

- Updated dependencies [[`90870e6`](https://github.com/softistx/janus/commit/90870e6d47f9334ce27c5b7c407602d53cb65c07)]:
  - @softistx/janus@0.96.0

## 0.19.2

### Patch Changes

- Updated dependencies [[`29e44f7`](https://github.com/softistx/janus/commit/29e44f71f553cc20abad0dbe3f220f59b444972c)]:
  - @softistx/janus@0.95.0

## 0.19.1

### Patch Changes

- Updated dependencies [[`5fca848`](https://github.com/softistx/janus/commit/5fca848ff32dddf86d5114b60994505676399d0d)]:
  - @softistx/janus@0.94.0

## 0.19.0

### Minor Changes

- [#1177](https://github.com/softistx/janus/pull/1177) [`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `copyCredentials({ from, to, take })`, an operator step that copies one user's password hash, TOTP seed (opened with the source's keys and sealed again for the target user), passkeys (with their `rpId` and `userHandle`) and social links onto a user of another janus instance, for an account merge. Both users must have proved their e-mail and phone number (`source-unproved`, `target-unproved`), a source with a second factor cannot give its password or links to a target without one (`second-factor-required`), and the two sides must be two instances (`same-instance`). Everything the plan can reach is validated before the first write; a target's own password or second factor is never overwritten; a passkey id another target user holds is left to them (`passkeys.held`) and one the target holds with another key is `conflicts`; a social subject another target user holds is refused; re-running skips what the target holds. Every refusal is a `CopyCredentialsRefusal` with a `reason` and `afterWrite`; `afterWrite` and `copiedBeforeFailure(error)` say what stayed on the target when a run stopped; a failed withdrawal rides on the original error's `cause` as `AggregateError([prior, ...failures])` (`prior` only when the error already had a cause), and a link or passkey failing or held mid-step withdraws what the step already inserted. Recovery codes cannot be copied, so the report says `recoveryCodesReset`. A run that copied something emits `user.credentialsCopied` (the report in the process only), and one that stopped with part of it written emits it with `partial: true`; `@softistx/janus-webhooks` knows the new type.

### Patch Changes

- Updated dependencies [[`73fd292`](https://github.com/softistx/janus/commit/73fd29213c5ec8366a2be61be78f94ebf54ba590)]:
  - @softistx/janus@0.93.0

## 0.18.9

### Patch Changes

- Updated dependencies [[`398b5a1`](https://github.com/softistx/janus/commit/398b5a1c5091f34be5b6beca8910e500260a9ee6)]:
  - @softistx/janus@0.92.0

## 0.18.8

### Patch Changes

- Updated dependencies [[`5b47c71`](https://github.com/softistx/janus/commit/5b47c7108c65775256178c22e9d3b08033bb2968)]:
  - @softistx/janus@0.91.0

## 0.18.7

### Patch Changes

- Updated dependencies [[`b834a9f`](https://github.com/softistx/janus/commit/b834a9f76d7e7dc406b0c363ad18aa9ce0ae481a)]:
  - @softistx/janus@0.90.0

## 0.18.6

### Patch Changes

- [#1132](https://github.com/softistx/janus/pull/1132) [`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Publish on npmjs with public access: no token or scope mapping is needed to install. The published tarballs no longer carry the declaration files of the conformance fixtures.
- Updated dependencies [[`52caf6a`](https://github.com/softistx/janus/commit/52caf6a862257258d7bd184eaf40dd8c982b0549)]:
  - @softistx/janus@0.89.3

## 0.18.5

### Patch Changes

- Updated dependencies [[`55e35a3`](https://github.com/softistx/janus/commit/55e35a3acdac04142a0892775adf6fadbe90894e)]:
  - @softistx/janus@0.89.0

## 0.18.4

### Patch Changes

- Updated dependencies [[`3c3a6a8`](https://github.com/softistx/janus/commit/3c3a6a8760f7f46293a28bd19dce4f41201c0b28)]:
  - @softistx/janus@0.88.0

## 0.18.3

### Patch Changes

- Updated dependencies [[`a729972`](https://github.com/softistx/janus/commit/a729972295c2a399ddade144c9ef16da89fbf82b)]:
  - @softistx/janus@0.87.0

## 0.18.2

### Patch Changes

- Updated dependencies [[`314f05c`](https://github.com/softistx/janus/commit/314f05cdddd0365c8469d488bbd0f6767d60a5e8)]:
  - @softistx/janus@0.86.0

## 0.18.1

### Patch Changes

- Updated dependencies [[`850d308`](https://github.com/softistx/janus/commit/850d308eb6c1ca3843321b53b2ee3a2743decd8b)]:
  - @softistx/janus@0.85.0

## 0.18.0

### Minor Changes

- [#1079](https://github.com/softistx/janus/pull/1079) [`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - user.phoneChanged is a known event type, posted without formerPhone.

### Patch Changes

- Updated dependencies [[`6865ebb`](https://github.com/softistx/janus/commit/6865ebb0cbbd7145a25cac65b21016507b2a4f6a)]:
  - @softistx/janus@0.84.0

## 0.17.1

### Patch Changes

- Updated dependencies [[`0ed8529`](https://github.com/softistx/janus/commit/0ed852953504bfda356aa6af17ad30279ce32188)]:
  - @softistx/janus@0.83.0

## 0.17.0

### Minor Changes

- [#1064](https://github.com/softistx/janus/pull/1064) [`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Know the codes sent to a phone ([#1063](https://github.com/softistx/janus/issues/1063)). `@softistx/janus-webhooks` signs and verifies the new `user.phoneVerified` event, and `@softistx/janus-webhooks-redis` reads it back from its queue. `@softistx/janus-telemetry` traces `phoneCode.request`, `prepare` and `confirm`: a `janus.phoneCode.sent` event with the user, `janus.signIn.phoneCode` on the sign-in and its refusals, and `janus.mail.throttled` past the per-number limit — never the number, the code or the challenge.
  
  `@softistx/janus-telemetry` counts the new `PHONE_CHANGE_NEEDS_PROOF` among the refusals, never the failures: a span refused with it stays ok.

### Patch Changes

- Updated dependencies [[`a0060a8`](https://github.com/softistx/janus/commit/a0060a826801f09c29166e7d84f9d0f282520f0a)]:
  - @softistx/janus@0.82.0

## 0.16.1

### Patch Changes

- Updated dependencies [[`85d4a44`](https://github.com/softistx/janus/commit/85d4a4466a67c3368acced541af9113d0d4fbc8e)]:
  - @softistx/janus@0.81.0

## 0.16.0

### Minor Changes

- [#999](https://github.com/softistx/nxgt-janus/pull/999) [`ee39b8e`](https://github.com/softistx/nxgt-janus/commit/ee39b8eeb1bb46fd5b1da080778a1663684dcbe4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add an insert-only mode, `webhooks({ queue, deliver: false })`, for an API process whose deliveries a separate worker sends: the listener inserts into the queue and starts no pump, poll, sweeper or timer; a worker process passes the same `queue` and endpoints and leaves `deliver` out. Add `listener.redeliver(event, endpointId)`: it puts a stored event back in the queue for one endpoint, due now, keeping its id (the `webhook-id`), and answers `true` when it added a delivery or `false` when one for that event and endpoint still waits; an unknown or disabled endpoint, a call after `close()` and a call without a `queue` are a `TypeError`. The queues guide now shows a guarded `fetch` (SSRF protection with DNS pinning) passed as `fetch`. [#965](https://github.com/softistx/nxgt-janus/issues/965)

## 0.15.1

### Patch Changes

- Updated dependencies [[`2b0dbe9`](https://github.com/softistx/nxgt-janus/commit/2b0dbe96c81b1f88e74588a84e65c45b3d9577fb)]:
  - @softistx/janus@0.80.0

## 0.15.0

### Minor Changes

- [#982](https://github.com/softistx/nxgt-janus/pull/982) [`6b2e298`](https://github.com/softistx/nxgt-janus/commit/6b2e2982b3a3cfc9e3a33d7632b203d4b13e1c99) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A queue takes limits, so one endpoint — or one owner of several — neither holds every request in flight nor fills the queue: `createMemoryWebhookQueue({ maxInFlight, maxPending, groupOf, onRefused })` and `createRedisWebhookQueue(redis, { … })`. `maxInFlight` caps the deliveries of one endpoint claimed at once, across every process; `maxPending` caps what the queue holds for it, and an insert past it is refused — not queued, reported to `onRefused` or as a `JANUS_WEBHOOK_REFUSED` warning (an `onRefused` that throws is a `JANUS_WEBHOOK_REPORT_FAILED` warning); `groupOf` counts both per group of endpoints. All are optional, and a queue given none inserts as before.
  
  Fixed: with `endpoints` a function, a claim did not start from a rotating endpoint as the guide said — the Redis queue drained the endpoint whose id sorts first. Each such claim now starts after the endpoint the last one began with (the Redis queue keeps it in `<prefix>cursor`). A queue built with `maxInFlight` says so through the new optional `capsInFlight` property of the port, and only then does the pump claim again when a request ends after a claim that answered fewer deliveries than it asked for, so a capped endpoint's next delivery does not wait for the poll; a queue without the cap is claimed exactly as before.
  
  For a queue adapter: `WebhookQueueLimits`, `RefusedDelivery`, `CheckedWebhookQueueLimits` and `readWebhookQueueLimits()` are exported, and `@softistx/janus-webhooks/conformance` gains the opt-in `describeWebhookQueueLimits()`, `runWebhookQueueLimitCase()` and `webhookQueueLimitCases`; the `WebhookQueue` port gains only the optional `capsInFlight`, its six methods and `describeWebhookQueues()` are unchanged. Upgrade every process sharing a Redis queue before passing a cap.
  
  Upgrade note (Redis ACL): a user restricted by ACL needs new commands only where the configuration uses them. A queue with no limits and a static `endpoints` list needs none. `GET` and `SET` (key `<prefix>cursor`) are needed once an orphan claim finds endpoints it does not know: always with `endpoints` as a function, and with a static list only after an endpoint was removed while it still had deliveries. `ZREMRANGEBYSCORE` (key `<prefix>leased:<endpoint>`) is needed with `maxInFlight`, `HDEL` (keys `<prefix>groups`, `<prefix>members:<group>`) with `groupOf`. Grant them before the upgrade.

### Patch Changes

- Updated dependencies [[`4fb5bcf`](https://github.com/softistx/nxgt-janus/commit/4fb5bcfb214d04e3c19abc7c28b5fb67ca29bf5d)]:
  - @softistx/janus@0.79.0

## 0.14.0

### Minor Changes

- [#968](https://github.com/softistx/nxgt-janus/pull/968) [`3307d9b`](https://github.com/softistx/nxgt-janus/commit/3307d9b3f9590cca5fe1b91810fe624ef40335b1) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `verifyStandardWebhook({ secrets, headers, body, toleranceMs?, now? })`, the receiving side for any Standard Webhooks sender: `whsec_` secrets (several, for a rotation), `v1` signatures, a constant-time compare and a replay window. It answers `{ id, timestamp, payload }`, or `null`.

### Patch Changes

- Updated dependencies [[`d28753d`](https://github.com/softistx/nxgt-janus/commit/d28753ddf3def371d68e660b06e0f88c52f147c3), [`84c83a9`](https://github.com/softistx/nxgt-janus/commit/84c83a9f1c169584b378ec62ba26331911ca0306)]:
  - @softistx/janus@0.78.0

## 0.13.8

### Patch Changes

- Updated dependencies [[`43fea1d`](https://github.com/softistx/nxgt-janus/commit/43fea1d89aee68d530ec6dcfbca467f43111e8aa)]:
  - @softistx/janus@0.77.0

## 0.13.7

### Patch Changes

- Updated dependencies [[`6c8f694`](https://github.com/softistx/nxgt-janus/commit/6c8f694068c68f763329089fb7b35f5a506da395), [`4729f1c`](https://github.com/softistx/nxgt-janus/commit/4729f1c5e7ad4844c10dfd4564cbfbf3fe1d96e7)]:
  - @softistx/janus@0.76.0

## 0.13.6

### Patch Changes

- Updated dependencies [[`49dcac4`](https://github.com/softistx/nxgt-janus/commit/49dcac49cdb8bfb3202f7390faf7e763bc927765), [`894273f`](https://github.com/softistx/nxgt-janus/commit/894273ff1f6883a2e75531146eeb1ed147fee420)]:
  - @softistx/janus@0.75.0

## 0.13.5

### Patch Changes

- Updated dependencies [[`554b1de`](https://github.com/softistx/nxgt-janus/commit/554b1de85689324f39aeb35929ea080fe82016e7)]:
  - @softistx/janus@0.74.0

## 0.13.4

### Patch Changes

- [#935](https://github.com/softistx/nxgt-janus/pull/935) [`d116dec`](https://github.com/softistx/nxgt-janus/commit/d116decfbb9d431e459e008cca9a8cc6add09ae6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish to registry.npmjs.org, public; README install section
- Updated dependencies [[`22938c0`](https://github.com/softistx/nxgt-janus/commit/22938c0fdcbe3e90c6f8e8ae5e8efa4d38e970fd)]:
  - @softistx/janus@0.73.1

## 0.13.3

### Patch Changes

- Updated dependencies [[`c08989d`](https://github.com/softistx/nxgt-janus/commit/c08989dc80995a42b037c17f5273c29970370b6a)]:
  - @softistx/janus@0.73.0

## 0.13.2

### Patch Changes

- Updated dependencies [[`484100e`](https://github.com/softistx/nxgt-janus/commit/484100eb5b6fd10fc3b7f3278caf9bdf6bf2072b)]:
  - @softistx/janus@0.72.0

## 0.13.1

### Patch Changes

- Updated dependencies [[`ff9d162`](https://github.com/softistx/nxgt-janus/commit/ff9d162c77b0be6c6703a0ea6d3c156f54692782)]:
  - @softistx/janus@0.71.0

## 0.13.0

### Minor Changes

- [#900](https://github.com/softistx/nxgt-janus/pull/900) [`2a762b5`](https://github.com/softistx/nxgt-janus/commit/2a762b59608d2fcb0cb7556c22b946f2205c3ce4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Webhooks for events of any type, endpoints resolved per event, and an `onAttempt` hook. Fixes [#893](https://github.com/softistx/nxgt-janus/issues/893).
  
  - `webhooks<WebhookEvent>()` sends `{ id, type, occurredAt, data }` events of any type, posted as `{ type, timestamp, data }` with the event id as `webhook-id`. The type parameter defaults to `UserEvent`, so existing code is unchanged. An endpoint's `types` may name any event type.
  - `endpoints` may be a function `(event) => endpoints`, called when the event is sent and again at each attempt, so one queue serves many tenants and a rotated secret or a `disabled` endpoint is honoured by a retry. A delivery whose endpoint is gone or disabled is given up as `endpointRemoved`.
  - `onAttempt({ event, url, endpoint, attempt, status, error, durationMs, delivered, willRetry })` runs after each request; a hook that throws changes nothing.
  - `janus-webhooks-redis` stores the data of a generic event, and its `prefix` option lets several applications share one Redis. The queue port and its conformance suite (a new `queue.genericEvent` case) carry the generic event shape.
  - Two small widenings to know: an endpoint's `types` is no longer checked against the user event types (any non-empty names are accepted, so a typo in a user event type is not refused at wiring), and `QueuedDelivery.event` is now `SendableEvent` (a `UserEvent` or a `WebhookEvent`), so code reading `.event.userId` from `claimDeliveries` narrows first.

### Patch Changes

- Updated dependencies [[`fc6a247`](https://github.com/softistx/nxgt-janus/commit/fc6a24794c31ad9037ce8996d1eb6e17d7e52218)]:
  - @softistx/janus@0.70.0

## 0.12.10

### Patch Changes

- Updated dependencies [[`66fcbe0`](https://github.com/softistx/nxgt-janus/commit/66fcbe0600adb3dbb3715a0a17ec89fa657f7936), [`9dbdfd5`](https://github.com/softistx/nxgt-janus/commit/9dbdfd588b80ec5c2d6172284cc6551ec617dfb0)]:
  - @softistx/janus@0.69.0

## 0.12.9

### Patch Changes

- Updated dependencies [[`d521348`](https://github.com/softistx/nxgt-janus/commit/d521348143c93d2dea80dc115adfb640baf5278a)]:
  - @softistx/janus@0.68.0

## 0.12.8

### Patch Changes

- Updated dependencies [[`3cd8a84`](https://github.com/softistx/nxgt-janus/commit/3cd8a8462932b8a4015886bcb54c9289b74bc62e)]:
  - @softistx/janus@0.67.0

## 0.12.7

### Patch Changes

- Updated dependencies [[`32d6288`](https://github.com/softistx/nxgt-janus/commit/32d6288c7538d9716d630f66fb84e63ce8dea046)]:
  - @softistx/janus@0.66.0

## 0.12.6

### Patch Changes

- Updated dependencies [[`8df5702`](https://github.com/softistx/nxgt-janus/commit/8df570286ff6b872b447cd623da576f9e423c409)]:
  - @softistx/janus@0.65.0

## 0.12.5

### Patch Changes

- [#779](https://github.com/softistx/nxgt-janus/pull/779) [`97acd77`](https://github.com/softistx/nxgt-janus/commit/97acd77293a600aee438bc57cc819b265180ea60) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Declarations are now emitted by TypeScript 7.

## 0.12.4

### Patch Changes

- Updated dependencies [[`a7722d0`](https://github.com/softistx/nxgt-janus/commit/a7722d0c785e9f3f8cff4fa6d3549ad3d893f1b8)]:
  - @softistx/janus@0.64.0

## 0.12.3

### Patch Changes

- Updated dependencies [[`6c44e3c`](https://github.com/softistx/nxgt-janus/commit/6c44e3cbc6eac7e3b34a157db92cf229e578372c)]:
  - @softistx/janus@0.63.0

## 0.12.2

### Patch Changes

- Updated dependencies [[`65505b7`](https://github.com/softistx/nxgt-janus/commit/65505b7a1d060365bb970d0114893c2989f71539)]:
  - @softistx/janus@0.62.0

## 0.12.1

### Patch Changes

- [#759](https://github.com/softistx/nxgt-janus/pull/759) [`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Install from npm.softistx.com; published to npm.softistx.com and GitHub Packages.
- Updated dependencies [[`1aae910`](https://github.com/softistx/nxgt-janus/commit/1aae910c799057c2eddf0740cdf883facdb53659)]:
  - @softistx/janus@0.61.1

## 0.12.0

### Minor Changes

- [#744](https://github.com/softistx/nxgt-janus/pull/744) [`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Posts `user.apiKeyCreated` and `user.apiKeyRevoked`, which `types`, `verifyWebhook` and the queue conformance cases now know. The body is the user alone, as for every event without a provider: `count` stays in the process. A receiver on an older version refuses both types: give its endpoint the `types` it knows until it is upgraded.

### Patch Changes

- Updated dependencies [[`bf857ba`](https://github.com/softistx/nxgt-janus/commit/bf857ba7e89d42553d095c16f3c46743e3dd597f)]:
  - @softistx/janus@0.61.0

## 0.11.18

### Patch Changes

- Updated dependencies [[`7b318e2`](https://github.com/softistx/nxgt-janus/commit/7b318e2aa685e147cf2b03fc23b7a5e9ea0077f7), [`6b0e8d1`](https://github.com/softistx/nxgt-janus/commit/6b0e8d1437134794e053b6297f68e344f8c85e62)]:
  - @softistx/janus@0.60.0

## 0.11.17

### Patch Changes

- Updated dependencies [[`6526e13`](https://github.com/softistx/nxgt-janus/commit/6526e135ca4983c0e4eeffba8b3ad61a49bd86f2), [`75c2914`](https://github.com/softistx/nxgt-janus/commit/75c2914b4385713063ccbe46d2281428277205b2), [`0f3f0e5`](https://github.com/softistx/nxgt-janus/commit/0f3f0e5816dc7dfce8d148f0dfaeced5f32b8160)]:
  - @softistx/janus@0.59.0

## 0.11.16

### Patch Changes

- Updated dependencies [[`3cc1970`](https://github.com/softistx/nxgt-janus/commit/3cc1970c3c02644557b4c905e324d644aa0df61c)]:
  - @softistx/janus@0.58.0

## 0.11.15

### Patch Changes

- Updated dependencies [[`8422bd9`](https://github.com/softistx/nxgt-janus/commit/8422bd907dc35632bce7486dff8a204ba9296f05), [`c9fb89d`](https://github.com/softistx/nxgt-janus/commit/c9fb89d84a185790f674acc676558d6d1aa2150a)]:
  - @softistx/janus@0.57.0

## 0.11.14

### Patch Changes

- Updated dependencies [[`75c2628`](https://github.com/softistx/nxgt-janus/commit/75c2628a9a00706f857c2b49ab8f22d9bbd24bcf)]:
  - @softistx/janus@0.56.0

## 0.11.13

### Patch Changes

- Updated dependencies [[`6d88c18`](https://github.com/softistx/nxgt-janus/commit/6d88c18990daf2763cd7bfa48a39c8f7ba25f063)]:
  - @softistx/janus@0.55.0

## 0.11.12

### Patch Changes

- Updated dependencies [[`d0f2604`](https://github.com/softistx/nxgt-janus/commit/d0f2604bb71e947bc0612d65a8ed78217c35b74a), [`ef5450e`](https://github.com/softistx/nxgt-janus/commit/ef5450eb52ffa159540379cdfb152ab3e775f57a)]:
  - @softistx/janus@0.54.0

## 0.11.11

### Patch Changes

- Updated dependencies [[`2e43c66`](https://github.com/softistx/nxgt-janus/commit/2e43c66891cbfe6564183c794ec205168e78281b), [`7332dcf`](https://github.com/softistx/nxgt-janus/commit/7332dcf89946f18a7ba6b8cdbfd6cb18d650b28b)]:
  - @softistx/janus@0.53.0

## 0.11.10

### Patch Changes

- Updated dependencies [[`855ea05`](https://github.com/softistx/nxgt-janus/commit/855ea05e434c2361b21b986c88ab779e6375832d)]:
  - @softistx/janus@0.52.0

## 0.11.9

### Patch Changes

- Updated dependencies [[`43e80ce`](https://github.com/softistx/nxgt-janus/commit/43e80cedb75be2b57ff2b0e22393bf762eeb09eb)]:
  - @softistx/janus@0.51.0

## 0.11.8

### Patch Changes

- Updated dependencies [[`4d06e5e`](https://github.com/softistx/nxgt-janus/commit/4d06e5e12ec15bc59d7e99b4020593f88dd27ffc)]:
  - @softistx/janus@0.50.0

## 0.11.7

### Patch Changes

- Updated dependencies [[`5f9a34e`](https://github.com/softistx/nxgt-janus/commit/5f9a34e158696a4012272823bb5b981ee26fd268)]:
  - @softistx/janus@0.49.0

## 0.11.6

### Patch Changes

- Updated dependencies [[`55f2f3f`](https://github.com/softistx/nxgt-janus/commit/55f2f3f2a589cf11b25d6af7275e8cee231ea481), [`9570691`](https://github.com/softistx/nxgt-janus/commit/9570691233cf68b3fb986ae52692b7473f5a4ad7)]:
  - @softistx/janus@0.48.0

## 0.11.5

### Patch Changes

- Updated dependencies [[`37df454`](https://github.com/softistx/nxgt-janus/commit/37df454839b3ffb2c35a26e32189720ade4be775), [`2bf2fcb`](https://github.com/softistx/nxgt-janus/commit/2bf2fcbd557caab29ccc716b0efc295e7901a915), [`8e176af`](https://github.com/softistx/nxgt-janus/commit/8e176af2be6e5899efeaff59ba049c81187af9d8), [`6b2b94c`](https://github.com/softistx/nxgt-janus/commit/6b2b94cc4192b875aac437233d5bba05c2eb066e)]:
  - @softistx/janus@0.47.0

## 0.11.4

### Patch Changes

- Updated dependencies [[`fd9bd79`](https://github.com/softistx/nxgt-janus/commit/fd9bd79b0ae1e640d5141bc57e46d57faaea995d)]:
  - @softistx/janus@0.46.0

## 0.11.3

### Patch Changes

- Updated dependencies [[`61fea02`](https://github.com/softistx/nxgt-janus/commit/61fea02ea3be04ac9c163ff5d11a27b1f95fb629), [`97b157d`](https://github.com/softistx/nxgt-janus/commit/97b157d6f6971da03bfb65c4b80bc9668f7eec51)]:
  - @softistx/janus@0.45.0

## 0.11.2

### Patch Changes

- Updated dependencies [[`fd7e81e`](https://github.com/softistx/nxgt-janus/commit/fd7e81e365752293e303f72db0501c0d56b3a9a6), [`c4a0c2d`](https://github.com/softistx/nxgt-janus/commit/c4a0c2dd3182a0e703ec8b191eb9f682b3b1f7af)]:
  - @softistx/janus@0.44.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`029d3d4`](https://github.com/softistx/nxgt-janus/commit/029d3d4848a603f43afedc3321c25557dcdecd04), [`226ea08`](https://github.com/softistx/nxgt-janus/commit/226ea08337a823386492a6f7d9f3fab209d6176d), [`a6ab575`](https://github.com/softistx/nxgt-janus/commit/a6ab5752b373b1f2b300b0142f5161ceaa1fadd6)]:
  - @softistx/janus@0.43.0

## 0.11.0

### Minor Changes

- [#435](https://github.com/softistx/nxgt-janus/pull/435) [`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the two passkey events, `user.passkeyAdded` and `user.passkeyRemoved`: `webhooks({ types })` and `verifyWebhook` take them (the body carries the user by id, like every event but the social ones), `janus-webhooks-redis` replays them, and `janus-telemetry` classes `PASSKEY_INVALID`, `PASSKEY_TAKEN` and `PASSKEY_LIMIT` as refusals.

- [#436](https://github.com/softistx/nxgt-janus/pull/436) [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the new passkey event, `user.passkeyCloneSuspected`: `webhooks({ types })` and `verifyWebhook` take it (the body carries the user by id; the `passkey` stays in the process), and `janus-webhooks-redis` replays it.

### Patch Changes

- Updated dependencies [[`519f5a7`](https://github.com/softistx/nxgt-janus/commit/519f5a74d99604830a7b7b5a8c5f596f50ee3946), [`79654ce`](https://github.com/softistx/nxgt-janus/commit/79654ce888d6ce6974d078055c69b476550d1753), [`a1d3caf`](https://github.com/softistx/nxgt-janus/commit/a1d3caf90f182772792e0a0450739beaf68db5d0), [`f61b81a`](https://github.com/softistx/nxgt-janus/commit/f61b81aa10d32c0a5667b75757249338a2a68183)]:
  - @softistx/janus@0.42.0

## 0.10.4

### Patch Changes

- Updated dependencies [[`2c7cd4b`](https://github.com/softistx/nxgt-janus/commit/2c7cd4bda7b6450788edfe63b40adc22992eeaf9)]:
  - @softistx/janus@0.41.0

## 0.10.3

### Patch Changes

- Updated dependencies [[`4ad42ff`](https://github.com/softistx/nxgt-janus/commit/4ad42ffdc21b84b0a27254eef8d3e07ce0ef3233)]:
  - @softistx/janus@0.40.0

## 0.10.2

### Patch Changes

- Updated dependencies [[`a123440`](https://github.com/softistx/nxgt-janus/commit/a123440b05f742b3ac56dbc20c07a8f62cef8a1f)]:
  - @softistx/janus@0.39.0

## 0.10.1

### Patch Changes

- [#384](https://github.com/softistx/nxgt-janus/pull/384) [`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs and types tests name the `@softistx/*` packages (mongo, redis, drizzle, telemetry, mail and its transports) in place of the `@nxgt/*` ones they moved from. No code change.
- Updated dependencies [[`bc217b5`](https://github.com/softistx/nxgt-janus/commit/bc217b58b10f10df63a2a757ae2ceddbb2f4d1fd)]:
  - @softistx/janus@0.38.1

## 0.10.0

### Minor Changes

- [#372](https://github.com/softistx/nxgt-janus/pull/372) [`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept the `user.socialLinked` and `user.socialUnlinked` events (15 types) and post them with their `provider` (`data.provider`, your name for the provider), read back by `verifyWebhook` as `event.provider`. Never the provider's account id or e-mail. A queue adapter must keep `provider` on these two events: the conformance suite gains a `queue.provider` case.

### Patch Changes

- Updated dependencies [[`e6431dc`](https://github.com/softistx/nxgt-janus/commit/e6431dc3ac7a161db229badedefb984047fb3944), [`30d0805`](https://github.com/softistx/nxgt-janus/commit/30d080504ba4248849ec5c1e0096625db7a04459)]:
  - @softistx/janus@0.38.0

## 0.9.0

### Minor Changes

- [#367](https://github.com/softistx/nxgt-janus/pull/367) [`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Renamed from its @nxgt/ name; published to GitHub Packages (private).

### Patch Changes

- Updated dependencies [[`6579fdd`](https://github.com/softistx/nxgt-janus/commit/6579fdd2770beb77682e0b01f5850b69ec459f7c)]:
  - @softistx/janus@0.37.0

## 0.8.7

### Patch Changes

- Updated dependencies [[`f66234a`](https://github.com/softistx/nxgt-janus/commit/f66234a6d91a61d5fc08150d9b2fa24bc210885a), [`435a5ba`](https://github.com/softistx/nxgt-janus/commit/435a5ba6e076ccd9889f8480b67d40a192860b30), [`dc9854b`](https://github.com/softistx/nxgt-janus/commit/dc9854b70d3eb8277ccae5f7888261e521619bb5), [`1eea0ed`](https://github.com/softistx/nxgt-janus/commit/1eea0edf2f8234de7953db37c3f83a97ce101671)]:
  - @nxgt/janus@0.36.0

## 0.8.6

### Patch Changes

- Updated dependencies [[`c4f25d3`](https://github.com/softistx/nxgt-janus/commit/c4f25d32bbf0687d948682d5d30dcbb4f22a1221)]:
  - @nxgt/janus@0.35.0

## 0.8.5

### Patch Changes

- Updated dependencies [[`9981a1a`](https://github.com/softistx/nxgt-janus/commit/9981a1a52af54eb5ac9e09d88367bccba7a7e118)]:
  - @nxgt/janus@0.34.0

## 0.8.4

### Patch Changes

- Updated dependencies [[`082162c`](https://github.com/softistx/nxgt-janus/commit/082162c2446a5930db18696b5c9e5183a3749846)]:
  - @nxgt/janus@0.33.0

## 0.8.3

### Patch Changes

- Updated dependencies [[`37f7928`](https://github.com/softistx/nxgt-janus/commit/37f79283a83abdd483e2e8b23e6211d1c3a17d6b)]:
  - @nxgt/janus@0.32.0

## 0.8.2

### Patch Changes

- Updated dependencies [[`4399268`](https://github.com/softistx/nxgt-janus/commit/43992681462f21aa54f26016e68dd955cbefe06e)]:
  - @nxgt/janus@0.31.0

## 0.8.1

### Patch Changes

- Updated dependencies [[`689e0ce`](https://github.com/softistx/nxgt-janus/commit/689e0ce3ab57d3dfc3a9e0f08dd6aad8ebdf44f6)]:
  - @nxgt/janus@0.30.0

## 0.8.0

### Minor Changes

- [#258](https://github.com/softistx/nxgt-janus/pull/258) [`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Write a user's avatar: `auth.<type>.avatar.set(user, { id }, { ifVersion? })` and `avatar.remove(user, { ifVersion? })` (on the root, `auth.avatar.set`, with several user types, finding the type from the user's record). Janus stores only the id your application chose; upload the image to your own storage first, under a fresh id such as `crypto.randomUUID()`, then call `set`. The user comes back with `user.avatar`.
  
  - `set` refuses an id that is not a non-empty string of at most 512 characters that every store can keep, with the new `AVATAR_ID_INVALID` (400, `AvatarIdInvalidError`), before reading anything. Setting the id the user already has, or removing an absent avatar, writes and sends nothing.
  - Two new user events, `user.avatarChanged` and `user.avatarRemoved`, carry `formerAvatarId`: the id of the image the write let go, which is how your listener deletes it from storage. `UserEventType` gains both, so a `switch` on `event.type` that was exhaustive needs two cases. `formerAvatarId` stays in the process that wrote the event, as `formerEmail` does.
  - `avatar` can no longer name a user type (a compile error, and a `TypeError` for a JavaScript caller).
  - These are server-side methods with no access or freshness check, like `update`: whether a request may change an avatar is the application's to decide.
  
  **`@nxgt/janus-webhooks`** and **`@nxgt/janus-webhooks-redis`** accept the two new event types (`webhooks({ endpoints })` posts them to endpoints whose `types` include them, all of them when `types` is absent, and a queue reads them back). **Upgrade every receiver's `@nxgt/janus-webhooks` before the sender**: an older `verifyWebhook` answers `null` for a type it does not know, and a 0.5.x queue process fails a claim of one with `STORE_FAILED`. Give an endpoint the `types` it knows until then.
  
  **`@nxgt/janus-telemetry`** writes `janus.avatar.set` and `janus.avatar.removed` with the `user.id` and `janus.user.type` (the root form's too), never the avatar id.
  
  **`@nxgt/janus-hono`** only recognises the new `AVATAR_ID_INVALID` code in its tests and docs: it answers 400 `{ code }`.

### Patch Changes

- Updated dependencies [[`a88acf0`](https://github.com/softistx/nxgt-janus/commit/a88acf0f4e364f413a2b3ad0ae1d11494ffb0241), [`a953d84`](https://github.com/softistx/nxgt-janus/commit/a953d845ff61140be80af7fd3eb805876f1e1b38)]:
  - @nxgt/janus@0.29.0

## 0.7.12

### Patch Changes

- Updated dependencies [[`ba8ac81`](https://github.com/softistx/nxgt-janus/commit/ba8ac81c6f8149b0063541172c994ed5e5990b91)]:
  - @nxgt/janus@0.28.0

## 0.7.11

### Patch Changes

- Updated dependencies [[`9783db4`](https://github.com/softistx/nxgt-janus/commit/9783db4f9f68585f45821ce7013aa65d4c4ab5dc)]:
  - @nxgt/janus@0.27.0

## 0.7.10

### Patch Changes

- Updated dependencies [[`1795b95`](https://github.com/softistx/nxgt-janus/commit/1795b952cc3070c72034ca8aedb7457c45888fde)]:
  - @nxgt/janus@0.26.0

## 0.7.9

### Patch Changes

- Updated dependencies [[`edabeb3`](https://github.com/softistx/nxgt-janus/commit/edabeb310e1e944c0f555979d5f119302f35618b)]:
  - @nxgt/janus@0.25.0

## 0.7.8

### Patch Changes

- Updated dependencies [[`7e3bfc8`](https://github.com/softistx/nxgt-janus/commit/7e3bfc837dc8586a41f7630dc98fd48ee199622f), [`04f378c`](https://github.com/softistx/nxgt-janus/commit/04f378c37a55d6b6c9609aab4394e749c6950be2), [`311c80d`](https://github.com/softistx/nxgt-janus/commit/311c80db5875e9e878dfff946b71deac6bf58b16)]:
  - @nxgt/janus@0.24.0

## 0.7.7

### Patch Changes

- Updated dependencies [[`349664c`](https://github.com/softistx/nxgt-janus/commit/349664c16b994a4957ad2e37580b67fd0f2cb22d), [`edbd4f3`](https://github.com/softistx/nxgt-janus/commit/edbd4f3b5a2faed9e2ee8a59ead8910b4b9031ff)]:
  - @nxgt/janus@0.23.0

## 0.7.6

### Patch Changes

- [#211](https://github.com/softistx/nxgt-janus/pull/211) [`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Accept TypeScript 7 as well as 6: the `typescript` peer is `^6.0.3 || ^7.0.0`. The packages use TypeScript for its type-level API only, and the type tests, including every compile-time refusal, pass under 7.0.2.
- Updated dependencies [[`01867bc`](https://github.com/softistx/nxgt-janus/commit/01867bc438ec82cdcf867ab755a2af72874346bc)]:
  - @nxgt/janus@0.22.1

## 0.7.5

### Patch Changes

- Updated dependencies [[`8d9256d`](https://github.com/softistx/nxgt-janus/commit/8d9256dc52bf0c4dd5d489cad37c469cdd7ba812)]:
  - @nxgt/janus@0.22.0

## 0.7.4

### Patch Changes

- Updated dependencies [[`d450195`](https://github.com/softistx/nxgt-janus/commit/d450195141da06ffb138dd74159ee2865bdd7369)]:
  - @nxgt/janus@0.21.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`e064597`](https://github.com/softistx/nxgt-janus/commit/e0645973a37b64ddd47aa4540fd195172888f9b6), [`9629708`](https://github.com/softistx/nxgt-janus/commit/962970815238b4e6684256c9e891b2e662d76b68)]:
  - @nxgt/janus@0.20.0

## 0.7.2

### Patch Changes

- [#202](https://github.com/softistx/nxgt-janus/pull/202) [`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3) Thanks [@SteveGT96](https://github.com/SteveGT96)! - **`findMany(ids)` on every user type: several users by id, in one query.** `auth.staff.findMany(ids: readonly string[]): Promise<User[]>` answers the users of that type **in the order the ids were given**, each once — a repeated id at its first place. An id `find` answers `null` for — malformed, unknown, or held by a user of another type — is **left out**, never an error, so the answer may be shorter than `ids`: match by `user.id`, never by position. An empty list answers `[]` without reaching the store; any length is read, 100 ids per query, one query after another. A failure is `STORE_FAILED`, never a shorter list; something other than an array is a bare `TypeError`. For a list of rows, where one `find` per row would fill the connection pool.
  
  `@nxgt/janus`: **the users store gains an optional method, `findUsers(ids)`**, the second optional capability after `sessions.deleteExpiredSessions`. It answers the users holding the ids, whatever their type, in any order, and leaves out an id nobody holds; the core calls it with 1 to 100 distinct, well-formed ids. **A store without it keeps working**: `findMany` reads with `findUser` instead, ten at a time. `StoreCapabilities` gains `findUsers`, and `janus()` refuses a `findUsers` that is present but not a function. The reference store implements it. `@nxgt/janus/conformance` gains `users.findUsers`, `users.findUsersNone` and `outage.findUsers`, skipped with their reason for a store that lacks the method; a case's `needs` may now name several things (`['faults', 'findUsers']`), and the new `CaseNeed` type names what it may hold. An adapter that reads `ConformanceCase.needs` as a single string should read it as one or a list. Three new compile-time refusals (155 in all).
  
  `@nxgt/janus-drizzle` and `@nxgt/janus-mongo` implement `users.findUsers` in one statement — `inArray` on the users' id, and `$in` on `_id`. `@nxgt/janus-webhooks`: its copy of the conformance suite's `describeSuite` reads a case needing several things, as `@nxgt/janus`'s does; no change to its suite.
- Updated dependencies [[`3a4ecaa`](https://github.com/softistx/nxgt-janus/commit/3a4ecaada09a5063c9c803bab383f9c8d2fcb5e3)]:
  - @nxgt/janus@0.19.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`62a838f`](https://github.com/softistx/nxgt-janus/commit/62a838fe2bbb25743c556c80e7c3bd4bc8a49232), [`9fd9e98`](https://github.com/softistx/nxgt-janus/commit/9fd9e987226994c551ae49b27277f52eba605f03)]:
  - @nxgt/janus@0.18.0

## 0.7.0

### Minor Changes

- [#181](https://github.com/softistx/nxgt-janus/pull/181) [`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Posts `user.newDeviceSignedIn`, janus 0.17's eleventh event type — without its `sessionId`, as `user.emailChanged` is posted without its `formerEmail`. `webhooks({ types })`, `verifyWebhook` and the conformance suite's queue case accept it.
  
  - **Breaking for a receiver built on 0.6.x: it refuses the new type. Upgrade receivers first**, then senders; or leave `user.newDeviceSignedIn` out of `webhooks({ types })` until every receiver is on 0.7.
  - **Breaking for an exhaustive `switch` over the posted event's `type`.**

### Patch Changes

- Updated dependencies [[`c0a91ca`](https://github.com/softistx/nxgt-janus/commit/c0a91ca63f7baf8285bc6a73f8cad50410531070)]:
  - @nxgt/janus@0.17.0

## 0.6.2

### Patch Changes

- Updated dependencies [[`530e301`](https://github.com/softistx/nxgt-janus/commit/530e301eaf523af0b4f1d637e1990564bde70489), [`fba19d4`](https://github.com/softistx/nxgt-janus/commit/fba19d47836fb4dfbe11df7e5a184284082ac061), [`819c954`](https://github.com/softistx/nxgt-janus/commit/819c95494bdefe372284ef25a630c3f601d7765a)]:
  - @nxgt/janus@0.16.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`c69356d`](https://github.com/softistx/nxgt-janus/commit/c69356da514446558f728ac45981aaecef88be1d), [`3468e6b`](https://github.com/softistx/nxgt-janus/commit/3468e6b1e010e2e50cb0e2e0cf299f469aadf906)]:
  - @nxgt/janus@0.15.0

## 0.6.0

### Minor Changes

- [#167](https://github.com/softistx/nxgt-janus/pull/167) [`1c91d8f`](https://github.com/softistx/nxgt-janus/commit/1c91d8f69893bac631e3240ec0b28911c7771ced) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The change events, from `@nxgt/janus` 0.14: `user.passwordChanged` and `user.emailChanged` are signed, posted and verified like the other eight. An endpoint's `types` may name them, and the Redis queue stores and reads them back. The messages that list the event types — `webhooks: an endpoint's types are user event types — …` and `webhooks: the listener takes a user event — …` — now list ten.
  
  **`user.emailChanged` is posted without its `formerEmail`.** `webhooks()` drops the address `@nxgt/janus` hands its listener before the queue, so no endpoint, queue — yours or the Redis one — or `onGivingUp` report ever holds it. Send the notice to the former address from the `janus({ events })` listener, beside `webhooks()`.
  
  **Upgrade the receiver before the sender.** A receiver's `verifyWebhook` before 0.6.0 answers `null` for the two new types, so their deliveries fail until they are given up. Until every receiver is upgraded, give its endpoint the `types` it knows. **Upgrade `@nxgt/janus-webhooks-redis` with `@nxgt/janus`, too**: a queue before 0.4.0 cannot read back a delivery of a new type, and the claims of that endpoint fail in its processes until they are upgraded.

### Patch Changes

- Updated dependencies [[`f171ae3`](https://github.com/softistx/nxgt-janus/commit/f171ae3abed8780e9cf61999daf48a3d2cd192ef), [`b3c2487`](https://github.com/softistx/nxgt-janus/commit/b3c248732df07bac2d5ca4e8d218092b491b7b10)]:
  - @nxgt/janus@0.14.0

## 0.5.3

### Patch Changes

- Updated dependencies [[`fac44ba`](https://github.com/softistx/nxgt-janus/commit/fac44baa935d90c451d05b942c8158606da2f1b2)]:
  - @nxgt/janus@0.13.0

## 0.5.2

### Patch Changes

- Updated dependencies [[`87852d5`](https://github.com/softistx/nxgt-janus/commit/87852d5652adcc9a980d9a5f700d27defadffcd7), [`1c7d59e`](https://github.com/softistx/nxgt-janus/commit/1c7d59eb7e74ee6e10c662af90fbd097a4132199)]:
  - @nxgt/janus@0.12.0

## 0.5.1

### Patch Changes

- Updated dependencies [[`9e4bbf5`](https://github.com/softistx/nxgt-janus/commit/9e4bbf53891d98be7291f2e7589a5451903bfa73)]:
  - @nxgt/janus@0.11.0

## 0.5.0

### Minor Changes

- [#146](https://github.com/softistx/nxgt-janus/pull/146) [`3ea9abc`](https://github.com/softistx/nxgt-janus/commit/3ea9abc62c076415b7a63cc8517dbd34fb43938d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The recovery codes' events, from `@nxgt/janus` 0.10: `user.recoveryCodesRegenerated` and `user.recoveryCodeUsed` are signed, posted and verified like the other six. An endpoint's `types` may name them, and the Redis queue stores and reads them back. The messages that list the event types — `webhooks: an endpoint's types are user event types — …` and `webhooks: the listener takes a user event — …` — now list eight.
  
  **Upgrade the receiver before the sender.** A receiver's `verifyWebhook` before 0.4.0 answers `null` for the two new types, so their deliveries fail until they are given up. Until every receiver is upgraded, give its endpoint the `types` it knows. **Upgrade `@nxgt/janus-webhooks-redis` with `@nxgt/janus`, too**: a queue before 0.3.0 cannot read back a delivery of a new type.

### Patch Changes

- Updated dependencies [[`af8bf10`](https://github.com/softistx/nxgt-janus/commit/af8bf104d671f17a843d672ae86ae9ddad2559fb), [`7a419b9`](https://github.com/softistx/nxgt-janus/commit/7a419b9989de593b354dbf1ffdf6791202be6c0b), [`0789c39`](https://github.com/softistx/nxgt-janus/commit/0789c39bcc86f0b14738032020254b2d9465da0f), [`c9bcfe0`](https://github.com/softistx/nxgt-janus/commit/c9bcfe0ff6eff1347f6116a773be2df9d3893fa6)]:
  - @nxgt/janus@0.10.0

## 0.4.0

### Minor Changes

- [#138](https://github.com/softistx/nxgt-janus/pull/138) [`e9337fa`](https://github.com/softistx/nxgt-janus/commit/e9337fa18849f38808dccc335e5e357a5be213b4) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A secret holds at most 64 bytes, the ceiling the Standard Webhooks specification sets (24 to 64 bytes). `webhooks()` and `verifyWebhook()` now refuse a longer `whsec_` secret with `TypeError: <call>: a secret holds at most 64 bytes of base64 after whsec_ — make one with mintWebhookSecret()`.
  
  **Breaking: a secret of more than 64 bytes, accepted until now, is refused on upgrade.** Secrets from `mintWebhookSecret()` hold 32 bytes and are unaffected. With a longer one, rotate away from it before upgrading, on the version you run: mint a new one, sign with both (`secrets: [old, next]`), let the receiver accept both, drop the old one from the sender and then from the receiver, and upgrade.

## 0.3.1

### Patch Changes

- [#131](https://github.com/softistx/nxgt-janus/pull/131) [`ec98477`](https://github.com/softistx/nxgt-janus/commit/ec98477546ca7f65f394e9167df434b071104abf) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The README's Subpaths section now shows how a queue adapter runs the `@nxgt/janus-webhooks/conformance` suite, in one copy-paste spec, with a link to the queues guide's list of cases. Documentation only: no code changed.

## 0.3.0

### Minor Changes

- [#125](https://github.com/softistx/nxgt-janus/pull/125) [`bbe88a2`](https://github.com/softistx/nxgt-janus/commit/bbe88a2e4582ceeb0be6ea3b8bf3ae18e5ab0ee8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `user.secondFactorEnabled` and `user.secondFactorDisabled`, the new user events of `@nxgt/janus`, are now delivered and verified like the other four:
  
  - `webhooks()` signs and posts them, and an endpoint's `types` may name them. An endpoint with no `types` receives them from now on.
  - `verifyWebhook` accepts them.
  - `createRedisWebhookQueue` writes them and reads them back.
  - The queue conformance suite round-trips all six types.
  
  A receiver on an earlier `@nxgt/janus-webhooks` answers `null` for these two types, so upgrade receivers first. Until you do, give their endpoints the four `types` they know.

### Patch Changes

- Updated dependencies [[`0be654f`](https://github.com/softistx/nxgt-janus/commit/0be654f2fb2d02186cf68cab070d59b8b039d129)]:
  - @nxgt/janus@0.9.0

## 0.2.2

### Patch Changes

- [#86](https://github.com/softistx/nxgt-janus/pull/86) [`36d37dc`](https://github.com/softistx/nxgt-janus/commit/36d37dcd85e9ae4fca6f53b88fefecae7a2753f6) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the README gains a Subpaths section and states the `@nxgt/janus` peer as 0.8, pointing to `peerDependencies` for the exact range. The queues guide and the troubleshooting entry for events lost on exit name `@nxgt/janus-webhooks-redis` as the Redis queue. The reason a retry delay past 24 days is refused now matches the worker, which caps the timer: such a retry would be sent early, not at once.
- Updated dependencies [[`24b2067`](https://github.com/softistx/nxgt-janus/commit/24b20673eea1f96316a216b2b2c973bbd493330e)]:
  - @nxgt/janus@0.8.6

## 0.2.1

### Patch Changes

- [#84](https://github.com/softistx/nxgt-janus/pull/84) [`1da1969`](https://github.com/softistx/nxgt-janus/commit/1da196993fa8a7885612726e22b441ceaa75c32f) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Docs: the README and the roadmap point to `@nxgt/janus-webhooks-redis`, now released, for a queue that survives a restart.

## 0.2.0

### Minor Changes

- [#79](https://github.com/softistx/nxgt-janus/pull/79) [`ba06146`](https://github.com/softistx/nxgt-janus/commit/ba06146f44802cdb8204ac4f88d5ac7c5215f2c9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Deliveries go through a queue, and the queue can outlive the process: a retry waiting when a process crashes or restarts is sent by the next one.
  
  - `webhooks({ queue })` takes a `WebhookQueue`, the new port every process of an application can share. The listener then awaits the insert — one call to the queue, never an endpoint — and a failed insert rejects, so `janus` reports it as `JANUS_EVENT_FAILED` with the event's id. `close()` with a queue gives nothing up: what waits stays for the next process. A request is claimed under a lease, so a process that dies mid-request loses nothing — delivery is at least once, even across restarts; receivers keep deduplicating on `webhook-id`.
  - `createMemoryWebhookQueue()` is the reference queue, and what `webhooks()` uses without one: 0.1.0's behaviour is kept, `close()` giving up every delivery still waiting as `closed`.
  - `@nxgt/janus-webhooks/conformance` is the suite a queue adapter runs — `describeWebhookQueues({ name, harness, runner })` — with an outage case per method: a queue that answers `[]` for a failure fails it.
  - New options: `concurrency` (64 requests at once by default), `lease` (at least `timeout` plus 1s; `timeout` plus 30s by default), and with a queue `poll` and `orphanGrace`. An endpoint takes an optional `id`, what a queue knows it by; without one it is a hash of the URL with a queue. A queue holds that id and the event, never the URL or a secret. Deliveries to an endpoint no process is configured with any more are given up after `orphanGrace` (24 hours).
  - New warning: `JANUS_WEBHOOK_QUEUE_FAILED`, once per outage of the queue, and once per attempt at a delivery the queue answered broken — counted as a failed attempt, so it is given up instead of looping.
  - Without a queue, `close()` first sends every delivery due when it is called, even when every slot was busy.
  - An event no endpoint takes is dropped by the listener before any insert, with or without a queue.
  
  **Breaking, in types** — 0.x, so a minor:
  
  - `GivingUp['why']` gains `'endpointRemoved'`: a `switch` that exhausts `'retriesRanOut' | 'closed'` no longer compiles.
  - `Delivery.url` is `string | null` — `null` for `endpointRemoved`, since a queue never holds the URL — and `Delivery` gains `endpoint`, the endpoint's id. Code that stores `delivery.url` must handle `null`; a test that compares a whole `Delivery` gets the new field.
  - The listener answers `Promise<void> | undefined`: the insert with a queue, and `undefined` without one or for an event no endpoint takes.

## 0.1.0

### Minor Changes

- [#72](https://github.com/softistx/nxgt-janus/pull/72) [`14fd30c`](https://github.com/softistx/nxgt-janus/commit/14fd30cde0a96dd93c1a199418196443ccde24df) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The first release: `@nxgt/janus` user events, delivered as signed Standard Webhooks.
  
  - `webhooks({ endpoints, retries?, timeout?, onGivingUp?, fetch? })` is the listener `janus({ events })` takes. It signs each event with every secret of the endpoint (`whsec_`, HMAC-SHA256; the `webhook-id`, `webhook-timestamp` and `webhook-signature` headers), posts it without holding the flow, and retries a failure on the specification's schedule. Only a `2xx` succeeds; a redirect is not followed.
  - A delivery given up — out of retries, or cut short by `close()` — goes to `onGivingUp`, or is a `JANUS_WEBHOOK_GAVE_UP` warning naming the endpoint's origin only. `close()` waits for the requests in flight. Retries wait in memory; a durable queue is next.
  - `verifyWebhook({ secrets, headers, body })` answers the event a request carries, or `null` for anything the secrets did not sign, outside the tolerance, or not a user event. `mintWebhookSecret()` makes a secret.

### Patch Changes

- Updated dependencies [[`14fd30c`](https://github.com/softistx/nxgt-janus/commit/14fd30cde0a96dd93c1a199418196443ccde24df)]:
  - @nxgt/janus@0.8.2
