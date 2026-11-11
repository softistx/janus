# Roadmap

Where `@softistx/janus-oidc` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **The provider package** — `createOidcProvider`: the ID Token (`nonce`, `at_hash`, `auth_time`, `amr`, `acr`), userinfo by scope, the discovery document, for one issuer or several. The package is private until the effort's last slice. [#502](https://github.com/softistx/nxgt-janus/issues/502), [#557](https://github.com/softistx/nxgt-janus/issues/557)

## Next

- **First publish and an end-to-end guide** — publication to GitHub Packages, and a client-library walkthrough. [#558](https://github.com/softistx/nxgt-janus/issues/558)

## Later

Nothing yet.

## Not planned

- **Implicit and hybrid flows** (`id_token` or `token` response types). `janus-oauth` is the authorization-code flow with PKCE only.
- **Request objects and the `claims` request parameter** (`request`, `request_uri`, `claims`). The discovery document says they are not supported.
- **Pairwise subjects.** `sub` is the user id (`subject_types_supported: ['public']`).
- **Dynamic client registration of OpenID metadata, logout and session management.** Out of scope for the first version.
- **Error classes of its own.** A wiring mistake is a `TypeError`; a failure is the underlying error.

## Shipped

Nothing yet: the package is private.
