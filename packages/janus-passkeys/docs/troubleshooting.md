# Troubleshooting

## `{ ok: false, reason: 'origin' }` on localhost

`rp.origins` lists exact origins: add `http://localhost:3000` (the port included) for development, never in production.

```ts
origins: ['https://app.example.com', 'http://localhost:3000'],
```

## `{ ok: false, reason: 'rpId' }`

The `rpId` must be the page's domain or a parent of it, and the same value at registration and sign-in. A passkey registered under `example.com` is not offered to `other.com`.

## `{ ok: false, reason: 'userVerification' }`

`rp.userVerification` is `required` and the authenticator did not verify the user. Use `preferred` unless the policy needs it.

## `{ ok: false, reason: 'counterRegression' }`

The authenticator reported a counter at or below the stored one. Both being `0` is accepted. Treat it as a possible clone: the core reports it.
