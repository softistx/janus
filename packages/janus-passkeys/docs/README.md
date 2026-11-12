# @softistx/janus-passkeys — documentation

The [README](../README.md) shows the wiring and the four calls; these pages give the detail.

| Page | Read it when |
| --- | --- |
| [Refusals](guide/refusals.md) | You get a `PasskeyRefusal` and want to know what each `reason` means and what the browser did |
| [Testing](guide/testing.md) | You test a registration or a sign-in without a browser, or need a response the verifier refuses on purpose |
| [Troubleshooting](troubleshooting.md) | A registration or sign-in is refused (`origin`, `rpId`, `userVerification`, …) or an options call throws |
| [Roadmap](roadmap.md) | You want to know what is coming and what is not planned |

`registrationOptions({ discoverable: true })` and an empty `allow` serve the core's passwordless sign-in (`passkeys.firstFactor`); a refusal reads the same.

The ceremony itself (the challenge, the stores, the second-factor step) belongs to `@softistx/janus`.
