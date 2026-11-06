# Refusals

A response that does not verify is `{ ok: false, reason }`. Never an exception.

| `reason` | The browser's response… | Usual cause |
| --- | --- | --- |
| `malformed` | is not the JSON `toJSON()` makes, or has the wrong `type`, an absent user presence, a credential id that is not the one asked for | A client sending the wrong object; a ceremony of the other kind |
| `challenge` | signed another challenge | An expired or reused ceremony; two tabs |
| `origin` | came from an origin not in `rp.origins` | `localhost` against a production list; `http` against `https` |
| `rpId` | was scoped to another domain than `rp.rpId` | `rpId` set to a subdomain the page is not on |
| `userVerification` | has no PIN or biometrics, and `rp.userVerification` is `required` | An authenticator that cannot verify the user |
| `signature` | does not verify against the stored public key | A key of another credential; a tampered response |
| `counterRegression` | carries a counter that is not above the stored one (neither being `0`) | A cloned authenticator; the core raises `user.passkeyCloneSuspected` |
| `unsupported` | uses an algorithm or attestation format this package does not accept | An exotic authenticator |

Both `0`: an authenticator without a counter is always accepted.
