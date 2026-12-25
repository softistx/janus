# Troubleshooting `@softistx/janus`

Each entry is headed by the text you see: a compiler error, a message, or an
error `code`. Search this page for the words of your message.

How the messages are shaped:

- **Every message starts with the call you wrote**: `signIn: …`,
  `resetPassword.confirm: …`, `can: …`. With several user types, that call is
  prefixed by the type: `staff.signIn: …`. Below, `<call>` stands for it.
- **A `TypeError` is a wiring mistake**: it comes from how the application was
  put together — a configuration, a store, a model, a prepared request sent
  twice — and never from a request. Fix the code; no handler should answer
  one.
- **A `JanusError` is a refusal at call time**, on a value that could have come
  from a request. It carries a `code` you can `switch` on; the heading of each
  entry below names it.

## Index

**Sessions**
- [`session.amr` is `[]`](#sessionamr-is---or-ismultifactor-is-false)

**Copying credentials**
- [`copyCredentials` refusals](#copying-credentials-copycredentials)

**Background work**
- [`<name> failed in the background: <error>`](#name-failed-in-the-background-error)

**Installing @softistx packages**
- [`401` / `404` on `bun add @softistx/janus*`](#installing-softistx-packages)

**Install and types**
- [`TS2834: Relative import paths need explicit file extensions …`](#ts2834-relative-import-paths-need-explicit-file-extensions-in-ecmascript-imports-when---moduleresolution-is-node16-or-nodenext)
- [`TS2305: Module '"@softistx/janus"' has no exported member '<name>'.`](#ts2305-module-nxgtjanus-has-no-exported-member-name)
- [`error instanceof StoreFailure` is `false` for an outage](#error-instanceof-storefailure-is-false-for-an-outage)

**Configuring `janus()`**
- [`createJanusIssuers: …` wiring messages](#createjanusissuers--wiring-messages)
- [`janus: pass either user … or users …, and exactly one of them`](#janus-pass-either-user-one-user-type-or-users-several-user-types-and-exactly-one-of-them)
- [`janus: user must be a Standard Schema …`](#janus-user-must-be-a-standard-schema--a-zod-4-valibot-or-arktype-schema)
- [`janus: a user type signs in with a password and no hasher is wired …`](#janus-a-user-type-signs-in-with-a-password-and-no-hasher-is-wired--pass-hasher-scrypthasher-or-bunhasher-on-bun-there-is-no-silent-fallback)
- [`bunHasher: Bun.password is not available …`](#bunhasher-bunpassword-is-not-available--this-runtime-is-not-bun-wire-scrypthasher-instead)
- [`scryptHasher: cost is log2(N), an integer from 10 to 20 …`](#scrypthasher-cost-is-log2n-an-integer-from-10-to-20--17-is-the-recommended-value)
- [`scryptHasher: concurrency is …` / `bunHasher: concurrency is …`](#scrypthasher-concurrency-is-how-many-hashes-may-run-at-once-an-integer-from-1-to-64--2-is-the-default)
- [`janus: two hashers claim the prefix "<prefix>" …`](#janus-two-hashers-claim-the-prefix-prefix--which-one-verifies-would-depend-on-their-order)
- [`janus: store.<slot> has no method <method>, which the port requires`](#janus-storeslot-has-no-method-method-which-the-port-requires)
- [`janus: relations must be a relation store — relations.deleteEntity is missing`](#janus-relations-must-be-a-relation-store--relationsdeleteentity-is-missing)
- [`janus: password.login must name a top-level field of the schema, such as "email"`](#janus-passwordlogin-must-name-a-top-level-field-of-the-schema-such-as-email)
- [`janus: password.login "<field>" did not name a string in validated <type> fields …`](#janus-passwordlogin-field-did-not-name-a-string-in-validated-type-fields--it-must-name-a-required-string-field)
- [`janus: the user type "<name>" must be a camelCase name …`](#janus-the-user-type-name-must-be-a-camelcase-name--letters-and-digits-starting-with-a-letter)
- [`janus: session.lifespan: "<value>" is not a duration …`](#janus-sessionlifespan-value-is-not-a-duration-write-a-number-followed-by-ms-s-m-h-or-d--for-example-15m-or-720h)
- [`janus: cookie.sameSite "none" requires cookie.secure …`](#janus-cookiesamesite-none-requires-cookiesecure--browsers-refuse-the-cookie-otherwise)
- [`janus: secondFactor.issuer must name your application …`](#janus-secondfactorissuer-must-name-your-application--the-authenticator-app-shows-it-beside-the-account)
- [`janus: secondFactor.keys: the key "<id>" is not 32 bytes in base64 …`](#janus-secondfactorkeys-the-key-id-is-not-32-bytes-in-base64--make-one-with-openssl-rand--base64-32)
- [`list` with a `namePrefix` finds nobody, or not everybody](#list-with-a-nameprefix-finds-nobody-or-not-everybody)
- [`"hasSecondFactor" is a field janus sets itself; rename it`](#hassecondfactor-is-a-field-janus-sets-itself-rename-it)
- [`"avatar" is a field janus sets itself; rename it`](#avatar-is-a-field-janus-sets-itself-rename-it)
- [`janus: devices.keys: …`](#janus-deviceskeys-expected-at-least-one-key---id-key--the-first-seals)
- [`janus: events must be a function that takes a user event …`](#janus-events-must-be-a-function-that-takes-a-user-event--webhooks---from-nxgtjanus-webhooks-or-your-own)
- [`janus: signIn.throttle …` wiring messages](#janus-signinthrottle-wiring-messages)
- [`janus: mail.throttle …` wiring messages](#janus-mailthrottle-wiring-messages)
- [`janus: secondFactor.throttle must be { attempts, window }, or false to count nothing`](#janus-secondfactorthrottle-must-be--attempts-window--or-false-to-count-nothing)
- [`janus: secondFactor.throttle.attempts must be a whole number above zero`](#janus-secondfactorthrottleattempts-must-be-a-whole-number-above-zero)
- [`janus: tokens.<flow> is 5m, shorter than mail.throttle.window, 10m …`](#janus-tokensflow-is-5m-shorter-than-mailthrottlewindow-10m-)
- [Other `janus:` wiring messages](#other-janus-wiring-messages)

**API keys**
- [`API_KEY_LIMIT` — `apiKeys.create: the user already holds <n> API keys — revoke one first`](#api_key_limit--apikeyscreate-the-user-already-holds-n-api-keys--revoke-one-first)
- [`API_KEY_INVALID` — `apiKeys.create: name must be 1 to 100 characters once trimmed` / `lifetime is not one of the configured lifetimes`](#api_key_invalid--apikeyscreate-name-must-be-1-to-100-characters-once-trimmed--lifetime-is-not-one-of-the-configured-lifetimes)
- [`API_KEY_REFUSED` — `apiKeys.createService: the application refused this service key`](#api_key_refused--apikeyscreateservice-the-application-refused-this-service-key)
- [`API_KEY_NOT_STANDING` — `apiKeys.rotateOwned: the service key is revoked, expired or already replaced`](#api_key_not_standing--apikeysrotateowned-the-service-key-is-revoked-expired-or-already-replaced)
- [`STEP_UP_REQUIRED` with `reason: 'apiKey'`](#step_up_required-with-reason-apikey)
- [`TS2769: No overload matches this call` on `authenticate(request, { apiKey })`](#ts2769-no-overload-matches-this-call-on-authenticaterequest--apikey-)
- [A valid API key answers `null` (anonymous)](#a-valid-api-key-answers-null-anonymous)
- [`API_KEY_INVALID` with `field: 'scopes'` or `'bound'`](#api_key_invalid-with-field-scopes-or-bound)
- [`TypeError: apiKeys.create: the API key store does not implement listBoundApiKeys and revokeBoundApiKeys`](#typeerror-apikeyscreate-the-api-key-store-does-not-implement-listboundapikeys-and-revokeboundapikeys)
- [`TypeError: … does not implement listExpiringApiKeys and markApiKeyExpiryNotified`](#typeerror--does-not-implement-listexpiringapikeys-and-markapikeyexpirynotified)
- [`assertApiKeyStore`: `has listUserBoundApiKeys without the bound capability`](#assertapikeystore-has-listuserboundapikeys-without-the-bound-capability-listboundapikeys-and-revokeboundapikeys-the-userbound-capability-needs-it)
- [`assertApiKeyStore`: `has listBoundApiKeys without revokeBoundApiKeys: the bound capability needs both`](#assertapikeystore-has-listboundapikeys-without-revokeboundapikeys-the-bound-capability-needs-both)

**Invitations**
- [`INVITATION_INVALID` — `invitations.preview: this code names no pending invitation`](#invitation_invalid--invitationspreview-this-code-names-no-pending-invitation)
- [`INVITATION_INVALID` — `invitations.issue: email must be an address with one "@"` (and the other fields)](#invitation_invalid--invitationsissue-email-must-be-an-address-with-one--and-the-other-fields)
- [`TypeError` — `invitations.issue: the invitation store did not keep the invitation's type`](#typeerror--invitationsissue-the-invitation-store-did-not-keep-the-invitations-type)
- [`PASSWORD_REQUIRED` — `invitations.accept: choose a password to accept this invitation`](#password_required--invitationsaccept-choose-a-password-to-accept-this-invitation)
- [`PASSWORD_TOO_SHORT` on `invitations.accept`](#password_too_short-on-invitationsaccept)
- [`INVITATION_PENDING` — `invitations.issue: another pending invitation holds this scope and address`](#invitation_pending--invitationsissue-another-pending-invitation-holds-this-scope-and-address)
- [`INVITATION_LIMIT` — `invitations.issue: the scope already holds <n> pending invitations — revoke one first`](#invitation_limit--invitationsissue-the-scope-already-holds-n-pending-invitations--revoke-one-first)
- [`TypeError` — `invitations.importHistory: records must be an array` (and the other call shapes)](#typeerror--invitationsimporthistory-records-must-be-an-array-and-the-other-call-shapes)
- [`importHistory` refuses a record: `invalid`, `unknown-type`, `live-pending`, `pending-held`, `duplicate-key`, `key-taken`](#importhistory-refuses-a-record-invalid-unknown-type-live-pending-pending-held-duplicate-key-key-taken)
- [`INVITATION_NOT_PENDING` — `invitations.resend: the invitation is accepted`](#invitation_not_pending--invitationsresend-the-invitation-is-accepted)
- [`INVITATION_REFUSED` — `invitations.accept: the application refused this acceptance`](#invitation_refused--invitationsaccept-the-application-refused-this-acceptance)
- [`INVITATION_REFUSED` — `invitations.acceptAs: the invitation was sent to another address than this user’s`](#invitation_refused--invitationsacceptas-the-invitation-was-sent-to-another-address-than-this-users)
- [A retry after a failed `onAccepted` answers `signIn`](#a-retry-after-a-failed-onaccepted-answers-signin)
- [`JANUS_INVITATION_RELEASE_FAILED` process warning](#janus_invitation_release_failed-process-warning)
- [`janus: invitations …` wiring messages](#janus-invitations--wiring-messages)

**Users, sessions and tokens**
- [`STORE_FAILED` — `<slot>.<method>: the store could not answer`](#store_failed--slotmethod-the-store-could-not-answer)
- [`STORE_FAILED` — `tokens.insertToken: the store could not answer`, on `changeEmail.send` alone](#store_failed--tokensinserttoken-the-store-could-not-answer-on-changeemailsend-alone)
- [`STORE_FAILED` — `<slot>.<method> answered undefined …`](#store_failed--slotmethod-answered-undefined-an-absence-is-null-so-this-store-forgot-to-answer)
- [`STORE_FAILED` — `users.findUsers answered no list …`](#store_failed--usersfindusers-answered-no-list-an-absence-is-a-shorter-list-so-this-store-forgot-to-answer)
- [`signOutEverywhere: issuedBefore is not a valid Date`](#signouteverywhere-issuedbefore-is-not-a-valid-date)
- [`<call>: ids must be an array of user ids`](#call-ids-must-be-an-array-of-user-ids)
- [`findMany` answers fewer users than ids](#findmany-answers-fewer-users-than-ids)
- [`findByEmail` answers `null` for an address somebody holds](#findbyemail-answers-null-for-an-address-somebody-holds)
- [`NOT_FOUND` — `<call>: no <type> has this id`](#not_found--call-no-type-has-this-id)
- [`AVATAR_ID_INVALID` — `<call>: the avatar id must be a non-empty string of at most 512 characters that every store can keep`](#avatar_id_invalid--call-the-avatar-id-must-be-a-non-empty-string-of-at-most-512-characters-that-every-store-can-keep)
- [`LOGIN_TAKEN` — `<call>: the login is taken by another <type>`](#login_taken--call-the-login-is-taken-by-another-type)
- [`EMAIL_CHANGE_NEEDS_PROOF` — `<call>: the user holds a <second factor|passkey> — moving the e-mail with update would leave the new address unproved and the first proof would drop it; use changeEmail, which proves the new address`](#email_change_needs_proof--call-the-user-holds-a-second-factorpasskey--moving-the-e-mail-with-update-would-leave-the-new-address-unproved-and-the-first-proof-would-drop-it-use-changeemail-which-proves-the-new-address)
- [`VERSION_CONFLICT` — `<call>: expected version <n>, found <m>`](#version_conflict--call-expected-version-n-found-m)
- [`USER_INVALID` — `<call>: the fields do not match the <type> schema …`](#user_invalid--call-the-fields-do-not-match-the-type-schema-n-issues-at-paths)
- [`PASSWORD_TOO_SHORT` — `<call>: the password is shorter than the policy's <n> characters`](#password_too_short--call-the-password-is-shorter-than-the-policys-n-characters)
- [`CREDENTIALS_INVALID` — `<call>: the login and the password do not match`](#credentials_invalid--call-the-login-and-the-password-do-not-match)
- [`CREDENTIALS_INVALID` — `<call>: too many passwords tried at this login …`](#credentials_invalid--call-too-many-passwords-tried-at-this-login--wait-for-the-next-window)
- [`MAGIC_LINK_DISABLED` — `<call>: magic-link sign-in is disabled`](#magic_link_disabled--call-magic-link-sign-in-is-disabled)
- [`MAIL_THROTTLED` — `<call>: too many e-mails asked for this address …`, or `… for this user …`](#mail_throttled--call-too-many-e-mails-asked-for-this-address--the-last-one-sent-still-works-use-it-or-wait-for-the-next-window)
- [Accepting an invitation answers `MAIL_THROTTLED`](#accepting-an-invitation-answers-mail_throttled)
- [The password chosen when accepting an invitation answers `CREDENTIALS_INVALID` (`noPassword`)](#the-password-chosen-when-accepting-an-invitation-answers-credentials_invalid-nopassword)
- [`MAIL_THROTTLED` never reaches the visitor: `request` runs in the background](#mail_throttled-never-reaches-the-visitor-request-runs-in-the-background)
- [`<flow>.prepare(…).send: already called — …`](#flowpreparesend-already-called--a-prepared-request-sends-once-call-flowprepare-again-for-another)
- [`STORE_FAILED` — `<call>: the store dropped the attempts it had just stored`](#store_failed--call-the-store-dropped-the-attempts-it-had-just-stored)
- [`HASH_UNSUPPORTED` — `<call>: no wired verifier claims the prefix "<prefix>"`](#hash_unsupported--call-no-wired-verifier-claims-the-prefix-prefix)
- [`scryptHasher: the stored hash has the $scrypt$ prefix and not its format`](#scrypthasher-the-stored-hash-has-the-scrypt-prefix-and-not-its-format)
- [`USER_INACTIVE` — `<call>: the user is inactive`](#user_inactive--call-the-user-is-inactive)
- [`EMAIL_UNVERIFIED` — `<call>: the e-mail is not verified`](#email_unverified--call-the-e-mail-is-not-verified)
- [`EMAIL_UNVERIFIED` — `<call>: the e-mail stopped being verified while the passkey was registered — nothing was kept`](#email_unverified--call-the-e-mail-stopped-being-verified-while-the-passkey-was-registered--nothing-was-kept)
- [`EMAIL_UNVERIFIED` — `<call>: the e-mail changed or was proved again while the passkey was registered — nothing was kept`](#email_unverified--call-the-e-mail-changed-or-was-proved-again-while-the-passkey-was-registered--nothing-was-kept)
- [`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`](#token_unknown-token_spent-token_expired)
- [`TOKEN_STALE` — `<call>: the token was sent to an e-mail the user no longer has`](#token_stale--call-the-token-was-sent-to-an-e-mail-the-user-no-longer-has)
- [`INVALID_CURSOR` — `<call>: this cursor was not minted by this store …`](#invalid_cursor--call-this-cursor-was-not-minted-by-this-store-or-was-minted-for-another-ordering-n-characters)
- [`CURSOR_FILTER_MISMATCH` — `<call>: this cursor was issued for another scope, status, role, ref, lapsed or order …`](#cursor_filter_mismatch--call-this-cursor-was-issued-for-another-scope-status-role-ref-lapsed-or-order-than-the-one-given)
- [`UNSUPPORTED` — `sessions.list: store.sessions does not implement listUserSessions`](#unsupported--sessionslist-storesessions-does-not-implement-listusersessions)
- [`<where>: options.deviceLabel must be a string`](#where-optionsdevicelabel-must-be-a-string)
- [`<call>: limit must be an integer of at least 1, or absent`](#call-limit-must-be-an-integer-of-at-least-1-or-absent)
- [`UNSUPPORTED` — `collectExpired: store.sessions does not implement deleteExpiredSessions, nor store.tokens deleteExpiredTokens …`](#unsupported--collectexpired-storesessions-does-not-implement-deleteexpiredsessions-nor-storetokens-deleteexpiredtokens--their-stores-expire-records-on-their-own-or-implement-the-methods)
- [`<call>: the <type> type does not sign in with a password …`](#call-the-type-type-does-not-sign-in-with-a-password--add-password--login--to-it)
- [`authenticate()` answers `null` although a valid cookie was sent](#authenticate-answers-null-although-a-valid-cookie-was-sent)

**Second factor**
- [`TS2339: Property 'token' does not exist on type 'SignInResult<…>'.`](#ts2339-property-token-does-not-exist-on-type-signinresult)
- [`TS2339: Property 'hasSecondFactor' does not exist on type 'RecoveryCodesIssued<…>'.`](#ts2339-property-hassecondfactor-does-not-exist-on-type-recoverycodesissued)
- [`CODE_INVALID` — `<call>: the code does not match, or was already used`](#code_invalid--call-the-code-does-not-match-or-was-already-used)
- [`totpCode: the secret is not base32` / `totpCode: at is not a valid Date`](#totpcode-the-secret-is-not-base32--totpcode-at-is-not-a-valid-date)
- [`CODE_INVALID` — `secondFactor.confirm: too many codes tried …` (and `recover`)](#code_invalid--secondfactorconfirm-too-many-codes-tried--wait-for-the-next-15-minute-window)
- [`CODE_INVALID` — `secondFactor.regenerateRecoveryCodes: too many codes tried …`](#code_invalid--secondfactorregeneraterecoverycodes-too-many-codes-tried--wait-for-the-next-15-minute-window)
- [The code the authenticator app shows is refused with `CODE_INVALID`](#the-code-the-authenticator-app-shows-is-refused-with-code_invalid)
- [A recovery code the user kept is refused with `CODE_INVALID`](#a-recovery-code-the-user-kept-is-refused-with-code_invalid)
- [`SECOND_FACTOR_NOT_ENROLLED` — `secondFactor.regenerateRecoveryCodes: the user has no active second factor …`](#second_factor_not_enrolled--secondfactorregeneraterecoverycodes-the-user-has-no-active-second-factor--recovery-codes-come-with-one)
- [`SECOND_FACTOR_NOT_ENROLLED` — `secondFactor.activate: the user has no second factor waiting …`](#second_factor_not_enrolled--secondfactoractivate-the-user-has-no-second-factor-waiting--call-enroll-first)
- [`SECOND_FACTOR_ACTIVE` — `secondFactor.enroll: the user's second factor is active …`](#second_factor_active--secondfactorenroll-the-users-second-factor-is-active--disable-it-first)
- [`<call>: …, and janus() was given no secondFactor …`](#call--and-janus-was-given-no-secondfactor--pass-secondfactor--issuer-keys-)
- [`<call>: the secret is sealed with the key "<id>", which secondFactor.keys no longer holds …`](#call-the-secret-is-sealed-with-the-key-id-which-secondfactorkeys-no-longer-holds--keep-a-key-until-no-secret-is-sealed-with-it)
- [`<call>: the secret does not open with the key "<id>" — was that key changed under the same id, or the secret copied from another user?`](#call-the-secret-does-not-open-with-the-key-id--was-that-key-changed-under-the-same-id-or-the-secret-copied-from-another-user)
- [`<call>: the stored secret is not a sealed one`](#call-the-stored-secret-is-not-a-sealed-one)
- [`<call>: a recovery code is hashed with the key "<id>", which secondFactor.keys no longer holds …`](#call-a-recovery-code-is-hashed-with-the-key-id-which-secondfactorkeys-no-longer-holds--keep-a-key-until-no-secret-or-recovery-code-uses-it)
- [`<call>: a stored recovery code is not a keyed hash`](#call-a-stored-recovery-code-is-not-a-keyed-hash)
- [`<call>: the <type> type has no password and the user has no e-mail, so a second factor has no account name`](#call-the-type-type-has-no-password-and-the-user-has-no-e-mail-so-a-second-factor-has-no-account-name)
- `TOKEN_*`, `USER_INACTIVE` and `VERSION_CONFLICT` from `secondFactor.confirm` and `secondFactor.recover`: in their entries above.

**Sign-in codes**
- [`TOKEN_STALE` — `<call>: the code was sent to an e-mail the user no longer has`](#token_stale--call-the-code-was-sent-to-an-e-mail-the-user-no-longer-has)
- [The code from an earlier e-mail is refused with `CODE_INVALID`](#the-code-from-an-earlier-e-mail-is-refused-with-code_invalid)
- [`signInCode.request` answers `null` for a user who exists](#signincoderequest-answers-null-for-a-user-who-exists)
- [`TS2339: Property 'signInCode' does not exist on type 'TypeApi<…>'.`](#ts2339-property-signincode-does-not-exist-on-type-typeapi)
- `CODE_INVALID`, `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`, `USER_INACTIVE` and `VERSION_CONFLICT` from `signInCode.confirm`, and `TS2339` on its `token`: in their entries above.

**Sign-in codes by phone**
- [`phoneCode.request: too many codes asked for this phone number — …`](#phonecoderequest-too-many-codes-asked-for-this-phone-number--the-last-one-sent-still-works-use-it-or-wait-for-the-next-window)
- [`<call>: the phone number is in no international form (E.164)`](#call-the-phone-number-is-in-no-international-form-e164)
- [`PHONE_CHANGE_NEEDS_PROOF`](#phone_change_needs_proof)
- [`phoneCode.confirm: the code was sent to a phone number the user no longer has`](#phonecodeconfirm-the-code-was-sent-to-a-phone-number-the-user-no-longer-has)
- [An e-mailed code and a phone code cancel each other](#an-e-mailed-code-and-a-phone-code-cancel-each-other)
- [`janus: the user type "<name>" configures phone and store.users does not keep phoneVerifiedAt …`](#janus-the-user-type-name-configures-phone-and-storeusers-does-not-keep-phoneverifiedat-)
- [`phoneCode.confirm` answers `USER_INVALID` for a number that signs up](#phonecodeconfirm-answers-user_invalid-for-a-number-that-signs-up)
- [`TS2339: Property 'phoneCode' does not exist on type 'TypeApi<…>'.`](#ts2339-property-phonecode-does-not-exist-on-type-typeapi)
- [A `phone` option the compiler refuses: `phone.signUp needs a schema the phone number alone satisfies …`, `"phoneVerified" is a field janus sets itself …`, or `beside an e-mail the phone field must be optional …`](#a-phone-option-the-compiler-refuses)
- `CODE_INVALID`, `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` and `USER_INACTIVE` from `phoneCode.confirm`: in the entries of the sign-in codes above, with `phoneCode.confirm` for `signInCode.confirm`.

**Sign-in links**
- [A sign-in link answers `TOKEN_SPENT` on the user's first click](#a-sign-in-link-answers-token_spent-on-the-users-first-click)
- [The link's own button answers `403`](#the-links-own-button-answers-403)
- [The link signed in another device than the one that asked](#the-link-signed-in-another-device-than-the-one-that-asked)
- [`magicLink.request` answers `null` for a user who exists](#magiclinkrequest-answers-null-for-a-user-who-exists)
- [`TS2339: Property 'magicLink' does not exist on type 'TypeApi<…>'.`](#ts2339-property-magiclink-does-not-exist-on-type-typeapi)
- [`TS2559: Type 'string' has no properties in common with type 'SignInOptions'.`, on `magicLink.confirm`](#ts2559-type-string-has-no-properties-in-common-with-type-signinoptions-on-magiclinkconfirm)
- `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`, `TOKEN_STALE`, `USER_INACTIVE` and `VERSION_CONFLICT` from `magicLink.confirm`, and `TS2339` on its `token`: in their entries above.

**Step-up**
- [`STEP_UP_REQUIRED` — `assertFresh: the session proved who it is longer ago than maxAge …`](#step_up_required--assertfresh-the-session-proved-who-it-is-longer-ago-than-maxage--confirm-with-a-step-up)
- [`TOKEN_UNKNOWN` — `stepUp.confirm: no such challenge`, with a challenge just issued](#token_unknown--stepupconfirm-no-such-challenge-with-a-challenge-just-issued)
- [`TOKEN_UNKNOWN` — `stepUp.confirm: the session was signed out while the code was checked`](#token_unknown--stepupconfirm-the-session-was-signed-out-while-the-code-was-checked)
- [`SECOND_FACTOR_ACTIVE` — `stepUp.confirm: the user's second factor became active since the code was sent …`](#second_factor_active--stepupconfirm-the-users-second-factor-became-active-since-the-code-was-sent--request-a-step-up-again)
- [`SECOND_FACTOR_NOT_ENROLLED` — `stepUp.confirm: the user no longer has a second factor …`](#second_factor_not_enrolled--stepupconfirm-the-user-no-longer-has-a-second-factor--request-a-step-up-again)
- [`CODE_INVALID` — `stepUp.confirm: too many codes tried …`](#code_invalid--stepupconfirm-too-many-codes-tried--wait-for-the-next-15-minute-window)
- [`NOT_FOUND` — `stepUp.request: the user has no e-mail`](#not_found--stepuprequest-the-user-has-no-e-mail)
- [`TS2339: Property 'code' does not exist on type 'StepUpByEmail<…> | StepUpByApp<…>'.`](#ts2339-property-code-does-not-exist-on-type-stepupbyemail--stepupbyapp)
- [`TS2339: Property 'stepUp' does not exist on type 'TypeApi<…>'.`](#ts2339-property-stepup-does-not-exist-on-type-typeapi)

**Devices**
- [`RangeError: deviceCookie(): maxAge must be a number of seconds from 0 to 34560000 (400 days), got …`](#rangeerror-devicecookie-maxage-must-be-a-number-of-seconds-from-0-to-34560000-400-days-got-)
- [`TypeError: deviceCookie(): …` (a name, prefix or attribute the browser would refuse)](#typeerror-devicecookie--a-name-prefix-or-attribute-the-browser-would-refuse)
- [`<call>: a device was given, but janus() has no devices — pass devices: { keys }`](#call-a-device-was-given-but-janus-has-no-devices--pass-devices--keys-)
- [`<call>: options must be { device }, or left out — the token goes under device`](#call-options-must-be--device--or-left-out--the-token-goes-under-device)
- [`passkeys.signIn: options.guard must be a function`](#passkeyssignin-optionsguard-must-be-a-function)
- [`secondFactor.confirm: options.guard must be a function`](#secondfactorconfirm-optionsguard-must-be-a-function), and `secondFactor.recover: …` alike
- [`<call>: options.device must be the device token the client holds, or null when it holds none`](#call-optionsdevice-must-be-the-device-token-the-client-holds-or-null-when-it-holds-none)
- [Every sign-in reports a new device](#every-sign-in-reports-a-new-device)
- [A new device is never reported: `newDevice` is always `false`](#a-new-device-is-never-reported-newdevice-is-always-false)
- [`TS2379: Argument of type '{ device: string | undefined; }' is not assignable to parameter of type 'SignInOptions' …`](#ts2379-argument-of-type--device-string--undefined--is-not-assignable-to-parameter-of-type-signinoptions-with-exactoptionalpropertytypes-true)
- [`TS2739: Type '{ … }' is missing the following properties from type 'SignedIn<…>': newDevice, deviceToken`](#ts2739-type----is-missing-the-following-properties-from-type-signedin-newdevice-devicetoken)
- [`TS2559: Type 'string' has no properties in common with type 'SignInOptions'.`, on `secondFactor.confirm` or `signInCode.confirm`](#ts2559-type-string-has-no-properties-in-common-with-type-signinoptions-on-secondfactorconfirm-or-signincodeconfirm)
- [`TS2322: Type 'string | null' is not assignable to type 'string'.`, on `deviceToken`](#ts2322-type-string--null-is-not-assignable-to-type-string-on-devicetoken)
- `janus: devices.keys: …`: under [Configuring `janus()`](#configuring-janus).

**Social sign-in**
- [`FLOW_EXPIRED` — `social.complete: the flow is unknown, used or lapsed — start it again`](#flow_expired--socialcomplete-the-flow-is-unknown-used-or-lapsed--start-it-again)
- [`FLOW_MISMATCH` — `social.complete: the link this sign-in went through was removed while it ran`](#flow_mismatch--socialcomplete-the-link-this-sign-in-went-through-was-removed-while-it-ran)
- [`FLOW_MISMATCH` — `social.complete: the link for this social account is older than the first proof of the user's e-mail …`](#flow_mismatch--socialcomplete-the-link-for-this-social-account-is-older-than-the-first-proof-of-the-users-e-mail-and-cannot-be-used--start-it-again)
- [`FLOW_MISMATCH` — `social.complete: the flow cookie is missing or malformed` / …](#flow_mismatch--socialcomplete-the-flow-cookie-is-missing-or-malformed--the-callbacks-state-is-not-this-flows--the-flow-cookies-contents-were-changed--this-link-was-started-by-another-user)
- [`FLOW_PURPOSE_MISMATCH` — `social.complete: this is a sign-in flow, and a link flow was expected` / …](#flow_purpose_mismatch--socialcomplete-this-is-a-sign-in-flow-and-a-link-flow-was-expected--this-is-a-link-flow-and-a-sign-in-flow-was-expected)
- [`RETURN_TO_INVALID` — `social.start: returnTo must be a path of this site …`](#return_to_invalid--socialstart-returnto-must-be-a-path-of-this-site--starting-with-a-single---with-no--no-empty-or--segment-and-no-scheme)
- [The provider's avatar never shows](#the-providers-avatar-never-shows)
- [`PROVIDER_ERROR` — `social.complete: the provider "<name>" failed`](#provider_error--socialcomplete-the-provider-name-failed)
- [`SOCIAL_PROVIDER_UNKNOWN` — `social.start: the user type configures no such social provider`](#social_provider_unknown--socialstart-the-user-type-configures-no-such-social-provider)
- [`janus: social.providers must name at least one provider, or social.resolveProvider must be given`](#janus-socialproviders-must-name-at-least-one-provider-or-socialresolveprovider-must-be-given)
- [`janus: social.resolveProvider must be a function …`](#janus-socialresolveprovider-must-be-a-function-)
- [`janus: social.unverifiedHolder must be 'refuse', 'replace' or a function …`](#janus-socialunverifiedholder-must-be-refuse-replace-or-a-function-)
- [`social.resolveProvider("<name>") must answer a provider …`](#socialresolveprovidername-must-answer-a-provider-)
- [`federatedAmr: …`](#federatedamr-)
- [`SIGN_UP_DISABLED` — `social.complete: nobody holds this account's e-mail, and the user type does not sign strangers up`](#sign_up_disabled--socialcomplete-nobody-holds-this-accounts-e-mail-and-the-user-type-does-not-sign-strangers-up)
- [`EMAIL_NOT_VERIFIED_FOR_LINK` — `social.complete: a user holds this e-mail, and the provider or the account does not vouch for it …`](#email_not_verified_for_link--socialcomplete-a-user-holds-this-e-mail-and-the-provider-or-the-account-does-not-vouch-for-it--sign-in-another-way-then-link-the-account)
- [`SOCIAL_ACCOUNT_TAKEN` — `social.complete: this social account is already linked to another user`](#social_account_taken--socialcomplete-this-social-account-is-already-linked-to-another-user)
- [`SOCIAL_STEP_UP_UNMET` — `social.complete: the provider's answer does not prove the step-up the flow asked for`](#social_step_up_unmet--socialcomplete-the-providers-answer-does-not-prove-the-step-up-the-flow-asked-for)
- [`LAST_SIGN_IN_METHOD` — `social.unlink: this is the user's only way to sign in …`](#last_sign_in_method--socialunlink-this-is-the-users-only-way-to-sign-in--set-a-password-or-link-another-account-first)
- [`EMAIL_UNVERIFIED` — `social.complete: the provider does not vouch for an e-mail, so no account is created`](#email_unverified--socialcomplete-the-provider-does-not-vouch-for-an-e-mail-so-no-account-is-created)
- [`janus: the user type "<name>" configures social and store.socialLinks is missing …`](#janus-the-user-type-name-configures-social-and-storesociallinks-is-missing-)
- [`social.countLinks: store.socialLinks does not implement countSocialLinks …`](#socialcountlinks-storesociallinks-does-not-implement-countsociallinks-)
- [`janus: social.signUp needs a type whose login is its e-mail …`](#janus-socialsignup-needs-a-type-whose-login-is-its-e-mail-)

**Passkeys**
- [`PASSKEY_INVALID` — `passkeys.register: the browser's response did not verify (<reason>) …`](#passkey_invalid--passkeysregister-the-browsers-response-did-not-verify-reason--ask-for-new-options)
- [`PASSKEY_INVALID` — `<call>: name must be 1 to 100 characters once trimmed`](#passkey_invalid--call-name-must-be-1-to-100-characters-once-trimmed)
- [`PASSKEY_INVALID` — `passkeys.signInOptions: rpId is neither the instance's nor a configured legacy one`](#passkey_invalid--passkeyssigninoptions-rpid-is-neither-the-instances-nor-a-configured-legacy-one)
- [`PASSKEY_TAKEN` — `passkeys.register: this credential is already registered`](#passkey_taken--passkeysregister-this-credential-is-already-registered)
- [`PASSKEY_LIMIT` — `passkeys.register: the user already holds <n> passkeys …`](#passkey_limit--passkeysregister-the-user-already-holds-n-passkeys--remove-one-first)
- [`SECOND_FACTOR_NOT_ENROLLED` — `passkeys.registrationOptions: the user has no active TOTP …`](#second_factor_not_enrolled--passkeysregistrationoptions-the-user-has-no-active-totp--a-passkey-is-only-registered-beside-one)
- [`CODE_INVALID` — `secondFactor.confirmPasskey` / `stepUp.confirmPasskey` refused an assertion](#code_invalid--secondfactorconfirmpasskey--stepupconfirmpasskey-refused-an-assertion)
- [`SECOND_FACTOR_NOT_ENROLLED` — `stepUp.request: the user holds no passkey …`](#second_factor_not_enrolled--stepuprequest-the-user-holds-no-passkey-)
- [`CREDENTIALS_INVALID` with `reason: 'passkey'`, and `passkeys.signIn` / `signInOptions` needs `passkeys.firstFactor`](#credentials_invalid-with-reason-passkey-and-the-typeerror-naming-passkeysfirstfactor)
- [`janus: passkeys needs secondFactor …`, `store.passkeys is missing`, `passkeys.rpId` / `origins` / `verifier` …](#janus-passkeys-needs-secondfactor--storepasskeys-is-missing-passkeysrpid--origins--verifier-)

**User events**
- [`[JANUS_EVENT_FAILED] Warning: janus: the events listener failed on <type> <event id> for user <user id>: <name>`](#janus_event_failed-warning-janus-the-events-listener-failed-on-type-event-id-for-user-user-id-name)
- [An event you expected never arrived](#an-event-you-expected-never-arrived)

**Permissions**
- [`PERMISSION_DEPTH` — `can: checking <type>#<permission> crossed more than <n> relations without an answer`](#permission_depth--can-checking-typepermission-crossed-more-than-n-relations-without-an-answer)
- [`permissions: this model was not made by defineModel() …`](#permissions-this-model-was-not-made-by-definemodel--pass-what-definemodel-answered)
- [`permissions: store.<method> is missing`](#permissions-storemethod-is-missing)
- [`can: <type>.<relation> reads <field>, which the object does not carry …`](#can-typerelation-reads-field-which-the-object-does-not-carry--pass-the-loaded-object-spread)
- [`can: <type>.<name> reaches a condition, and no ctx was passed — pass { ctx }`](#can-typename-reaches-a-condition-and-no-ctx-was-passed--pass--ctx-)
- [`list: <type>.<relation> is read from a field, and has no lookup …`](#list-typerelation-is-read-from-a-field-and-has-no-lookup-to-find-the-types-naming-a-subject-of-type-subject-type--)
- [`list: the lookup of <type>.<relation> must answer an array of ids`](#list-the-lookup-of-typerelation-must-answer-an-array-of-ids)
- [`grant: <type>.<relation> is read from <field>; there is nothing to store …`](#grant-typerelation-is-read-from-field-there-is-nothing-to-store--change-the-type-instead)
- [`grant: <type>.<relation> is not held by <holder>`](#grant-typerelation-is-not-held-by-holder)
- [`replace: the subjects must be an array`](#replace-the-subjects-must-be-an-array)
- [Two `replace` calls at once leave the union of their adds](#two-replace-calls-at-once-leave-the-union-of-their-adds)
- [`replace` leaves extra holders on a capped relation store](#replace-leaves-extra-holders-on-a-capped-relation-store)
- [`holders` answers a short or empty page that has a `nextCursor`](#holders-answers-a-short-or-empty-page-that-has-a-nextcursor)
- [Other `can:`, `list:`, `grant:`, `revoke:` and `replace:` messages](#other-can-list-grant-revoke-and-replace-messages)
- [`defineModel: …`](#definemodel-)

**Subjects**
- [`parseTuple: "<text>" is not a relation tuple; expected type:id#relation@subject`](#parsetuple-text-is-not-a-relation-tuple-expected-typeidrelationsubject)
- [`setOf: pass a user or { type, id }, then a relation`](#setof-pass-a-user-or--type-id--then-a-relation)

**Conformance (adapter authors)**
- [`describeJanusStores: no test runner on globalThis …`](#describejanusstores-no-test-runner-on-globalthis--pass-runner--describe-it--under-bun-test-import-them-from-buntest)
- [`[JANUS_TOKEN_STORE_IGNORES_USER_ID] Warning`](#janus_token_store_ignores_user_id-warning-tokensconsumetoken-answered-a-token-of-another-user-although-a-userid-was-given-the-store-ignores-its-fourth-argument-the-call-was-refused-but-the-token-was-spent-put-userid-in-the-consumetoken-condition-and-run-describejanusstores-tokensconsumebound)
- [`tokens.consumeBound` fails](#tokensconsumebound-fails--consumetoken-bound-to-another-user-consumetoken-bound-to-an-empty-id-or-consumetoken-bound-to-the-tokens-own-user)
- [`JANUS_CONFORMANCE_SKIPPED` — `faults not provided: the outage invariant is not proven for this adapter`](#janus_conformance_skipped--faults-not-provided-the-outage-invariant-is-not-proven-for-this-adapter)
- [`the error is named <Class> but is not @softistx/janus's <Class>: two copies of @softistx/janus are installed …`](#the-error-is-named-class-but-is-not-nxgtjanuss-class-two-copies-of-nxgtjanus-are-installed-the-adapter-must-list-it-as-a-peer-dependency-never-a-dependency)
- [`expected <Class>, got <value>`](#expected-class-got-value)
- [`expected null, got undefined — an absence is null; undefined is a store that forgot to answer`](#expected-null-got-undefined--an-absence-is-null-undefined-is-a-store-that-forgot-to-answer)
- [`findUser should answer recoveryCodes [] as [] — never null, never undefined`](#finduser-should-answer-recoverycodes--as---never-null-never-undefined)
- [`reauthenticateSession racing revokeSession: the session should stay revoked — one conditional write, never a read then a write`](#reauthenticatesession-racing-revokesession-the-session-should-stay-revoked--one-conditional-write-never-a-read-then-a-write)
- [`concurrent reauthenticateSession calls: the highest authenticatedAt should win — one atomic merge, never a read then a write`](#concurrent-reauthenticatesession-calls-the-highest-authenticatedat-should-win--one-atomic-merge-never-a-read-then-a-write)
- [`tokens.insertToken: the store could not answer`, in `tokens.everyKind`](#tokensinserttoken-the-store-could-not-answer-in-tokenseverykind)
- [`consumeToken for a signInCode token redeemed as magicLink`, in `tokens.magicLinkKind`](#consumetoken-for-a-signincode-token-redeemed-as-magiclink-in-tokensmagiclinkkind)
- [`consumeToken for a verifyEmail token redeemed as changeEmail`, in `tokens.changeEmailKind`](#consumetoken-for-a-verifyemail-token-redeemed-as-changeemail-in-tokenschangeemailkind)

---

## Sessions

### `session.amr` is `[]` or `isMultiFactor` is false

A session stored before `amr` existed reads `amr: []`, and `signInProven` records
nothing (the proof is the application's). A step-up adds its methods, so the
session reads right after the user proves again. A custom store must write and
read `SessionRecord.amr` and honour the third argument of `reauthenticateSession`
(the conformance cases `sessions.amr` and `sessions.reauthenticateMerge` check it).

## Background work

### `<name> failed in the background: <error>`

**When:** a task given to `background().run` reads something tied to the request (a body stream, a transaction, a scoped connection, a `Request`) and logs `<name> failed in the background: …` with a closed or already-read message.
**Why:** `run` starts the task after the response is on its way, so a resource the framework closes with the response is gone when the task reads it. Janus only logs the failure; it cannot tell it from any other.
**Fix:** read what the task needs before the response, and capture plain values; open long-lived resources (a client, a pool) in the task or share them.

```ts
const to = user.email; // read now
jobs.run('reset mail', () => sendResetMail(to, token)); // not request.json() or tx.query() inside
```

A runner lives for the process: do not create one per request, or `settled()` waits only for that request's tasks.

## Installing @softistx packages

### `error: GET https://registry.npmjs.org/@softistx%2fjanus - 401` (or `404 Not Found`) on `bun add` / `bun install`

The `@softistx/janus*` packages are public on registry.npmjs.org: installing
them needs no token and no scope mapping. A 401 or 404 means something still
sends the request elsewhere. The causes, in the order to check them:

- **A stale `@softistx` scope.** A `bunfig.toml` `[install.scopes]` entry or an
  `.npmrc` line mapping `@softistx` to another registry (a retired private
  one, with a token that is unset or expired) sends every `@softistx` request
  there. Remove the entry and the packages resolve from registry.npmjs.org:

  ```toml
  # delete this from bunfig.toml
  [install.scopes]
  "@softistx" = { url = "https://registry.example.test/", token = "$REGISTRY_TOKEN" }
  ```

- **The lockfile still names another registry.** A `bun.lock` entry whose
  tarball URL is `https://npm.pkg.github.com/download/…` or
  a private registry's URL keeps installing from there. Check
  `grep -c "npm.pkg.github.com\|npm.softistx.com" bun.lock`; when it is not 0,
  delete those entries (or the lockfile) and run `bun install` again so they
  re-resolve from registry.npmjs.org.
- **The version is not on npmjs.** `npm view @softistx/janus versions` lists
  what is published; a 404 on a version older than the first npmjs one means
  the range must move up to a version that is.

## Install and types

### `TS2834: Relative import paths need explicit file extensions in ECMAScript imports when '--moduleResolution' is 'node16' or 'nodenext'.`

**When:** `tsc` on your project, reported inside `node_modules/@softistx/janus/dist/*.d.ts`, once per import line.
**Why:** the declarations import their siblings without an extension (`'./auth/index'`), the way a bundler resolves them. `moduleResolution: "nodenext"` (or `"node16"`) demands an extension on every relative import and is **not supported** by this package.
**Fix:** resolve as a bundler does — Bun, Vite, esbuild and every other bundler already do:

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "module": "preserve",          // or "esnext"
    "moduleResolution": "bundler"
  }
}
```

Do not patch the declarations to add `.js` extensions: that support is out of
scope, and a patched copy breaks on the next install.

### `TS2305: Module '"@softistx/janus"' has no exported member '<name>'.`

**When:** `tsc` on your own file, for an export the README shows — typically `janus`, `createMemoryStores` or `scryptHasher`.
**Why:** the same `moduleResolution: "nodenext"` as above, with `skipLibCheck: true` hiding the `TS2834` errors in the declarations. The `export * from './auth/index'` in the package's entry declaration does not resolve, so everything it re-exports is missing.
**Fix:** `"moduleResolution": "bundler"`, as in the entry above.

### `error instanceof StoreFailure` is `false` for an outage

**When:** at run time, with an adapter from another package (`@softistx/janus-mongo`, or your own). An outage is then handled as an unknown error, and a taken login can be reported as an outage.
**Why:** two copies of `@softistx/janus` are installed — the adapter depends on it instead of peering it, or the versions it accepts do not include yours. The adapter throws its copy's `StoreFailure`, and your code tests against the other.
**Fix:** one copy. An adapter lists `@softistx/janus` in `peerDependencies`, never `dependencies`; then check that only one is installed:

```sh
bun pm ls --all | grep @softistx/janus
```

---

## Configuring `janus()`

Every entry here is a `TypeError` thrown by `janus(...)` itself, before any
request. With several user types, the option is prefixed by the type:
`janus: users.staff: password.login …`.

### `createJanusIssuers: …` wiring messages

`createJanusIssuers: resolve must be a function`, `createJanusIssuers: build must be a function`, `createJanusIssuers: cache.max must be a positive integer`, and `createJanusIssuers: resolve must answer null or { issuer, version } with two strings`. All are a `TypeError`. A bad `cache.idle` fails with `cache.idle: …`, the duration message.

**When:** the options are wrong at wiring time, or `resolve` answered something other than `null` or an object with a non-empty string `issuer` and a string `version` (a numeric `updatedAt` is the usual one).

**Fix:** answer the two strings.

```ts
resolve: async (request) => {
	const tenant = await tenants.byHost(new URL(request.url).host);
	return tenant === null ? null : { issuer: tenant.id, version: String(tenant.updatedAt) };
},
```

An instance that keeps answering with an old configuration is a `version` that did not change: bump it whenever the tenant changes, or call `issuers.evict(issuer)`. See [Several issuers](guide/issuers.md).

### `janus: pass either user (one user type) or users (several user types), and exactly one of them`

**When:** `janus({...})`, with both `user` and `users`, or neither.
**Why:** `user` is the shorthand for one user type; `users` declares several, each with its own schema and options. The two cannot be mixed.
**Fix:**

```ts
// One user type
janus({ user: User, password: { login: 'email' }, store, hasher });

// Several
janus({
  users: {
    patient: { schema: Patient, password: { login: 'email' } },
    staff: { schema: Staff, password: { login: 'username' } },
  },
  store,
  hasher,
});
```

### `janus: user must be a Standard Schema — a Zod 4, Valibot or ArkType schema`

With several types: `janus: users.<type>: schema must be a Standard Schema — a Zod 4, Valibot or ArkType schema`.

**When:** `janus({...})`.
**Why:** the value has no `['~standard'].validate`. It is a plain object, a TypeScript type used as a value, or a schema from a library version that does not implement [Standard Schema](https://standardschema.dev).
**Fix:** pass the schema object itself:

```ts
import { z } from 'zod'; // Zod 4
const User = z.object({ email: z.email(), name: z.string() });
janus({ user: User, password: { login: 'email' }, store, hasher });
```

### `janus: a user type signs in with a password and no hasher is wired — pass hasher: scryptHasher(), or bunHasher() on Bun. There is no silent fallback`

**When:** `janus({...})`, when a type has `password` and the configuration has no `hasher`.
**Why:** picking a hashing algorithm for you would be a silent choice about your users' passwords.
**Fix:**

```ts
import { janus, scryptHasher } from '@softistx/janus';

janus({ user: User, password: { login: 'email' }, store, hasher: scryptHasher() });
```

### `bunHasher: Bun.password is not available — this runtime is not Bun; wire scryptHasher() instead`

**When:** calling `bunHasher()` under Node, or in a test runner that is not Bun.
**Why:** `bunHasher()` is argon2id through `Bun.password`, which only Bun provides.
**Fix:** `scryptHasher()` runs on both. To keep verifying argon2id hashes written under Bun while running on Node, you need a verifier for the `$argon2id$` prefix of your own in `verifiers`.

```ts
const hasher = typeof Bun === 'undefined' ? scryptHasher() : bunHasher();
```

### `scryptHasher: cost is log2(N), an integer from 10 to 20 — 17 is the recommended value`

**When:** `scryptHasher({ cost })`.
**Why:** `cost` is the exponent, not N: `cost: 131072` asks for 2^131072.
**Fix:** leave it out in production (17). In tests, `scryptHasher({ cost: 10 })` is fast and still runs every line.

### `scryptHasher: concurrency is how many hashes may run at once, an integer from 1 to 64 — 2 is the default`

Also: `bunHasher: concurrency is how many hashes may run at once, an integer from 1 to 64 — 4 is the default`.

**When:** `scryptHasher({ concurrency })` or `bunHasher({ concurrency })`.
**Why:** each `hash` and `verify` holds memory while it runs (about 128 MiB for scrypt, 64 MiB for argon2id), so the hasher runs at most `concurrency` at once and queues the rest. The value must be an integer from 1 to 64.
**Fix:** leave it out (2 for scrypt, 4 for argon2id, about 256 MiB at most), or pass an integer in range.

### `janus: two hashers claim the prefix "<prefix>" — which one verifies would depend on their order`

Also: `janus: every hasher needs a non-empty prefix`.

**When:** `janus({...})` with `verifiers`.
**Why:** a stored hash is verified by the hasher whose `prefix` it starts with. Two hashers with one prefix — typically `hasher` repeated in `verifiers` — would make that depend on list order.
**Fix:** `hasher` already verifies its own hashes; `verifiers` only lists the *other* formats your database holds.

```ts
janus({ ..., hasher: scryptHasher(), verifiers: [legacyBcrypt] }); // not [scryptHasher(), legacyBcrypt]
```

### `janus: store.<slot> has no method <method>, which the port requires`

Also: `janus: store.<slot> is missing`, `janus: store must be an object with users, sessions and tokens`, `janus: store.sessions.deleteExpiredSessions must be a function or absent`, `janus: store.tokens.deleteExpiredTokens must be a function or absent`, `janus: store.users.findUsers must be a function or absent`.

**When:** `janus({...})`, from JavaScript or with a store typed loosely. TypeScript refuses a partial store at compile time and names the method.
**Why:** `store` is `{ users, sessions, tokens }`, and each slot must answer every method of the port. Three methods are optional — `sessions.deleteExpiredSessions`, `tokens.deleteExpiredTokens` and `users.findUsers` — and each is absent, or a function: a value in its place (`findUsers: true`, a property copied from a config) is a wiring mistake, not an absent capability.
An adapter written for an earlier `@softistx/janus` reports the method a later
release added to the port: `store.tokens has no method countAttempt` for one
written against 0.3 (the method came in 0.4), and
`store.tokens has no method spendUserTokens` for one written against 0.6 (the
method came in 0.7), and `store.sessions has no method reauthenticateSession`
for one written against 0.11 (the method came in 0.12).

**Fix:** pass the three stores, whole:

```ts
import { createMemoryStores, janus } from '@softistx/janus';

janus({ ..., store: createMemoryStores() });
```

Upgrade the published adapter to the release that implements all three —
`@softistx/janus-drizzle` 0.5, `@softistx/janus-mongo` 0.6, `@softistx/janus-redis` 0.4:

```bash
bun add @softistx/janus@^0.12 @softistx/janus-drizzle@^0.5 # or @softistx/janus-mongo@^0.6, @softistx/janus-redis@^0.4
```

Your own adapter implements them as
[`TokenStore.countAttempt`](guide/adapters.md#tokenstorecountattempt),
[`TokenStore.spendUserTokens`](guide/adapters.md#tokenstorespendusertokens) and
[`SessionStore.reauthenticateSession`](guide/adapters.md#sessionstorereauthenticatesession)
set out, then runs the conformance suite.

### `janus: relations must be a relation store — relations.deleteEntity is missing`

**When:** `janus({ ..., relations })`.
**Why:** `relations` takes the **relation store** — the same one `permissions()` takes as `store` — not what `permissions()` answers, nor the model.
**Fix:**

```ts
import { createMemoryRelations, permissions } from '@softistx/janus/permissions';

const relations = createMemoryRelations();
const auth = janus({ ..., relations });            // deleting a user deletes their tuples
const access = permissions({ model, store: relations });
```

### `janus: password.login must name a top-level field of the schema, such as "email"`

Also `janus: email must name a top-level field of the schema, such as "email"`, and `janus: password.login: "<field>" is a field janus sets itself`.

**When:** `janus({...})`, from JavaScript; TypeScript refuses these on the `login` or `email` key first.
**Why:** a login and an e-mail are top-level fields of your schema, by name — not a path (`'contact.email'`), and not a field janus sets (`id`, `type`, `active`, `version`, …).
**Fix:**

```ts
janus({ user: z.object({ username: z.string() }), password: { login: 'username' }, ... });
```

### `janus: password.login "<field>" did not name a string in validated <type> fields — it must name a required string field`

**When:** `signUp`, `create` or `update`, when the validated fields have no string at the login field.
**Why:** the login field is optional or not a string in the schema. TypeScript refuses that shape at compile time; a schema typed loosely gets here.
**Fix:** make the login a required string: `username: z.string()`, not `z.string().optional()`.

### `janus: the user type "<name>" must be a camelCase name — letters and digits, starting with a letter`

Also `janus: "<name>" cannot name a user type — janus() answers a method of that name` and `janus: users declares no user type`.

**When:** `janus({ users: {...} })`.
**Why:** each type becomes a property of what `janus()` answers — `auth.staff` — so it must be a name, and not one of the shared methods (`authenticate`, `signOut`, `signOutEverywhere`, `findUser`, `getUser`, `cookie`, `collectExpired`, `types`, `avatar`, `changeEmail`, `verifyEmail`, `resetPassword`).
**Fix:** `users: { staffMember: {...} }`, not `'staff-member'`, `cookie` or `changeEmail`.

### `janus: session.lifespan: "<value>" is not a duration; write a number followed by ms, s, m, h or d — for example "15m" or "720h"`

The same for `session.renewAfter`, `session.absolute`, `tokens.verifyEmail`, `tokens.resetPassword`, `tokens.signInCode`, `tokens.magicLink`, `tokens.stepUp`, `tokens.changeEmail`, `secondFactor.challenge` and `signIn.throttle.window` — and, at call time rather than in `janus()`, `assertFresh: maxAge: "<value>" is not a duration; …`, from a `maxAge` written wrong. Also `<option>: a duration must be above zero` and `<option>: a duration in milliseconds must be a finite number above zero`.

**When:** `janus({...})`.
**Why:** a duration is a number of milliseconds, or a number followed by one unit. `'30 m'` compiles — TypeScript's `${number}` accepts the space — and is refused here.
**Fix:**

```ts
janus({ ..., session: { lifespan: '8h', renewAfter: '30m' }, tokens: { resetPassword: '1h' } });
```

### `janus: cookie.sameSite "none" requires cookie.secure — browsers refuse the cookie otherwise`

Also `janus: cookie.name must be a cookie-name token — letters, digits and !#$%&'*+-.^_\`|~, with no space, ";" or "="`.

**When:** `janus({ ..., cookie })`.
**Why:** browsers drop a `SameSite=None` cookie that is not `Secure`, so every sign-in would silently fail to stick.
**Fix:** keep `secure: true` with `sameSite: 'none'`, or use the default `sameSite: 'lax'` when the site and the API share a site.

### `janus: secondFactor.issuer must name your application — the authenticator app shows it beside the account`

**When:** `janus({ ..., secondFactor })`, when `issuer` is missing, is not a string, or is blank.
**Why:** the issuer is the label the authenticator app shows beside the account. Without it, a user with several accounts in the app cannot tell which code is yours.
**Fix:**

```ts
janus({ ..., secondFactor: { issuer: 'Acme', keys } });
```

### `janus: secondFactor.keys: the key "<id>" is not 32 bytes in base64 — make one with openssl rand -base64 32`

Also:

- `janus: secondFactor.keys: expected at least one key — [{ id, key }], the first seals`
- `janus: secondFactor.keys: every key needs an id of letters, digits, _ and -, at most 64 of them`
- `janus: secondFactor.keys: two keys have the id "<id>"`
- `janus: secondFactor.keys: entry <n> is not 32 bytes in base64 …` and `entry <n> has the id of an earlier entry`: an id of 43 characters or more may be a key written first (`key:id`), so the message names the entry by position and never echoes it. The same holds for `janus: devices.keys`.
- `parseSealingKeys` alone: `<where>: entry <n> has an id that looks like key material — write id:key, the id first` (its ids stop at 42 characters; `janus()` takes 64)
- From `parseSealingKeys`, prefixed with its `where` option (`parseSealingKeys` when none is given), in place of `janus: secondFactor.keys`:
  - `<where>: entry <n> is not id:key — "id:key,id:key", the first seals`
  - `<where>: the key "<id>" is refused here — make a real one with openssl rand -base64 32` (the id is in its `refuse` list)
  - `<where>: expected a string — "id:key,id:key"`
- `sealerFor: …`: the same key-list messages as above, prefixed `sealerFor:` in place of `janus: secondFactor.keys:`
- `sealerFor: purpose must be a well-formed string of 1 to 256 characters`: an empty, longer or badly formed (NUL, lone surrogate) purpose
- `sealerFor: seal(id, plaintext) takes two strings`: `seal` was called with a non-string
- `sealerFor: seal(id, plaintext) takes a well-formed id and a non-empty, well-formed plaintext`
- `signToken: …` / `verifyToken: …`: the same key-list messages, prefixed with the function's name; `signToken: purpose must be a well-formed string of 1 to 256 characters`; `signToken: expiresIn: …` for a duration that is not above zero or not written like `"15m"`
- `signToken: the payload must be a JSON value`: the payload is `undefined`, a function or a symbol
- `signToken: the token is over 8 KiB; keep the payload small`: put an id in the payload and look the rest up
- Warning `JANUS_SEALER_UNKNOWN_KEY` (not an error): `unseal` was given a value sealed with a key id the sealer no longer holds, and answered `null`. Put the key back until every value is sealed again (`needsReseal`). For TOTP secrets, `secondFactor.reseal` seals them again in batches (see Rotating the keys in the second-factor guide).

**When:** `janus({ ..., secondFactor })`, or `sealerFor(keys, purpose)`.
**Why:** every TOTP secret is sealed with AES-256-GCM before a store sees it, and that takes a 32-byte key: 43 characters of base64 or base64url, with or without the trailing `=`. A hex key (64 characters), a passphrase, or an environment variable that is not set is refused. The id is written into every secret the key seals, so it is short, plain, and names one key only.
**Fix:** make each key once and keep it with your other secrets:

```sh
openssl rand -base64 32
```

When the keys live in one variable, `"id:key,id:key"`, read them with `parseSealingKeys` instead of splitting by hand: it applies the same rules at start, names the variable with `where`, and never echoes a key.

```ts
import { parseSealingKeys } from '@softistx/janus';

const keys = parseSealingKeys(process.env.TOTP_KEYS ?? '', { where: 'TOTP_KEYS', refuse: ['dev'] });
```

```ts
janus({
  ...,
  secondFactor: {
    issuer: 'Acme',
    keys: [{ id: 'k2026a', key: process.env.TOTP_KEY_K2026A ?? '' }], // the first key seals
  },
});
```

### `janus: devices.keys: expected at least one key — [{ id, key }], the first seals`

Also:

- `janus: devices.keys: every key needs an id of letters, digits, _ and -, at most 64 of them`
- `janus: devices.keys: two keys have the id "<id>"`, and `entry <n> …` by position for an id of 43 characters or more (a swapped `key:id`; never echoed)
- `janus: devices.keys: the key "<id>" is not 32 bytes in base64 — make one with openssl rand -base64 32`

**When:** `janus({ ..., devices })`.
**Why:** device tokens are signed with these keys, in the format of
`secondFactor.keys`: a list of at least one `{ id, key }`, the key 32 random
bytes in base64. An empty list, a key from an environment variable that is
not set, a hex key or a passphrase is refused.
**Fix:** make a key of its own — not a sealing key of the second factor's —
and keep it with your other secrets:

```sh
openssl rand -base64 32
```

```ts
janus({
  ...,
  devices: { keys: [{ id: '2026-09', key: process.env.DEVICES_KEY_2026_09 ?? '' }] }, // the first signs
});
```

### `list` with a `namePrefix` finds nobody, or not everybody

**When:** `auth.list({ namePrefix })` answers an empty page, or misses users you can see.

**Why:** the prefix is compared with the user's folded display name, the field `displayName` names (`name` when absent). Three causes: the schema calls the field something else (`fullName`) and `displayName` is not set; the name is not a string; or the user was written before `nameKey` existed (0.66 for `@softistx/janus`) and has not been written since. A prefix is the start of the whole name, not of a word.

**Fix:** set `displayName: 'fullName'`, and backfill the older users once ([PostgreSQL](../../janus-drizzle/docs/guide/migrations.md#to-024-a-name-key-on-users), [MongoDB](../../janus-mongo/docs/guide/sync.md#backfilling-name-keys)). A store of your own that ignores `UserFilter.namePrefix` lists everyone instead: run the conformance suite.

### `"hasSecondFactor" is a field janus sets itself; rename it`

**When:** `tsc`, on the `janus({...})` call, when your schema declares a `hasSecondFactor` field. This version added it to the fields janus sets on every user.
**Why:** `user.hasSecondFactor` is janus's own answer: whether the user's second factor is active. A field of yours with that name would be shadowed. From JavaScript, a validated input holding it is refused with `USER_INVALID` and the issue `set by janus, not by a request`.
**Fix:** rename the field in your schema, and read `user.hasSecondFactor` for janus's answer.

### `"avatar" is a field janus sets itself; rename it`

**When:** `tsc`, on the `janus({...})` call, when your schema declares an `avatar` field. 0.29 added it to the fields janus sets on every user.
**Why:** `user.avatar` is janus's own answer: `{ id, updatedAt }` for the image the application chose, or `null`. A field of yours with that name would be shadowed. From JavaScript, a validated input holding it is refused with `USER_INVALID` and the issue `set by janus, not by a request`.
**Fix:** rename the field in your schema (`photoUrl`, say), and read `user.avatar` for janus's answer. `avatar` is also a reserved **user type** name, since the root answers `auth.avatar.set`: a type called `avatar` is refused the same way as one named like a method.

Values already stored under the old name stop being read, since `user.avatar` is janus's now. Move them **before** deploying, and deploy `@softistx/janus` with its store adapter together (an older adapter returns no avatar slot):

```js
// MongoDB
db.users.updateMany(
  { 'fields.avatar': { $exists: true } },
  { $rename: { 'fields.avatar': 'fields.photoUrl' } },
);
```

```sql
-- PostgreSQL, @softistx/janus-drizzle: the fields are the jsonb column "users"."fields"
UPDATE "users"
SET "fields" = ("fields" - 'avatar') || jsonb_build_object('photoUrl', "fields" -> 'avatar')
WHERE jsonb_exists("fields", 'avatar');
```

The move overwrites a target key a row already holds: pick a name no row uses, or check first.

### `janus: events must be a function that takes a user event — webhooks({ … }) from @softistx/janus-webhooks, or your own`

**When:** `janus({ events })` with something other than a function — most often an object of functions, one per event type.
**Why:** `events` is one listener, called with every user event; the event's `type` says which.
**Fix:** pass one function, and switch on `type`:

```ts
janus({
  ...config,
  events(event) {
    if (event.type === 'user.created') return welcome(event.userId);
  },
});
```

### `janus: signIn.throttle` wiring messages

`TypeError`, at `janus()`: `janus: signIn must be an object — { throttle }`,
`janus: signIn.throttle must be { attempts, window }, or false to count
nothing`, `janus: signIn.throttle.attempts must be a whole number above
zero`, and a `janus: signIn.throttle.window` that is not a duration.
**Fix:** `signIn: { throttle: { attempts: 10, window: '15m' } }` — the
defaults — or `signIn: { throttle: false }` to count nothing.

### `janus: mail.throttle` wiring messages

`TypeError`, at `janus()`: `janus: mail must be an object — { throttle }`,
`janus: mail.throttle must be { attempts, window }, or false to count
nothing`, `janus: mail.throttle.attempts must be a whole number above zero`,
and a `janus: mail.throttle.window` that is not a duration.
**Fix:** `mail: { throttle: { attempts: 5, window: '10m' } }` — the defaults —
or `mail: { throttle: false }` to count nothing.

### `janus: secondFactor.throttle must be { attempts, window }, or false to count nothing`

`TypeError`, at `janus()`.

**When:** `secondFactor.throttle` is set to something that is neither an object nor `false` — `true`, a number, a string.
**Why:** the option bounds the codes one account may try at the second step of a sign-in, across all its challenges. It takes its limits as an object, or `false` to count nothing; `true` says nothing about how many.
**Fix:**

```ts
janus({
  // ...
  secondFactor: {
    issuer: 'My App',
    keys,
    throttle: { attempts: 10, window: '15m' }, // the defaults; `false` counts nothing
  },
});
```

The window is separate from the one `regenerateRecoveryCodes` uses. A `secondFactor.throttle.window` that is not a duration is refused with the duration messages (see the `maxAge` entries above).

### `janus: secondFactor.throttle.attempts must be a whole number above zero`

`TypeError`, at `janus()`.

**When:** `secondFactor.throttle.attempts` is `0`, negative, fractional, `NaN`, or a string such as `'10'`.
**Why:** the count is compared with a whole number of codes tried; anything else could never trip or never reset.
**Fix:**

```ts
janus({
  // ...
  secondFactor: { issuer: 'My App', keys, throttle: { attempts: 10 } },
});
```

To remove the limit, use `throttle: false` and rate-limit the account yourself; `attempts: 0` is refused.

### `janus: tokens.<flow> is 5m, shorter than mail.throttle.window, 10m …`

A warning, not an error: `janus()` returns, and emits through
`process.emitWarning` with the code `JANUS_THROTTLE_WINDOW`, once per call. The
text, here for `tokens.signInCode: '5m'` with the default window:

```
janus: tokens.signInCode is 5m, shorter than mail.throttle.window, 10m — past the limit the last token sent can expire before the refusal ends. Set mail.throttle.window to 5m or less, or raise tokens.signInCode to 10m or more.
```

With several flows shorter than the window, one warning lists each
(`tokens.magicLink is 2m, … ; tokens.stepUp is 30s, …`). **Why:** a request the
mail throttle refuses spends nothing, so the last link or code sent still works,
but only until it expires; with a lifetime shorter than the window it can lapse
while the visitor is still refused. **Fix:** make the window no longer than the
shortest lifetime, or raise the lifetime:

```ts
janus({ user, store, tokens: { signInCode: '5m' }, mail: { throttle: { window: '5m' } } });
```

A runtime without `process.emitWarning` stays silent. Silence it with
`node --disable-warning=JANUS_THROTTLE_WINDOW`.

### Other `janus:` wiring messages

| Message | Fix |
| --- | --- |
| `janus: expected a configuration object` | Pass an object to `janus()`. |
| `janus: password.minLength must be an integer of at least 1` | `password: { login: 'email', minLength: 12 }`. |
| `janus: apiKeys.prefix must be lowercase letters and digits, starting with a letter, at most 16 characters, ending in "_"` | `apiKeys: { prefix: 'sl_', … }`. |
| `janus: apiKeys.lifetimes must list at least one lifetime …` | List the lifetimes a key may have: `lifetimes: ['30d', '90d']`. There is no default and no unlimited key. |
| `janus: apiKeys.lifetimes: "<value>" is under one day …` | Each lifetime is at least `'1d'`. |
| `janus: apiKeys.maxActive must be an integer from 1 to 100` | `maxActive: 10`. |
| `janus: apiKeys.types: "<name>" is not a user type of this instance` | Name types declared in `user`/`users`, or leave `types` out for every type. |
| `janus: apiKeys.store: the API key store has no method <method> …` | Pass `createMemoryApiKeys()` or an adapter's `ApiKeyStore`; it is not a slot of `store`. |
| `janus: password.normalize must be "none", "lowercase", "lowercaseTrim", "nfkcLowercaseTrim" or a function` | One of those names, or `(login) => string`. |

---

## API keys

### `API_KEY_LIMIT` — `apiKeys.create: the user already holds <n> API keys — revoke one first`

`ApiKeyLimitError`, 409, carrying `maxActive`.

**When:** `apiKeys.create` for a user with `maxActive` standing keys (not revoked, not lapsed).
**Why:** the user's standing keys were counted before anything was written and already reached the limit. (Two creations racing at the limit are both refused too: each key is inserted, the keys are counted again, and the new one is revoked.)
**Fix:** answer 409 with `maxActive`; the user revokes a key (`apiKeys.revoke(id, { owner })`) or waits for one to lapse, or raise `apiKeys.maxActive` (at most 100).

For service keys the same error answers `apiKeys.createService`, `apiKeys.createServiceAsSystem` and `apiKeys.rotateOwned` (`service.maxActive`, default 10). A key still in its grace period after a rotation counts, since its token works: rotating again and again fills the limit with keys in grace until they lapse, so revoke the old key (`revokeOwned`) or wait for its grace to end. `grace` is capped by `service.maxGrace` (`'7d'`); a longer one is `API_KEY_INVALID` with `field: 'grace'`.

### `API_KEY_REFUSED` — `apiKeys.createService: the application refused this service key`

`ApiKeyRefusedError`, 403, carrying `userId`.

**When:** `apiKeys.createService` when `apiKeys.service.authorize` answered `false`.
**Why:** the application's hook decided that this user may not make a service key for this owner with these scopes. The check runs after the step-up and before anything is written.
**Fix:** answer 403 and show nothing more; if the user should have been allowed, fix the hook (it gets `{ user: { id, type }, owner, scopes }`). A missing `lifetime: 'never'` entry in `apiKeys.lifetimes`, a missing `apiKeys.service` block, or a store without the `bound` capability are not this error: they are `API_KEY_INVALID` (`field: 'lifetime'`) and `TypeError`s at the call. A service key authenticates only to `authenticate(request, { apiKey: true, service: true })`; without `service: true` it answers `null` (anonymous). See [Service keys](guide/api-keys.md#service-keys).

### `API_KEY_REFUSED` — `apiKeys.createServiceAsSystem: the application refused this service key`

`ApiKeyRefusedError`, 403, with no `userId` (the actor is not a user).

**When:** `apiKeys.createServiceAsSystem` when `apiKeys.service.authorizeSystem` answered `false`, or when it is not configured (the message then ends `(apiKeys.service.authorizeSystem is not configured)`).
**Why:** a system caller is refused until the application opts in; the member `authorize` hook is never asked. A hook that throws is not this error: its own error propagates and nothing is written.
**Fix:** add `apiKeys.service.authorizeSystem: ({ actor, owner, scopes }) => isKnownOperator(actor)`; answer 403 on a refusal.

### `API_KEY_NOT_STANDING` — `apiKeys.rotateOwned: the service key is revoked, expired or already replaced`

`apiKeys.updateOwned: the service key is revoked, expired or already replaced` (the same message, prefixed with the call that threw: `updateOwned` or `rotateOwned`). `ApiKeyNotStandingError`, 409.

**When:** `apiKeys.updateOwned` or `apiKeys.rotateOwned` on a service key that was revoked, has lapsed, or was already replaced by a rotation (its `replacedBy` is set).
**Why:** only a standing key can be edited or replaced. A key in its grace period after a rotation is already replaced, so a second rotation of it is refused too; so is the loser of two rotations that raced (its new key is revoked again, the winner's stands).
**Fix:** answer 409, reload the owner's keys (`listOwned`) and act on the replacement, `apiKey.replacedBy` on the old key naming it. An id that is no service key of that owner is `NOT_FOUND`, not this error. See [Editing and rotating a service key](guide/api-keys.md#editing-and-rotating-a-service-key).

### `API_KEY_INVALID` — `apiKeys.create: name must be 1 to 100 characters once trimmed` / `lifetime is not one of the configured lifetimes`

`ApiKeyInvalidError`, 400, carrying `field`: `'name'` or `'lifetime'` (`'actor'` for `apiKeys.createServiceAsSystem: system.actor must be a string of 1 to 200 characters naming the caller` when `system.actor` is not a string of 1 to 200 characters; and `'scopes'` or `'bound'`, [below](#api_key_invalid-with-field-scopes-or-bound)).

**When:** `apiKeys.create`, `createService` or `rotateOwned` (the message names its own call; `field: 'grace'` for `rotateOwned` only) with a blank or over-long name, or one holding a NUL or a lone surrogate, or a lifetime not among `apiKeys.lifetimes` (compared as a duration: `'720h'` is `'30d'`).
**Fix:** answer 400 with `field`; offer the user the configured lifetimes only.

For `createService` and `rotateOwned`, `field: 'expiresAt'` means the exact expiry is not a valid `Date` after now, or was given together with a `lifetime` (pass one of the two). `field: 'lifetime'` with "give a lifetime or an expiresAt" is neither given on `createService`, or `rotateOwned` of a never-expiring key when `lifetimes` lacks `'never'`. Janus sets no window on it: check your own minimum and maximum before the call, and compare against the server's clock.

### `STEP_UP_REQUIRED` with `reason: 'apiKey'`

**When:** `apiKeys.create`, `createService`, `rotateOwned` or `assertFresh(principal, …)` was given a principal that came in by an API key.
**Why:** a key never proves who anyone is, so it is never fresh and cannot create a key; a step-up does not help it. `apiKeys.create`, `createService` and `rotateOwned` can also answer `STEP_UP_REQUIRED` to a session without `reason`: the password was written after that session proved who it is (a reset or `changePassword`), or the session ended meanwhile (a reset or a first proof of the e-mail), and the key just made was revoked. Sign in again or confirm a step-up, then create the key.
**Fix:** create keys from a signed-in session. Without `reason: 'apiKey'`, the session is merely stale: ask for a [step-up](guide/step-up.md).

### `TS2769: No overload matches this call` on `authenticate(request, { apiKey })`

**When:** the option is not the literal `true`, for example `authenticate(request, { apiKey: wantsKey })` with `wantsKey: boolean`. TypeScript reports `Type 'boolean' is not assignable to type 'true'` (and `'false'` for the first overload).
**Why:** `authenticate` has two overloads. Without the option, or with `apiKey: false`, it answers `Authenticated | null`; with `apiKey: true` it answers `Principal | null`, whose `via` tells a session from a key. A `boolean` is neither, so the type of the answer would be a guess.
**Fix:** branch on the condition and call with a literal each way:

```ts
const principal = wantsKey
	? await auth.authenticate(request, { apiKey: true })
	: await auth.authenticate(request);
```

### A valid API key answers `null` (anonymous)

**When:** a script sends `Authorization: Bearer sl_…` and `authenticate` answers `null`.
**Why:** keys are opt-in per call. Without `apiKey: true`, a key-shaped bearer is anonymous. A key is read from `Authorization: Bearer` and nowhere else: one sent in the session cookie or in `X-Session-Token` is not a key, and is anonymous. Otherwise the key is revoked or lapsed, its user is inactive, of a type outside `apiKeys.types` or other than `options.type`, or the token was cut or altered (it must be the prefix, 32 hex characters, `_`, 43 characters).
**Fix:** `await auth.authenticate(request, { apiKey: true })` on the routes meant for scripts, and send the key as `Authorization: Bearer sl_…`; check the key with `apiKeys.list(user)`. A store outage is not `null`: it rejects with `STORE_FAILED`. `apiKey: true` on an instance wired without `apiKeys` is a `TypeError`.

### `JANUS_API_KEY_REVOKE_FAILED` process warning

**When:** `apiKeys.create` stored a key, then one of its checks after the insert failed (a refusal, such as a race at `maxActive`, or a store outage), and revoking the key failed too. Node prints `janus: an API key could not be revoked after its creation failed: <error name>` with the code `JANUS_API_KEY_REVOKE_FAILED`; the original error is still thrown.
**Why:** the token is only answered when the checks pass, so nobody holds it. The key may still stand, though, and holds one of the user's `maxActive` slots until it lapses.
**Fix:** revoke it through `apiKeys.revoke` (find it with `apiKeys.list(user)`; a key never used and not named by the user is the one), and look at the store outage behind the warning:

```ts
const { items } = await auth.apiKeys.list(user); // oldest first
const stuck = items.findLast((key) => key.lastUsedAt === null && key.revokedAt === null);
if (stuck) await auth.apiKeys.revoke(stuck.id, { owner: user });
```

### `JANUS_API_KEY_REVOKE_FAILED` for a service key

`janus: a service key could not be revoked after its creation failed: <error name>`

**When:** `apiKeys.createService` or `apiKeys.rotateOwned` inserted a key, then a check after the insert failed (a refusal, a race at `maxActive`, a failed claim of the old key, or a store outage), and revoking the new key failed too. The original error is still thrown.
**Why:** the token is only answered when the checks pass, so nobody holds it, but the key still stands and holds one of the owner's `maxActive` slots until it lapses.
**Fix:** find it with `apiKeys.listOwned(owner)` (the newest key never used) and revoke it with `apiKeys.revokeOwned`, and look at the store outage behind the warning.

### `janus: a replaced service key could not be marked revoked; it has lapsed`

Process warning, code `JANUS_API_KEY_REVOKE_FAILED`.

**When:** `apiKeys.rotateOwned` with no grace claimed the old key (its `expiresAt` is now), then marking it revoked failed. The rotation still answers the new key.
**Why:** the claim already lapsed the old key, so it no longer authenticates; only its `revokedAt` stays unset.
**Fix:** none needed for safety; revoke it with `apiKeys.revokeOwned` to record it as revoked, and look at the store outage behind the warning.

### `API_KEY_INVALID` with `field: 'scopes'` or `'bound'`

`apiKeys.create: scopes must be 1 to 32 distinct tokens of 1 to 100 printable characters, with no space, quote or backslash` / `apiKeys.create: bound must be { type, id }, a type of 1 to 64 characters and an id of 1 to 200`.

**When:** `apiKeys.create` with `scopes` that is not an array of 1 to 32 scope tokens (an empty array included), or a `bound` that is not an object with string `type` and `id` of those lengths, or holds a NUL or a lone surrogate. Nothing is written.
**Why:** both come from a request and are stored with the key, so they are checked like `name`.
**Fix:** answer 400 with `field`. Leave `scopes` out for a key that may do everything its user may; do not send `[]`.

### `TypeError: apiKeys.create: the API key store does not implement listBoundApiKeys and revokeBoundApiKeys`

`…, so it cannot keep scopes or a bound object`; the same message prefixed `apiKeys.listBound`, `apiKeys.revokeAllBound` or `apiKeys.list`.

**When:** `create` with `scopes` or `bound`, `listBound` / `revokeAllBound`, or `list(user, { bound })` (an object or `null`), on an instance whose key store lacks the optional `bound` capability.
**Why:** a store without it would drop the fields, and a restricted key would come back as a full one. It is a wiring mistake, so a `TypeError` before anything is written.
**Fix:** use a store that has it (`createMemoryApiKeys()`, `createMongoApiKeys(db)` of `@softistx/janus-mongo`), or add both methods to yours and run `describeApiKeyStores` on it.

### `TypeError: … does not implement listExpiringApiKeys and markApiKeyExpiryNotified`

**When:** `apiKeys.expiring` or `apiKeys.markExpiryNotified` on an instance whose key store lacks the optional `expiryNotice` capability. A `within` that is not a duration (`apiKeys.expiring: within: …`) is a `TypeError` too.
**Fix:** use a store that has it, or add both methods; pass `within` as `'7d'` or a number of milliseconds above zero.

### `assertApiKeyStore`: `has listBoundApiKeys without revokeBoundApiKeys: the bound capability needs both`

The same for `expiryNotice` (`listExpiringApiKeys`, `markApiKeyExpiryNotified`), and `… must be a function or absent` for a method that is set to something else.

**When:** `janus({ apiKeys: { store } })` or `assertApiKeyStore` on a store with half of an optional capability.
**Why:** the core would use the half that is there and fail on the other at the first call.
**Fix:** implement both methods of the pair, or neither.

### `assertApiKeyStore`: `has listUserBoundApiKeys without the bound capability (listBoundApiKeys and revokeBoundApiKeys): the userBound capability needs it`

**When:** `janus({ apiKeys: { store } })` or `assertApiKeyStore` on a store with `listUserBoundApiKeys` but not both methods of `bound`.
**Why:** `userBound` is a filter over the keys `bound` stores; a store that does not keep `bound` has nothing to filter.
**Fix:** implement `listBoundApiKeys` and `revokeBoundApiKeys` too, or drop `listUserBoundApiKeys`: without it `apiKeys.list(user, { bound })` reads the user's keys and filters them.

### `authenticate: apiKey: true needs janus({ apiKeys }) — no API keys are configured`

**When:** `authenticate(request, { apiKey: true })` on an instance wired without `apiKeys`.
**Why:** a wiring mistake, so a `TypeError` rather than anonymous.
**Fix:** add `apiKeys: { store, prefix, lifetimes }` to `janus()`, or drop `apiKey: true`.

---

## Invitations

### `INVITATION_INVALID` — `invitations.preview: this code names no pending invitation`

`InvitationInvalidError`, 400, with `field: 'code'`. The same message comes from `invitations.accept` and `invitations.acceptAs`, with their own prefix (`invitations.accept: this code names no pending invitation`).

**When:** `preview` or `accept` was given a code that names no pending, unlapsed invitation. `accept` also answers it for a deactivated user, when the invitation's version moved under it (a write outside Janus: `revoke` and `resend` refuse a claimed invitation), and when creating the user met a login another user holds (`LOGIN_TAKEN`).
**Why:** the code is unknown or malformed (a link cut by a mail client, a code copied with its trailing characters missing), or the invitation was accepted, revoked, replaced by a newer `issue` (the old link stops working) or has lapsed (`lifetime`, `'7d'` by default). One code covers all of them, but `error.reason` says which: `'unknown'`, `'expired'`, `'accepted'` or `'revoked'` (a code is its holder's own secret, so naming the reason discloses nothing). A deactivated user, a taken login and a lost race stay `'unknown'`, so a response cannot tell which accounts exist. Of two concurrent `accept`s on one code, the loser gets it too. A deactivated user's invitation is refused alike, so the response does not say an account exists; the claim is released.
**Fix:** switch on `error.reason` for a precise message (`expired`: ask for a new link; `accepted`: sign in; `revoked`: contact the inviter; `unknown`: check the link), or answer 400 with a message that fits every cause: "this invitation is no longer valid — ask whoever invited you to send it again". The inviter uses `list(scope)` to see its status and `resend({ id, scope })` for a new code (it also revives a lapsed one). Check the link carries the whole code: `encodeURIComponent(code)` when building it, `searchParams.get('code')` when reading it.

### `INVITATION_INVALID` — `invitations.issue: email must be an address with one "@"` (and the other fields)

`InvitationInvalidError`, 400, with `field`: `'email'`, `'name'`, `'role'`, `'scope'`, `'locale'`, `'ref'`, `'type'` or `'invitedBy'`. For `'type'` the message is `invitations.issue: type must be one of "staff", "guardian"`: with several `invitations.type` listed, `issue` needs one of them.

**When:** `invitations.issue` was given a field it cannot keep: an address without exactly one `@`, a blank or over-long `scope`, `name`, `role`, `locale` or `ref` (1 to 100 characters), or an `invitedBy` that is neither a user, a user id nor `null` (`null` is a system issue; leaving the key out is refused). Nothing was written.
**Why:** the values come from a request and were not checked on the way in.
**Fix:** answer 400 naming `field`, and validate the form before calling `issue`.

### `TypeError` — `invitations.issue: the invitation store did not keep the invitation's type`

A bare `TypeError`, thrown at call time. The full message ends `with several invitation types, the store must keep \`type\` — update the adapter`.

**When:** `invitations.issue` on an instance whose `invitations.type` lists several user types.
**Why:** the `InvitationStore` dropped `InvitationRecord.type` (or changed it) when it kept the invitation: `issue` reads the record back once and finds a different type. Left alone, every invitation would read as the first type listed. This is a defect of the adapter, not of the request.
**Fix:** make `insertInvitation` store `type` as given, `null` included, and return it from `findInvitation` and `findInvitationByCodeHash`. Run `describeInvitationStores` from `@softistx/janus/conformance`: the case `invitations.insert.type` fails on such a store. `@softistx/janus-mongo` and `@softistx/janus-drizzle` keep it from the release that adds it (the Mongo sync and the Drizzle migration come first).

### `PASSWORD_REQUIRED` — `invitations.accept: choose a password to accept this invitation`

`PasswordRequiredError`, 400.

**When:** `invitations.accept` for an invitee who has no usable account yet — nobody holds the address, or a user holds it with an e-mail never proved — and no `password` was given.
**Why:** the password they choose is what they sign in with from now on. An invitee whose address belongs to a proved account that has a password needs none; `preview(code).needsPassword` says which case it is, so the page can show the field before it calls `accept`.
**Fix:** nothing was written and the invitation is still pending: show the password field and call `accept` again with it. Send `password` whenever the form has one; it is ignored for a proved account.

```ts
try {
	return await auth.invitations.accept({ code, password });
} catch (error) {
	if (error instanceof PasswordRequiredError) return Response.json({ code: error.code }, { status: 400 });
	throw error;
}
```

### `PASSWORD_TOO_SHORT` on `invitations.accept`

`CredentialError`, 400, with `minLength`.

**When:** `invitations.accept` with a `password` under the user type's `password.minLength`.
**Why:** the password is checked against the type's policy before any user is made, as `signUp` would. The invitation was claimed first, so it is released on this failure.
**Fix:** no user was made and the invitation is pending again. Answer 400 with `minLength` and let the invitee try again; check the length in the form first.

### `INVITATION_PENDING` — `invitations.issue: another pending invitation holds this scope and address`

`StoreConflict` (`on: 'pending'`), 409.

**When:** `invitations.issue` (or a call to the store) could not take the place of the pending invitation for this scope and address.
**Why:** a scope and address hold one pending invitation, and the store enforces it. `issue` revokes the invitation that was pending when it began and tries again. It surfaces when another `issue` for the same address won the place meanwhile (the loser never revokes that winner, so exactly one invitation stays pending), or when a store is called directly with a write that would make a second one pending.
**Fix:** answer 409 and let the inviter try again; the invitation that won the place stands. Do not call `issue` in a loop for one address.

### `INVITATION_LIMIT` — `invitations.issue: the scope already holds <n> pending invitations — revoke one first`

`InvitationLimitError`, 409, carrying `maxActive`. The message starts `invitations.resend:` for a resend.

**When:** `invitations.issue`, or `resend` of a lapsed invitation, into a scope with `maxPending` invitations that are pending and not lapsed, none of them this address's own.
**Why:** `maxPending` counts pending invitations that have not lapsed, per scope. Re-inviting an address that already has one never hits it: that replaces the old invitation.
**Fix:** answer 409 with `maxActive`; revoke one (`revoke({ id, scope })`), wait for one to lapse, or raise `invitations.maxPending` (at most 10000).

### `TypeError` — `invitations.importHistory: records must be an array` (and the other call shapes)

Also `invitations.importHistory: at most 1000 records per call`, `invitations.importHistory: options must be an object` and `invitations.importHistory: options.dryRun must be a boolean`.

**When:** `invitations.importHistory(records, options)`, before anything is read or written.
**Why:** `records` was not an array (a single record, `null`), held more than 1000 records, or `options` was not `{ dryRun?: boolean }`.
**Fix:** pass an array, cut a bigger import into calls of at most 1000, and pass a real boolean:

```ts
for (let from = 0; from < records.length; from += 1000) {
	await auth.invitations.importHistory(records.slice(from, from + 1000), { dryRun: false });
}
```

### `importHistory` refuses a record: `invalid`, `unknown-type`, `live-pending`, `pending-held`, `duplicate-key`, `key-taken`

Not thrown: the report's item says `outcome: 'refused'` with a `reason`, and the other records go on.

**When:** `invitations.importHistory`, for that record.
**Why:** by `reason`:
- `invalid`: a field is not valid; `field` names it (`key`, `scope`, `email`, `createdAt` outside the years 1970 to 10889, `acceptedAt`, `acceptedBy` that is no Janus user id, …). The value is never echoed.
- `unknown-type`: `type` is not one of `invitations.type`.
- `live-pending`: a `pending` record whose `expiresAt` is still ahead; the invitee may hold a working link. Issue it with `issue`.
- `pending-held`: a `pending` record whose scope and address already hold a pending invitation.
- `duplicate-key`: the scope and `key` appear twice in the call.
- `key-taken`: the scope and `key` were imported before with another `createdAt`; `id` is the stored record's.
**Fix:** correct the field in your data and run again (records already imported are `present`); for `key-taken`, give the same `createdAt` as the first import.

### `INVITATION_NOT_PENDING` — `invitations.resend: the invitation is accepted`

`InvitationNotPendingError`, 409. The message ends with the status (`accepted` or `revoked`) and names `resend` or `revoke`.

**When:** `invitations.resend` or `revoke` on an invitation that has been accepted or revoked. Nothing was written.
**Why:** only a pending invitation — lapsed or not — can be sent again or taken back. A revoked one is final; the invitee is invited with a new `issue`.
**Fix:** answer 409; to invite the person again, `issue` for the same address.

### `INVITATION_REFUSED` — `invitations.accept: the application refused this acceptance`

`InvitationRefusedError`, 403.

**When:** `invitations.accept` with a valid code, and the `invitations.beforeAccept` hook returned `false`.
**Why:** `beforeAccept` runs before the claim, the user, the proof of the e-mail and the password, so nothing was written: the invitation is still pending, no user was made or changed, `onAccepted` did not run.
**Fix:** answer 403 and tell the person what the application checks (the invited person no longer exists, the address is linked elsewhere…). The same code can be accepted once the condition changes. A hook that throws is not a refusal: its error surfaces as it is.

### `INVITATION_REFUSED` — `invitations.acceptAs: the invitation was sent to another address than this user’s`

`InvitationRefusedError`, 403. The message ends `; the invitation is still pending`. `acceptAs` also says `invitations.acceptAs: this user's e-mail is not verified`, and `invitations.acceptAs: the application refused this acceptance` for `beforeAccept`.

**When:** `invitations.acceptAs` for a signed-in user who is not the one of the invitation's user type holding the invited address (case is ignored), or whose address is not verified.
**Why:** holding a code is not enough to join on an account: the account must be the invited address, proved. Nothing was written.
**Fix:** answer 403. Show the invited address (`preview(code).email`) and offer to sign out and sign in with that account, or to verify the address first (`verifyEmail`). The same code works once the condition holds.

### A retry after a failed `onAccepted` answers `signIn`

**When:** `invitations.accept` threw because `onAccepted` threw (the database was down while adding the member, say). The page showed an error, the invitee submitted again with the same code, and the second `accept` answers `{ status: 'signIn' }` — no session, no password asked.
**Why:** the first try did what comes before `onAccepted`: it created the user, proved their e-mail and set the password they chose. Then `onAccepted` threw and the invitation was released, so the code works again. The retry finds a user whose e-mail is proved and, as for any proved account, signs nobody in: an invitation proves the inbox, not who holds the account. `onAccepted` runs again on the retry.
**Fix:** the accept page handles `signIn` after an error as it does at any time: send the person to the sign-in page, where the password they just chose works. Make `onAccepted` safe to run twice for one user.

```ts
const accepted = await auth.invitations.accept({ code, password });
if (accepted.status === 'signIn') return redirect('/sign-in?invited=1'); // the account exists; sign in with your password
```

A retry after the first try failed on `setPassword` itself is different: the user was proved and holds no password, so the retry sets the `password` it is given and answers `signedIn`. Send `password` on every try.

### `JANUS_INVITATION_RELEASE_FAILED` process warning

**When:** `invitations.accept` or `acceptAs` failed after claiming the invitation, and giving the claim back failed too (a store outage).
**Why:** the invitation is left `accepted` although nobody was added to the scope (or, if a newer pending invitation for the same address took the place meanwhile, the old one cannot go back to pending). The error you caught is the first failure; the warning names the second.
**Fix:** look at the store outage behind the warning. Then `issue` the invitation again for the same address: the accepted one is final, and the new invitation has a new code. If a user was created and their e-mail proved, they can also just sign in.

### `janus: invitations …` wiring messages

| Message | Fix |
| --- | --- |
| `janus: invitations must be an object` | `invitations: { store, create, onAccepted }`. |
| `janus: invitations.create must be a function that returns the fields of the user an invitation makes` | `create: (invitation) => ({ email: invitation.email, name: invitation.name })`. |
| `janus: invitations.onAccepted must be a function: where the application adds the new user to the scope` | Pass the function that adds the user to the scope with the invitation's role. |
| `janus: invitations.beforeAccept must be a function that may refuse an acceptance` | `beforeAccept: ({ invitation, user }) => boolean | Promise<boolean>`, or leave it out. |
| `janus: invitations.events must be a function that takes an invitation event` | A function, called once per `invitation.*` event. |
| `janus: invitations.maxPending must be an integer from 1 to 10000` | Or leave it out for no limit. |
| `janus: invitations.type must name the user type an invitation makes: this instance has several` | With `users`, name the type: `type: 'member'`. |
| `janus: invitations.type: "<name>" is not a user type of this instance` | Name a type declared in `user`/`users`. |
| `janus: invitations.type: "<name>" must have no password, or sign in with a password whose login is its e-mail …` | The type needs `password: { login: 'email' }` (an invitee chooses a password for the address they were invited at), or no `password` at all. |
| `janus: invitations.type must be a user type, or a non-empty list of distinct user types` | `type: 'staff'` or `type: ['staff', 'guardian']`, never `[]`. |
| `janus: invitations.type: "<name>" is listed twice` | Each type once. |
| `janus: invitations.store: the invitation store has no method <method> …` | Pass `createMemoryInvitations()` or an adapter's `InvitationStore`; it is not a slot of `store`. |

## Users, sessions and tokens

### A signed-in user is sent to sign in again although the session was used a minute ago

**When:** `session.absolute` is set, and the sign-in is older than the cap.
**Why:** the cap counts from when the session was opened and no use extends it; `authenticate` answers `null` and `stepUp.confirm` rejects with `TOKEN_UNKNOWN`. It also applies to sessions opened before the option was added.
**Fix:** this is the cap working. Send the user to sign in; raise `session.absolute`, or remove it for a sliding-only session.

### `STORE_FAILED` — `<slot>.<method>: the store could not answer`

`StoreFailure`, for example `users.findUserByLogin: the store could not answer`.

**When:** any call that reaches the store — `authenticate`, `signIn`, `get`, `can` — while the database is down, times out, or the adapter throws.
**Why:** a store that cannot answer throws; it never answers `null`. The driver's own error is on `error.cause` — not in the message, because a driver message can hold a connection string, and a connection string holds a password.
**Fix:** answer **503**, and log `cause`. Never map it to 401, 404, `null` or `false`: that turns an outage into a silent lockout, where every user is told they do not exist.

**After a password write** — `resetPassword.confirm`, `changePassword`, `setPassword` — the failure may come from spending the user's reset links and second-factor challenges, which runs after the password is written: the new password is then in place. A `STORE_FAILED` from `changePassword` may therefore follow a written change: check with `signIn` using `next` before retrying. A retried `changePassword` with the old `current` answers `CREDENTIALS_INVALID`; the next `resetPassword.request` spends any link left live.

```ts
import { JanusError } from '@softistx/janus';

try {
  return await auth.authenticate(request);
} catch (error) {
  if (error instanceof JanusError && error.code === 'STORE_FAILED') {
    console.error(error.cause);
    return new Response('Try again shortly', { status: 503 });
  }
  throw error;
}
```

### `STORE_FAILED` — `tokens.insertToken: the store could not answer`, on `changeEmail.send` alone

`StoreFailure`, whose `error.cause` reads `new row for relation "tokens" violates check constraint "tokens_kind"` with `@softistx/janus-drizzle`, or `Document failed validation` with `@softistx/janus-mongo`.

**When:** `changeEmail.send`, on a database not yet migrated for the `changeEmail` token kind; every other call works.
**Why:** `changeEmail` is a token kind of its own, and the adapter's table (drizzle's `tokens_kind` check) or collection validator (mongo's `kind` enum) does not list it yet.
**Fix:** `@softistx/janus-drizzle` 0.8: apply its migration (`drizzle-kit migrate`). `@softistx/janus-mongo` 0.9: run `syncMongoAdapter` once at start-up (`syncMongoStores` for an application that only authenticates, as the sync guide says). Until then answer 503, as for any outage.

### `STORE_FAILED` — `<slot>.<method> answered undefined: an absence is null, so this store forgot to answer`

**When:** with a store you wrote, on the first call to that method.
**Why:** a method that can find nothing must answer `null`. `undefined` is also what a missing `return` produces, so it is treated as a bug in the store, not as "not found".
**Fix:** `return doc ?? null;` — and run `@softistx/janus/conformance` against the store.

### `STORE_FAILED` — `users.findUsers answered no list: an absence is a shorter list, so this store forgot to answer`

**When:** `findMany`, over a users store you wrote that implements the optional `findUsers`.
**Why:** `findUsers` answered `null`, `undefined` or something else than an array. An id nobody holds is left out of the list, and nobody at all is `[]`; anything else is a store that forgot to answer, so it fails rather than read as "nobody".
**Fix:** answer the rows you found, mapped to records — or leave `findUsers` out, and `findMany` reads with `findUser`:

```ts
findUsers: async (ids) => (await db.users.where('id', 'in', ids)).map(toUser), // [] when none
```

### `<call>: ids must be an array of user ids`

A bare `TypeError` — `findMany: …`, or `staff.findMany: …` with several user types.

**When:** `findMany` was given something other than an array: one id, a `Set`, a comma-separated string.
**Why:** `findMany` takes a list; one id is `find`. Only your code passes the wrong shape, and TypeScript refuses it.
**Fix:** pass an array, or use `find` for one id:

```ts
await auth.staff.findMany([...selectedIds]); // from a Set
await auth.staff.find(id);                   // one id
```

### `findMany` answers fewer users than ids

**When:** always, when an id is malformed, unknown, held by a user of another type, or repeated.
**Why:** `findMany` leaves out what `find` answers `null` for, and answers a repeated id once — it never puts `null` in a place. Reading `users[i]` as the user of `ids[i]` then shows one row's account on another.
**Fix:** match by id:

```ts
const byId = new Map((await auth.staff.findMany(ids)).map((user) => [user.id, user]));
const member = byId.get(row.staffId); // undefined: nobody of this type holds it
```

### `findByEmail` answers `null` for an address somebody holds

**When:** `auth.<type>.findByEmail(email)` on an address you can see on a user.
**Why:** one of three. The user is of **another type**: each type answers its own users, and the same address may hold one of each. The address is the type's **login, not its e-mail**: on a type that signs in with a username, only the field `email` names is looked up, and a username that looks like an address is nobody's. Or the value is **no address**: not a string — a `{ email }` object from JavaScript, an `undefined` read off a record — empty once trimmed, or holding a NUL or a lone surrogate; it answers `null` without asking the store, as `find` answers a malformed id.
**Fix:** ask the type the user is of, pass the e-mail itself, and for a username use `findByLogin`:

```ts
const member = await clinic.member.findByEmail(invitation.email); // a string: the address the invitation holds
const staff = await clinic.staff.findByLogin('grace');           // a username is a login, not an e-mail
```

An outage is never `null` here: it rejects with `STORE_FAILED`.

### `NOT_FOUND` — `<call>: no <type> has this id`

`NotFoundError`, from `get`, `getUser`, `update`, `setActive`, `setPassword`, `signInProven`, `verifyEmail.send`, `verifyEmail.proveFirst`, `setEmailVerified`, `secondFactor.recoveryCodesLeft`. Also `<call>: the user has no e-mail`.

**When:** the id names nobody, names a user of another type (`auth.staff.get(patientId)`), or is not an id at all.
**Why:** `get*` calls turn an absence into `NOT_FOUND`; `find*` calls answer `null` instead. `signInProven` is a `get`: a sign-in that found nobody throws, and on it `NOT_FOUND` means the proof you verified names a user deleted since, or you passed the id of another type's user — or a value that is not the proof's id at all.
**Fix:** answer 404, or use `find` when absence is an ordinary outcome:

```ts
const user = await auth.find(id); // null when there is nobody
```

### `AVATAR_ID_INVALID` — `<call>: the avatar id must be a non-empty string of at most 512 characters that every store can keep`

**When:** `avatar.set`, as `avatar.set` or `<type>.avatar.set` — before the user is read. Most often an id the upload step did not produce: `undefined` from a failed storage call, an empty string, a whole URL longer than 512 characters, or a string with a NUL or a lone surrogate.
**Why:** the id is what the application finds its image by, and janus only has to store it: a non-empty string of at most 512 characters that every store can keep, never parsed. The message names the shape and never the id.
**Fix:** pass the fresh id you stored the image under — and set it only after the upload succeeded:

```ts
const id = crypto.randomUUID();
await store.replace({ imageId: id }, bytes);
await auth.avatar.set(userId, { id }); // auth.<type>.avatar.set with several types
```

### `LOGIN_TAKEN` — `<call>: the login is taken by another <type>`

`StoreConflict` with `on: 'login'`, carrying `login` and `userType`. The login is not in the message, which never carries a value: an e-mail in a log line is personal data. Read it from `error.login`.

**When:** `signUp`, `create` (also when `create(fields, { id })` names an id a user already holds: the details are `userId` and `userType`, with no `login`), or an `update` that changes the login, when another user of **the same type** holds it after normalisation (`Ada@Example.com` and `ada@example.com` collide by default). `findOrCreate` rethrows it only when its re-read of the key still finds nobody — another login of the new user (its e-mail, beside a username) is taken; a race lost on the key itself answers `{ user, created: false }` instead.
**Why:** the store's unique constraint refused the write. A login is unique per user type: one e-mail may hold a patient user and a staff user.
**On a `signUp` nobody else made** (`<call>: the password was dropped or replaced before the session was opened`): the holder of the address proved it — by a code or a link — while the account was being written. Their proof dropped the password, so the session just opened is revoked and not answered. Answer it as a taken address.
**On `changeEmail.confirm`** the address was free when `changeEmail.send` asked — `send` never checks — and somebody took it before the link was used. The link is already spent and nothing was written: the user keeps their e-mail.
**Fix:** answer 409. On `changeEmail.confirm`, tell the user the address is taken and ask for another with a new `changeEmail.send`. If two concurrent sign-ups with one login both succeed, the unique index is missing — with `@softistx/janus-mongo`, run `syncMongoStores(db)`.

### `EMAIL_CHANGE_NEEDS_PROOF` — `<call>: the user holds a <second factor|passkey> — moving the e-mail with update would leave the new address unproved and the first proof would drop it; use changeEmail, which proves the new address`

`EmailChangeNeedsProofError`, status 409, carrying `userId` and `userType`. The message says `passkey` instead of `second factor` for a user who holds a passkey and no factor. A user with **no e-mail yet** gets `<call>: the user holds a <second factor|passkey> and has no e-mail — setting one with update would leave it unproved and the first proof would drop it; remove the second factor and the passkeys first`.

**When:** `update` with a patch that moves the e-mail of a user who holds a second factor, active or waiting, or at least one passkey. A change of case only, another field, clearing the e-mail, or a user who holds neither, is not refused. For a user with no e-mail yet there is nothing to move with `changeEmail`: remove the factor (`secondFactor.disable`) and the passkeys (`passkeys.remove`), then set the e-mail and prove it.
**Why:** a new e-mail is unproved, and the first proof of an e-mail by code or link drops the password, the second factor and the passkeys. `update` would have left a factor set up while the old address was proved beside an address nobody proved, to be wiped at the next sign-in by e-mail. Nothing was written.
**Fix:** answer 409 and move the address with `changeEmail`, which sends a link to the new address and keeps the factor once it is confirmed:

```ts
const { token } = await auth.changeEmail.send(user, 'new@example.test');
// e-mail the token to the new address, then, from the page it opens:
await auth.changeEmail.confirm(token);
```

### `VERSION_CONFLICT` — `<call>: expected version <n>, found <m>`

`StoreConflict` with `on: 'version'`, carrying `expectedVersion` and `actualVersion`.

**When:** a write with `ifVersion`, after someone else changed the user.
**Why:** nothing was written. A sign-in moves `version` too, when it rewrites a stale password hash — so a user read before somebody signed in, then passed as `ifVersion`, conflicts.
**Fix:** read the user again and retry, or answer 409:

```ts
const user = await auth.get(id);
await auth.update(user, { name }, { ifVersion: user.version });
```

**From `verifyEmail.confirm(token, { firstProof: true })`**: the user was written between the read that found the e-mail never proved and the proof. Nothing was proved and the token is spent; send a new link.

**From `verifyEmail.proveFirst`**, with no `ifVersion` of yours: either the
`User` you passed carries an address that is no longer the user's (nothing is
proved, on the first read already; a bare id skips this check and proves the
current address), or the user was written between the read that found the e-mail never proved and the
write that proves it — by the user, or by a second acceptance of the same
invitation. `proveFirst` already retried once on a fresh read, so you see
this error only when the user was written **again** during the retry, or when
the write **changed the e-mail address** since the first read (or it is not
the one the `User` you passed carries): the proof you hold is for the
address you read. Nothing was proved, though
the sessions may already be revoked. Read the user and check that their
e-mail is still the invitation's address; if it is, call it again — it
answers `proved: false` when another write proved the e-mail.

**From `secondFactor.confirm`**, the message is the store's:
`updateUser: expected version <n>, found <m>`.

**When:** two `confirm` calls for one user run at once with the same code — a
double-submitted form, two tabs, a client that retries before the first answer.
**Why:** of two codes accepted at once, the first write wins and opens a
session. The second finds the user's version moved and writes nothing: no
session. Its challenge is not spent, and has lost one attempt.
**Fix:** submit the code form once. The session already exists, from the call
that won; if the visitor still needs one, the next code works on the same
challenge — the same code will not, it was used.

```ts
// in the browser: one submit per code
form.addEventListener('submit', () => form.querySelector('button')?.setAttribute('disabled', ''));
```

**From `signInCode.confirm` and `magicLink.confirm`**, the message names the
call: `magicLink.confirm: expected version <n>, found <m>`.

**When:** the user was written — an `update`, a sign-in that rehashed the
password — between `confirm` reading them and writing the e-mail as
verified. Rare: the window is one read.
**Why:** the proof is written under the version read, so an address changed
meanwhile is never the one marked verified. Nothing was written and no
session opened, but the code's challenge or the link is already spent.
**Fix:** answer it as a spent link or code: ask for a new one.

**From `secondFactor.recover`**, the same store message.

**When:** one recovery code used by two sign-ins at once — the same
double-submitted form, or two people holding the same printed sheet.
**Why:** the recovery code is removed in one write under the version read.
The first write wins and opens a session; the second writes nothing and opens
nothing. Its challenge is not spent, and has lost one attempt.
**Fix:** answer it as "sign in again" — that recovery code is gone either
way — and submit the form once, as above. The route in
[the second factor guide](guide/second-factor.md#a-sign-in-with-a-code-as-routes)
does the first.

### `USER_INVALID` — `<call>: the fields do not match the <type> schema (<n> issues, at <paths>)`

`UserInvalidError`, carrying `issues` — each a `path` and a `message`.

**When:** `signUp`, `create`, `update`, `changeEmail.send`, and `findOrCreate`.
**Why:** your schema refused the fields. `create(fields, { id })` also answers it, with one issue at `id` (`must be a lowercase UUIDv7`), for an id of another shape. `changeEmail.send` also answers it, with one issue at the e-mail field (`is the current e-mail of the user`), for an address equal to the user's current one once normalised: nothing is counted or issued; answer 400, or offer `verifyEmail.send` to prove the current one. `update` merges the patch over the stored fields and validates the whole, so the refusal can name a field the patch did not touch. An issue whose message is `set by janus, not by a request` means the input carried a field janus sets (`id`, `active`, `version`, …) and your schema let it through. An issue whose message is `holds a NUL character or a lone surrogate, which no store can keep` means a string — or, with `a key holds …`, an object key — carried `\u0000` or half of a surrogate pair: PostgreSQL refuses both, so janus refuses them on every adapter rather than answer `STORE_FAILED` on one. A key is reported by the path of the object holding it, never by the key itself — in janus's issues and in your schema's alike. An issue at your login field whose message is `normalises to a login that holds …` means your own `password.normalize` function produced such a login from a valid field: fix the function. On MongoDB or the memory store, a user written before janus refused these characters may already hold one: every `update` of that user is refused, whatever it patches, until the field is cleaned — patch it with a clean value in the same `update`.
**`findOrCreate`** also answers it, with one issue at the login field (the e-mail field on a type with no password) and the message `is not the key findOrCreate was given`, when the validated input names another key than the one asked for; nothing is written. A username type given an e-mail nobody holds always meets it, since the input's username cannot be that e-mail. Fix: build the input from the same value as the key. A key that is not a string is answered before `input()` runs, with one issue at the empty path and the message `is not a string`: pass the login or the e-mail as a string.
**Fix:** answer 400, field by field:

```ts
if (error instanceof UserInvalidError) {
  return Response.json({ issues: error.issues }, { status: 400 });
}
```

### `PASSWORD_TOO_SHORT` — `<call>: the password is shorter than the policy's <n> characters`

**When:** `signUp`, `setPassword`, `changePassword`, `resetPassword.confirm`.
**Why:** the type's `password.minLength` (8 by default). `resetPassword.confirm` checks this **before** spending the token, so the visitor can retry with the same link.
At the root of several user types, `auth.resetPassword.confirm` checks the **strictest** `minLength` among the types with a password (one with no e-mail counts too, since the root cannot tell: it can never be reset, but its rule still applies at the root), since the type is only known after the token is spent: `error.minLength` is that one and `error.userType` the type that set it, and a password a more lenient type would accept can be refused there. The token is still not spent.
**Fix:** answer 400 with `error.minLength`, or change the policy: `password: { login: 'email', minLength: 12 }`.

### `CREDENTIALS_INVALID` — `<call>: the login and the password do not match`

Also `changePassword: the current password does not match`.

**When:** `signIn`, `changePassword`.
**Why:** no user holds the login, the user has no password, or the password is wrong — **one code for the three**. Also a sign-in that verified a password written over while it ran (`reason: 'wrongPassword'`): its session is revoked, or its challenge spent, before the refusal. `error.reason` (`unknownLogin`, `noPassword`, `wrongPassword`) tells them apart for your logs and your rate limiter; a login past its attempts has its own message, below. A login holding a NUL character or a lone surrogate is `unknownLogin`: no user can hold one. A user who signed up with a password and then signed in by `signInCode` or `magicLink` before verifying the e-mail has no password any more (`noPassword`): that first proof drops it, and the second factor, and signs out every session, so an address registered by someone else keeps nothing of theirs — [the sign-in link guide](guide/magic-link.md#an-account-someone-else-registered) has why.
**Fix:** answer 401 with the same body whatever the reason — and, for a user who signed in by code or link before verifying, offer `setPassword` after that sign-in, or send `verifyEmail` at sign-up:

```ts
// Never: { reason: error.reason } — `unknownLogin` tells an attacker which users exist.
return new Response('Wrong e-mail or password', { status: 401 });
```

### `CREDENTIALS_INVALID` — `<call>: too many passwords tried at this login — wait for the next window`

`CredentialError`, with `reason: 'throttled'` and `retryAfter`.

**When:** `signIn` or `changePassword`, after ten passwords were tried at
this login in the current 15-minute window. The two share one count. Whatever
the password is, **the right one included**, and whether or not anybody holds
the login, it is refused. Nothing is compared.
**Why:** `signIn` throttles password guessing per login, on by default:
counted by the store, in fixed windows of the clock, shared by every process
over the same store. Nothing locks: the next window signs in, and a sign-in
that succeeds, or a `changePassword` that is written, starts the count
again. In tests with `fixedClock`, the window never ends: advance the clock
past `retryAfter`, or wire `signIn: { throttle: false }`.
**Fix:** tell the visitor to wait `retryAfter` seconds — not that the
password is wrong — and answer 401, as `@softistx/janus-hono`'s `janusErrors()`
does, with a `Retry-After` header. If nobody you know tried ten passwords,
somebody is guessing: count the `CredentialError`s with `reason: 'throttled'` your handler sees. To
change the limit or turn it off:

```ts
if (error instanceof JanusError && error.retryAfter !== undefined) {
	const headers = { 'retry-after': String(error.retryAfter) };
	return Response.json({ code: error.code, retryAfter: error.retryAfter }, { status: 401, headers });
}

janus({ ..., signIn: { throttle: { attempts: 20, window: '15m' } } });
```

### `MAGIC_LINK_DISABLED` — `<call>: magic-link sign-in is disabled`

`MagicLinkDisabledError`, status 404.

**When:** `magicLink.request`, `prepare` or `confirm` on an instance built with
`janus({ magicLink: { enabled: false } })`.
**Why:** the switch is off. The call refuses before any store access: no
address is counted, no token issued or spent, no e-mail to send. A link
e-mailed earlier is not spent either; it works again if the switch goes back on.
**Fix:** turn it on (`magicLink: { enabled: true }`, or leave the option out),
or stop offering the flow: read `auth.magicLink.enabled` to hide the button,
and answer the code with a 404.

```ts
const auth = janus({ /* … */ magicLink: { enabled: process.env.MAGIC_LINK === '1' } });
if (auth.magicLink.enabled) showMagicLinkButton();
```

### `MAIL_THROTTLED` — `<call>: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window`

`MailThrottledError`, with `retryAfter` and `userType`. The per-user flows say
`… too many e-mails asked for this user — the last one sent still works; use
it, or wait for the next window` and carry `userId`.

**When:** `magicLink.request`, `signInCode.request` or
`resetPassword.request` (per address; `phoneCode.request` has [its own entry](#phonecoderequest-too-many-codes-asked-for-this-phone-number--the-last-one-sent-still-works-use-it-or-wait-for-the-next-window), per number), or `verifyEmail.send`,
`changeEmail.send` (per user, and per new address) and an e-mailed
`stepUp.request` (per user), past five requests of that flow in the current
10-minute window — whether or not anybody holds the address. `<call>` is the
call, such as `magicLink.request` or `patient.signInCode.request`.
**Why:** requests that send e-mail are throttled, on by default, so a loop
cannot fill an inbox or cancel its owner's link or code. Each flow counts on
its own, in fixed windows of the clock, by the store. **A refused request
spends, invalidates and rotates nothing**: no token, code or challenge is
issued, and the last link or code sent — by anyone's request, an attacker's
included — still confirms until it expires, so a loop on a victim's address
cannot lock them out. Nothing locks: the next window answers again. In tests with `fixedClock`, the window never
ends.
**Fix:** answer 429 with a `Retry-After` header, and tell the visitor to use
the last e-mail they received (it still works), or to wait `retryAfter`
seconds: "Check your inbox: the last e-mail we sent still works. You can ask for
a new one in N minutes." It reveals nothing about accounts, so it is safe to
show.
In tests, advance the clock past `retryAfter`, or wire `mail: { throttle:
false }`. If nobody you know asked five times, somebody is looping on the
route: `janus` never sees IP addresses, so limit it per client, which the
throttle does not — with `@softistx/redis` rate limits (`defineRateLimit`,
`bindRateLimit`; `enforce()` throws `GuardError` `RATE_LIMITED` whose
`retryAfter` is in milliseconds), as in the
[e-mail flows guide](guide/email-flows.md#requests-that-send-e-mail-are-throttled).
If you set a token lifetime shorter than the window (`tokens.signInCode: '5m'`
with the default), the last code can expire before the window ends: keep
`mail.throttle.window` no longer than the shortest `tokens.*` you use.

```ts
import { MailThrottledError } from '@softistx/janus';

if (error instanceof MailThrottledError) {
	const headers = { 'retry-after': String(error.retryAfter) };
	return Response.json({ code: error.code, retryAfter: error.retryAfter }, { status: 429, headers });
}

janus({ ..., mail: { throttle: { attempts: 10, window: '10m' } } });
```

### Accepting an invitation answers `MAIL_THROTTLED`

**When:** the application signs an invitee in by calling
`magicLink.request(email)` and confirming the token at once, and somebody
asked for links to that address five times in the window — the default mail
throttle. The acceptance answers 429, and the message says the last link
sent still works, though the invitee was sent none.
**Why:** `request` is counted per address, whoever asks: that is what stops a
loop from filling an inbox. A sign-in your server already proved — the
invitation token it issued — does not need an e-mailed link, and should not
share its count.
**Fix:** call `signInProven` with the user from the invitation's record, after
verifying the token yourself. It counts nothing, sends nothing, spends no
link already sent, and answers what `signIn` answers. An invitation that
holds an address rather than an id finds the account with `findByEmail`,
which counts nothing either — on any type with an e-mail, password or not.

```ts
const invitation = await invitations.spend(hash(token), new Date()); // yours: once, unexpired
if (invitation === null) return new Response(null, { status: 404 });
const user = await auth.findByEmail(invitation.email); // or invitation.userId, when you stored the id
if (user === null) return new Response(null, { status: 404 });
await auth.verifyEmail.proveFirst(user); // the invitation reached the inbox — before signInProven
const result = await auth.signInProven(user, { device: deviceOf(request) });
```

Never pass it an id the request carries: it checks no credential. See
[sessions](guide/sessions.md#signing-in-on-your-own-proof--signinproven).

### The password chosen when accepting an invitation answers `CREDENTIALS_INVALID` (`noPassword`)

**When:** the acceptance route calls `setPassword` with the password the
invitee chose, then `verifyEmail.proveFirst`; the invitee is signed in, and
their next `signIn` with that password answers `CREDENTIALS_INVALID` with
`reason: 'noPassword'`. Or the route calls `signInProven` before
`proveFirst`, and the session it just opened is anonymous on the next
request.
**Why:** on an e-mail never proved, `proveFirst` drops the password and the
second factor and revokes every session — whatever was set before it is
taken for what somebody who signed up with the address left there. It
cannot tell the invitee's fresh password from a squatter's.
**Fix:** prove first, then set the password, then sign in:

```ts
const user = (await auth.findByEmail(invitation.email)) ?? (await auth.create({ email: invitation.email, name }));
await auth.verifyEmail.proveFirst(user); // 1. drops what was there before
await auth.setPassword(user, body.password); // 2. the invitee's own
const result = await auth.signInProven(user, { device: deviceOf(request) }); // 3. last
```

See [e-mail flows](guide/email-flows.md#proving-an-e-mail-on-your-own-proof--provefirst).

### `MAIL_THROTTLED` never reaches the visitor: `request` runs in the background

**When:** the application runs `magicLink.request`, `signInCode.request` or
`resetPassword.request` off the visitor's request — a queue, a promise it
does not await — so that the time of the answer does not tell whether the
address has an account. Past the limit, the refusal is thrown there, and
nobody tells the visitor to use the last e-mail they received.
**Why:** `request` counts, then looks the address up and issues: its
`MAIL_THROTTLED` comes from the same call whose time must be hidden.
**Fix:** call `prepare(email)` in the visitor's request — validated and
counted, nobody looked up, the same store calls for any address — and
answer its `MAIL_THROTTLED` with 429; call `send()` on what it answered in the
background. `send()` counts nothing and answers what `request` would have.

```ts
const pending = await auth.magicLink.prepare(email); // MAIL_THROTTLED here, in the visitor's request
void pending.send().then(mailIt).catch(reportError); // looked up and issued off it
return new Response(null, { status: 202 });
```

See [requests in two steps](guide/email-flows.md#requests-in-two-steps).

### `<flow>.prepare(…).send: already called — a prepared request sends once; call <flow>.prepare again for another`

A `TypeError`, such as `magicLink.prepare(…).send: already called — a
prepared request sends once; call magicLink.prepare again for another`, or
`patient.signInCode.prepare(…)…` with several user types.
**When:** `send()` was called a second time on what one `prepare` answered —
after it issued, after it answered `null`, after it threw (`STORE_FAILED`),
or while the first call was still running.
**Why:** `prepare` counted one request against the mail throttle, and that
count pays for one issue. A `send()` that could run again would issue
uncounted, so a loop could mail an address past the limit; nothing a caller
passes skips the count. It is a bug in the calling code, never a value from
a request, so it is a `TypeError` with no `code`.
**Fix:** call `send()` once per `prepare`. To retry — after a failure, in a
queue that retries — `prepare` again, which counts again (and, for a sign-in
code, mints another challenge: give the visitor the new one):

```ts
async function sendLink(email: string): Promise<void> {
	const pending = await auth.magicLink.prepare(email); // one count…
	const issued = await pending.send();                 // …one issue
	if (issued !== null) await mailer.send(issued.email, linkTo(issued.token));
}
// a retry calls sendLink again: never pending.send() twice
```

### `STORE_FAILED` — `<call>: the store dropped the attempts it had just stored`

`StoreFailure`, with `slot: 'tokens'` and `operation: 'countAttempt'`.

**When:** `signIn`, when the tokens store answers `countAttempt` with `null`
for the count it stored an instant before.
**Why:** the store lost it — a Redis evicting keys under memory pressure, a
flush between the two calls, or an adapter whose `countAttempt` does not
find what `insertToken` wrote. The throttle cannot count, so the sign-in
fails rather than pass uncounted.
**Fix:** answer 503. Run the conformance suite against the adapter, and give
a Redis tokens store `maxmemory-policy noeviction`.

### `HASH_UNSUPPORTED` — `<call>: no wired verifier claims the prefix "<prefix>"`

**When:** `signIn` or `changePassword`, for a user whose stored hash was written by another system — typically after an import.
**Why:** the hash starts with a prefix (`$2b$`, `$argon2id$`, …) that neither `hasher` nor any of `verifiers` claims.
**Fix:** wire a verifier for that format; the next successful sign-in rewrites the hash with `hasher`:

```ts
janus({ ..., hasher: scryptHasher(), verifiers: [bcryptVerifier] }); // a PasswordHasher whose prefix is '$2b$'
```

### `scryptHasher: the stored hash has the $scrypt$ prefix and not its format`

**When:** `signIn` or `changePassword`, a `TypeError`.
**Why:** the stored hash starts with `$scrypt$` but is not `$scrypt$ln=…,r=…,p=…$<salt>$<key>`: it was truncated or written by another scrypt implementation.
**Fix:** repair the record, or `setPassword` for that user. It is not treated as a wrong password on purpose.

### `USER_INACTIVE` — `<call>: the user is inactive`

**When:** `signIn`, with the **right** password, for a user set inactive. Also `changeEmail.send` and `changeEmail.confirm` (the link is spent), and `secondFactor.confirm` and `secondFactor.recover`, for a user set inactive after `signIn` asked for a code, `signInCode.confirm`, for a user set inactive after the code was sent, and `magicLink.confirm`, for one set inactive after the link was sent. And `signInProven` and `verifyEmail.proveFirst`, for an inactive user: the application's proof does not reactivate anybody, and proves nothing on an inactive one.
**Why:** an inactive user keeps their record and password, and every sign-in is refused. It is checked after the password, so only somebody who knows the password learns the user is inactive — and after the code, so only somebody who read the e-mail does: `signInCode.request` answers `null` for an inactive user, as for nobody. On either `confirm`, the challenge is spent: reactivating the user does not revive it. `magicLink.confirm` checks after spending the link, which is spent too, and `magicLink.request` answers `null` for an inactive user.
**Fix:** answer 403, or reactivate, then sign in again: `await auth.setActive(user, true)`.

### `EMAIL_UNVERIFIED` — `<call>: the e-mail is not verified`

**When:** `signIn`, with the **right** password, on a user type configured with `password: { requireVerifiedEmail: true }`, for a user whose address was never verified; or `secondFactor.enroll`, `secondFactor.activate`, `passkeys.registrationOptions` or `passkeys.register` for such a user (see the last *Also* lines).
**Why:** the option refuses a session until `verifyEmail.confirm` (or a sign-in code or link, or `verifyEmail.proveFirst`) proved the address. It is checked after the password, so only somebody who knows it learns the address is unverified; a wrong password is still `CREDENTIALS_INVALID`. No session was opened.
**Also:** `social.complete` creating a user from a provider that does not vouch for its e-mail — see [below](#email_unverified--socialcomplete-the-provider-does-not-vouch-for-an-e-mail-so-no-account-is-created).
**Also:** `passkeys.registrationOptions` and `passkeys.register`, for a user of a type that holds an e-mail that was never verified: the first proof of the address removes every passkey, so one is registered after it. Verify it first (`verifyEmail.confirm`).
**Also:** `secondFactor.enroll` and `secondFactor.activate`, for a user of a type that holds an e-mail that was never verified: the first proof of the address removes the factor, so one is enrolled after it. Verify it first (`verifyEmail.confirm`), then enroll.
**Also:** `apiKeys.create` for a user whose address was never verified, whatever the type's options, when the type holds an e-mail: nothing is written. A type that signs in by username holds none, so it is not asked. A key outlives the session that made it, and there is no option to allow it. Verify the address first.
**Fix:** answer 403 and offer a resend: `const pending = await auth.verifyEmail.prepare(email)` in the request, `pending.send()` off it. A new sign-up goes through `signUp.prepare`, which opens no session.

### `EMAIL_UNVERIFIED` — `<call>: the e-mail stopped being verified while the passkey was registered — nothing was kept`

`EmailUnverifiedError`, status 403, carrying `userId` and `userType`.

**When:** `passkeys.register`, when the user's e-mail stopped being verified between the checks at the start of the call and the insert of the passkey (an `update` that moved the e-mail, or a store write).
**Why:** the first proof of an unproved address removes every passkey, so none is kept beside one. The passkey just inserted was deleted, and no `user.passkeyAdded` was sent.
**Fix:** answer 403, verify the new address (`changeEmail`, or `verifyEmail.confirm`), then register the passkey again with new options.

### `EMAIL_UNVERIFIED` — `<call>: the e-mail changed or was proved again while the passkey was registered — nothing was kept`

`EmailUnverifiedError`, status 403, carrying `userId` and `userType`.

**When:** `passkeys.register`, when the user's e-mail, or the date it was verified, is no longer what the call checked at its start, though it is proved: it was moved and proved again between the check and the insert (an `update` then a first proof of the new address).
**Why:** that first proof wiped the user's factors and passkeys before this passkey existed, so it would have survived for whoever held the session before. The passkey just inserted was deleted, and no `user.passkeyAdded` was sent. It fails closed: a legitimate `changeEmail.confirm`, or a `verifyEmail` re-proof of the same address, landing in the same instant is withdrawn the same way.
**Fix:** answer 403 and ask for new options, then register the passkey again.

### `TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`

`TokenError`: `<call>: no such token`, `<call>: the token was already used`, `<call>: the token has expired`.

**When:** `verifyEmail.confirm`, `resetPassword.confirm`, `changeEmail.confirm`.
**Why:** a token is spent by its first use, and an expired one is spent too. `TOKEN_UNKNOWN` also covers a token whose user was deleted, and a link confirmed through another user type's `verifyEmail`, `resetPassword` or `changeEmail` `confirm` (which spends it, so the right type then answers `TOKEN_SPENT`) or passed to another flow. `verifyEmail.confirm(token, { user })` and `changeEmail.confirm(token, { user })` also answer `TOKEN_UNKNOWN` for a link issued to a different user than `user`, and **does not spend it**: the right user can still confirm it. A `user` key that is present but `undefined` or `null` is refused the same way (nothing is confirmed unbound); it has no message of its own. The defaults are 24 h for `verifyEmail`, 1 h for `resetPassword` and for `changeEmail`. A change link is also spent by a newer `changeEmail.send` for the same user (only the last one works), and by an `update` that changes the user's e-mail.
A reset link answers `resetPassword.confirm: the token was already used` in
two more cases: a newer `resetPassword.request` for the same user spent it —
only the last link sent works, so a visitor who asked twice and clicked the
first e-mail gets `TOKEN_SPENT` — or the password was written since it was
sent, by another link's `confirm`, `changePassword` or `setPassword`. When two
requests race, even the last link can be spent: at most one survives,
sometimes none.
**Fix:** answer 400 and offer to send a new link — and tell the visitor to use
the latest e-mail. With several user types, confirm a link from a page that
does not know the type with the root's `auth.verifyEmail.confirm(token)`,
`auth.resetPassword.confirm(token, password)` or `auth.changeEmail.confirm(token)`,
never through a guessed type. To change the lifetimes:

```ts
janus({ ..., tokens: { verifyEmail: '72h', resetPassword: '2h' } });
```

**On `secondFactor.confirm` and `secondFactor.recover`**, the messages name
the challenge `signIn` answered: `secondFactor.confirm: no such challenge`,
`secondFactor.confirm: the challenge was already used`,
`secondFactor.confirm: the challenge has expired` — and the same three from
`secondFactor.recover`, such as `secondFactor.recover: no such challenge`.

**When:** `secondFactor.confirm(challenge, code)` or
`secondFactor.recover(challenge, code)`.
**Why:** a challenge lives five minutes and takes five codes. It is spent by
the code that opens the session, by the fifth wrong code, by a refusal
that ends it (`USER_INACTIVE`, `SECOND_FACTOR_NOT_ENROLLED`), and by a
password written — `resetPassword.confirm`, `setPassword`, `changePassword` —
which ends every sign-in left waiting on its code.
`TOKEN_UNKNOWN` also covers a challenge whose user was deleted, one
confirmed through another user type's `secondFactor`, and a challenge passed
where a code was expected — the two arguments swapped. Another type's
`confirm` still costs an attempt, and the fifth spends the challenge.
**Fix:** answer 400 and send the visitor back to sign in, which asks for a new
code. To give slower visitors more time:

```ts
janus({ ..., secondFactor: { issuer: 'Acme', keys, challenge: '10m' } });
```

**On `signInCode.confirm`**, the messages name the challenge
`signInCode.request` answered: `signInCode.confirm: no such challenge`,
`signInCode.confirm: the challenge was already used`,
`signInCode.confirm: the challenge has expired`.

**When:** `signInCode.confirm(challenge, code)`.
**Why:** a challenge lives ten minutes and takes five codes. It is spent by
the code that signs the user in, by the fifth wrong code, by a refusal
that ends it (`TOKEN_STALE`, `USER_INACTIVE`), by a move of the user's e-mail
(`update` or `changeEmail.confirm`), and by the next `request` for
the same user: only the last code sent works (under `signInCode: { live: 'all'
}`, another code confirmed spends it instead, and a `request` does not), so a
visitor who asked twice
and typed the first code gets `TOKEN_SPENT` — and when two requests race,
even the last code can be spent: at most one survives, sometimes none.
[`revokeEmailSignIns`](guide/users.md#ending-what-was-e-mailed--revokeemailsignins)
spends every code of the address, and a sign-up code is also spent once a
code or link of its address has been confirmed. `TOKEN_UNKNOWN` also covers a
challenge whose user was deleted, one confirmed through another user type's
`signInCode`, the decoy challenge of a `request` that answered `null`, and
the two arguments swapped. Another type's `confirm` compares no code, but it
has already cost one of the challenge's five
attempts: the attempt is counted before the type is known. The challenge is
left for its own type, with one attempt fewer — and the fifth such call
spends it, as a fifth wrong code would.
**Fix:** answer 400 and offer to send a new code — and tell the visitor to
use the latest e-mail. To give slower inboxes
more time:

```ts
janus({ ..., tokens: { signInCode: '15m' } });
```

**On `magicLink.confirm`**, the messages name the token, as for the other
links: `magicLink.confirm: no such token`, `magicLink.confirm: the token was
already used`, `magicLink.confirm: the token has expired`.

**When:** `magicLink.confirm(token)`.
**Why:** a sign-in link lives fifteen minutes and is spent by its first
`confirm`, whether that call signs in or is refused — so a second click, a
refresh that posts again, or a link [a mail scanner opened](#a-sign-in-link-answers-token_spent-on-the-users-first-click)
first answers `TOKEN_SPENT`. The next `request` for the same user spends it
too: only the last link sent works (under `magicLink: { live: 'all' }`, it is
another link followed that spends it). A move of the user's e-mail, by
`update` or `changeEmail.confirm`, spends it as well. So does
[`revokeEmailSignIns`](guide/users.md#ending-what-was-e-mailed--revokeemailsignins),
and, for a sign-up link, a code or link of its address confirmed first. `TOKEN_UNKNOWN` also covers a link
whose user was deleted, one confirmed through another user type's
`magicLink` — which spends it — a sign-in code's challenge, and a token cut
short by the mail client wrapping the URL.
**Fix:** send the visitor back to ask for a new link — every `TOKEN_*`
means that to them — and tell them to use the latest e-mail.

```ts
janus({ ..., tokens: { magicLink: '30m' } });
```

### `TOKEN_STALE` — `<call>: the token was sent to an e-mail the user no longer has`

**When:** `verifyEmail.confirm`, `resetPassword.confirm`, `magicLink.confirm` or `changeEmail.confirm`, when the user's e-mail is not the one the link was sent to — even while the link was being redeemed: the address is checked again on the very record the write replaces. A change link is `TOKEN_SPENT`, not stale, after an `update` that moved the e-mail; it is stale after a write outside janus, or a `send` racing an `update`. A sign-in link is `TOKEN_SPENT` too after `update` or `changeEmail.confirm` moved the e-mail: it is stale only after a write outside janus, or a `request` in flight while the e-mail moved.
**Why:** confirming it would verify an address nobody holds any more, or reset a password through one. The token is spent, and nothing is written.
**Fix:** send a new token to the current address: `await auth.verifyEmail.send(user)` — or, for a sign-in link, ask for a new one: `magicLink.request` sends it to the current address — or, for a change link, send a new one: `await auth.changeEmail.send(user, newEmail)`.

### `INVALID_CURSOR` — `<call>: this cursor was not minted by this store, or was minted for another ordering (<n> characters)`

**When:** `list({ after })`.
**Why:** `after` is not a `nextCursor` this store answered — edited, truncated, or from another store. (A cursor that `invitations.list` issued, replayed with other filters, is [`CURSOR_FILTER_MISMATCH`](#cursor_filter_mismatch--call-this-cursor-was-issued-for-another-scope-status-role-ref-lapsed-or-order-than-the-one-given).) It is never read as "first page", which would make a paging loop run forever. A cursor that `invitations.list` handed out before the upgrade that bound cursors to their list is refused as `INVALID_CURSOR`; the client restarts from the first page.
**Fix:** pass `nextCursor` back as it came; `null` means the last page:

```ts
let after: string | null = null;
do {
  const page = await auth.list({ after, limit: 100 });
  after = page.nextCursor;
} while (after);
```

### `CURSOR_FILTER_MISMATCH` — `<call>: this cursor was issued for another scope, status, role, ref, lapsed or order than the one given`

**When:** `invitations.list(scope, { after })`.
**Why:** a `nextCursor` is bound to the list that issued it. It was passed back with a different scope, `status`, `role`, `ref`, `lapsed` or `order`; it is refused rather than paging through the other list from that position. (`@softistx/janus-graphql` answers it `BAD_USER_INPUT`.)
**Fix:** page with the same filters from the first page to the last, and start again from `after: null` when a filter changes:

```ts
const filters = { status: 'pending', order: 'asc' } as const;
let after: string | null = null;
do {
  const page = await auth.invitations.list(scope, { ...filters, after });
  after = page.nextCursor;
} while (after);
```

### `<call>: limit must be an integer of at least 1, or absent`

**When:** `list({ limit })` of users, or `access.list(..., { limit })`, a `TypeError`. Most often a limit read from a request: `Number(query.limit)` is `NaN` for `?limit=abc`, and the route answers 500.
**Why:** `limit` is a positive integer. Above 100 it is capped at 100, not refused. It is a `TypeError`, not a coded error, because the value is your code's to decide: parse a limit from a request before passing it.
**Fix:** leave it out (20), or pass `1`–`100`. From a query string, drop what is not a positive integer:

```ts
const asked = Number(query.limit); // c.req.query('limit') in Hono
const page = await access.list(user, 'view', 'record', {
	after: query.after ?? null,
	...(Number.isInteger(asked) && asked >= 1 ? { limit: asked } : {}), // 20 otherwise, 100 at most
});
```

### `UNSUPPORTED` — `collectExpired: store.sessions does not implement deleteExpiredSessions, nor store.tokens deleteExpiredTokens — their stores expire records on their own, or implement the methods`

**When:** `auth.collectExpired()`.
**Why:** neither the sessions store implements the optional `deleteExpiredSessions` nor the tokens store the optional `deleteExpiredTokens` — usually because they expire records themselves (a MongoDB TTL index, a Redis `EXPIRE`). With one of the two, `collectExpired` collects that one and does not throw.
**Fix:** do not schedule `collectExpired` for those stores. Expiry does not depend on it: the core compares `expiresAt` on every `authenticate` and on every redemption. If your database has no TTL, implement the methods ([adapters](guide/adapters.md#tokenstoredeleteexpiredtokens-optional)).

### `UNSUPPORTED` — `resetPassword.inspect: store.tokens does not implement the optional findToken — a token cannot be read without spending it`

**When:** `resetPassword.inspect(token)`, or `resetPassword.confirm(token, password, { beforeConfirm })`.
**Why:** the tokens store of a store you wrote does not implement the optional `findToken`, the read that counts and spends nothing. The memory, MongoDB, Drizzle and Redis stores of `@softistx/janus*` have it.
**Fix:** implement `findToken` ([adapters](guide/adapters.md#tokenstorefindtoken-optional)), or call `confirm` without `beforeConfirm` and refuse after it.

### `UNSUPPORTED` — `secondFactor.passkeyOptions: store.tokens does not implement the optional findToken — a challenge cannot be re-read without counting an attempt`

**When:** `auth.secondFactor.passkeyOptions(challenge)`.
**Why:** the tokens store of a store you wrote does not implement the optional `findToken`, the read that counts and spends nothing. The memory, MongoDB, Drizzle and Redis stores of `@softistx/janus*` have it.
**Fix:** implement `findToken` ([adapters](guide/adapters.md#tokenstorefindtoken-optional)), or keep the options next to the challenge from `signIn`'s answer instead of re-reading them.

### `UNSUPPORTED` — `sessions.list: store.sessions does not implement listUserSessions`

**When:** `auth.sessions.list(user)` or `auth.sessions.revoke(user, sessionId)`.
**Why:** the sessions store does not implement the optional `listUserSessions`, so one user's sessions cannot be listed (and `revoke` checks ownership through that list). A store written before this method existed does not have it.
**Fix:** implement `listUserSessions(userId, now)` on the store ([adapters](guide/adapters.md)), or use one of the shipped stores, which all have it. `signOutEverywhere` and `signOut` do not depend on it.

### `<where>: options.deviceLabel must be a string`

**When:** `signIn` (or any sign-in flow) with a `deviceLabel` that is not a string. A `TypeError`, thrown before any store is asked.
**Why:** the label is recorded on the session as `device`; it is the user agent or a name, never a number or an object. It is cut at 256 characters.
**Fix:** pass a string, for example `request.headers.get('user-agent') ?? undefined`.

### `signOutEverywhere: issuedBefore is not a valid Date`

**When:** `auth.signOutEverywhere(user, { issuedBefore })` with an `issuedBefore` that is not a `Date`, or a `Date` with no time (`new Date('garbage')`). A `TypeError`, thrown before any store is asked.
**Why:** there is no cut-off to apply, and the stores would disagree on what it means (a number, a string). Nothing is revoked.
**Fix:** hand over a valid `Date`: the moment the credential changed, read back from your own record.

```ts
const changedAt = new Date(record.changedAt);
await auth.signOutEverywhere(user, { except: current.id, issuedBefore: changedAt });
```

Only sessions created **strictly before** it end; one created at that very instant stands.

### `<call>: the <type> type does not sign in with a password — add password: { login } to it`

**When:** `signIn`, `findByLogin`, `setPassword`, `changePassword`, `resetPassword.*`, from JavaScript. In TypeScript, these methods are absent from a type without `password`.
**Why:** the user type has no `password` option.
**Fix:** `users: { staff: { schema: Staff, password: { login: 'email' } } }` — when the type should sign in with a password. To **find** a user of a type with no password, call `findByEmail(email)` instead of `findByLogin`: declaring a password only to look users up opens `signIn` and `resetPassword` on a type that has none by design.

### `authenticate()` answers `null` although a valid cookie was sent

**When:** `auth.authenticate(request)` on a request that also carries an `Authorization: Bearer` or an `X-Session-Token` header.
**Why:** the **first credential present** wins, not the first valid one: `Authorization: Bearer`, then `X-Session-Token`, then the cookie. A lapsed bearer beside a live cookie is anonymous.
**Fix:** stop the client sending the stale header. A `null` is never an outage: when the store cannot answer, `authenticate` rejects with `STORE_FAILED` — answer 503, not 401.

---

## Second factor

Every entry here needs `janus({ ..., secondFactor })`, but for the
`signInCode.confirm` paragraph of `CODE_INVALID`. The messages start with
`secondFactor.enroll`, `secondFactor.activate`, `secondFactor.confirm`,
`secondFactor.recover`, `secondFactor.regenerateRecoveryCodes` or `signIn` —
prefixed by the type with several user types:
`staff.secondFactor.confirm: …`. `secondFactor.confirm` and
`secondFactor.recover` also reject with
[`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`](#token_unknown-token_spent-token_expired),
[`USER_INACTIVE`](#user_inactive--call-the-user-is-inactive) and
[`VERSION_CONFLICT`](#version_conflict--call-expected-version-n-found-m);
each of those entries has a paragraph for it.

### `TS2339: Property 'token' does not exist on type 'SignInResult<…>'.`

The same for `session` and `user`.

**When:** `tsc`, wherever `signIn`'s answer is read, once `janus()` is given a `secondFactor` — and `signInCode.confirm`'s and `magicLink.confirm`'s, on a user type with a password or an e-mail.
**Why:** `signIn` then answers one of two shapes: `{ status: 'signedIn', user, session, token }`, or `{ status: 'secondFactor', challenge, expiresAt, userId }` for a user whose second factor is active — the password alone opens no session for them. Without `secondFactor`, `signIn` still answers a session.
**Fix:** switch on `status`:

```ts
const result = await auth.signIn({ email, password });
if (result.status === 'secondFactor') {
  // Keep the challenge for the next request — never in a URL — and ask for a code.
  return Response.json({ challenge: result.challenge, expiresAt: result.expiresAt });
}
return Response.json({ token: result.token });

// the next request, with the code the app shows
const signedIn = await auth.secondFactor.confirm(challenge, code); // { status: 'signedIn', token, … }
```

### `TS2339: Property 'hasSecondFactor' does not exist on type 'RecoveryCodesIssued<…>'.`

The same for any field of your user — `id`, `email`, `version`.

**When:** `tsc`, after upgrading to 0.10, wherever `secondFactor.activate`'s answer is read as the user.
**Why:** `activate` now answers `{ user, recoveryCodes }`: the user, and the ten recovery codes it minted — shown once, never answered again. Reading the answer as the user would drop them unseen.
**Fix:** read `.user`, and show the codes:

```ts
const { user, recoveryCodes } = await auth.secondFactor.activate(current.user, code);
user.hasSecondFactor; // true
return Response.json({ recoveryCodes }, { headers: { 'Cache-Control': 'no-store' } });
```

### `CODE_INVALID` — `<call>: the code does not match, or was already used`

`TokenError`. The same message answers five calls; there is a paragraph
for each below.

**When:** `secondFactor.activate`, `secondFactor.confirm`,
`secondFactor.regenerateRecoveryCodes`, `secondFactor.recover` or
`signInCode.confirm`, with a code that does not match.

**`secondFactor.activate(user, code)`**
**Why:** the code is wrong, or it was accepted before: a code is accepted
once. There is no challenge here: no `attemptsLeft`, and nothing is spent.
**Fix:** let the user try the next code the app shows. If it is the one on
screen, see [the next entry](#the-code-the-authenticator-app-shows-is-refused-with-code_invalid).

**`secondFactor.confirm(challenge, code)`**
**Why:** the code is wrong, or it was accepted before. Every call costs one of
the challenge's five attempts, counted before anything is checked. The error
carries `attemptsLeft`, what remains; at `0`, the challenge is spent and the
next `confirm` is `TOKEN_SPENT`.
**Fix:** answer 401 with `attemptsLeft`, and send the visitor back to sign in
once it is `0`:

```ts
import { TokenError } from '@softistx/janus';

try {
  return await auth.secondFactor.confirm(challenge, code);
} catch (error) {
  if (error instanceof TokenError && error.code === 'CODE_INVALID') {
    return Response.json({ code: error.code, attemptsLeft: error.attemptsLeft }, { status: 401 });
  }
  throw error;
}
```

**`secondFactor.regenerateRecoveryCodes(user, code)`** — the app's code.
**Why:** as for `activate`: the code is wrong, or was accepted before — by a
sign-in or by an earlier regeneration. The user's recovery codes are
unchanged. Every call costs one of the user's five attempts in the current
15-minute window, counted before the code is compared, and the error carries
`attemptsLeft` — `0` on the fifth wrong code; past the fifth, the message is
[*too many codes tried*](#code_invalid--secondfactorregeneraterecoverycodes-too-many-codes-tried--wait-for-the-next-15-minute-window).
**Fix:** ask for the next code the app shows, and answer 401 with
`attemptsLeft`; past the fifth, wait `retryAfter` seconds.

**`secondFactor.recover(challenge, code)`** — a recovery code.
**Why:** the recovery code is not one of the user's — a typo past what is
forgiven, a TOTP code typed in the wrong field, a code from before a
regeneration — or it was already used. Each call costs one of the
challenge's five attempts, the same five `confirm` counts, and the error
carries `attemptsLeft`.
**Fix:** answer 401 with `attemptsLeft`, exactly as for `confirm`. If the user
is sure of the code, see
[a recovery code refused](#a-recovery-code-the-user-kept-is-refused-with-code_invalid).

**`signInCode.confirm(challenge, code)`** — the e-mailed code.
**Why:** the code is not the one sent with this challenge, or is not six
digits — a space, a dash, a code pasted with its label. The error carries
`attemptsLeft` and the `userId` of the user the code was sent to. Every call
costs one of the challenge's five attempts, counted before the code is
compared — a call through another user type's `signInCode` too, although it
answers `TOKEN_UNKNOWN`. At `0` the challenge is spent, and the next
`confirm` is `TOKEN_SPENT`, even with the right code. Codes sent at once past
the fifth attempt are all refused, the right one included.
**Fix:** answer 401 with `attemptsLeft`, and request a new code once it is
`0`. Strip what the visitor may have typed around the digits before calling
`confirm`:

```ts
import { TokenError } from '@softistx/janus';

try {
  return await auth.signInCode.confirm(challenge, code.replace(/\D/g, ''));
} catch (error) {
  if (error instanceof TokenError && error.code === 'CODE_INVALID') {
    return Response.json({ code: error.code, attemptsLeft: error.attemptsLeft }, { status: 401 });
  }
  throw error;
}
```

If the visitor typed the code from the e-mail correctly, see
[the code from an earlier e-mail](#the-code-from-an-earlier-e-mail-is-refused-with-code_invalid).

### `CODE_INVALID` — `secondFactor.confirm: too many codes tried — wait for the next 15-minute window`

`TokenError`, with `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, the seconds until the window frees. The same for `secondFactor.recover`.

**When:** `secondFactor.confirm` or `recover` on a challenge that still has
attempts, after ten codes were already tried for that account (default) across
all its challenges in the current window — the right code included. Nothing
is compared or written, and the challenge is not spent.
**Why:** a challenge's five attempts bound that challenge only; a new one
costs only a first-factor sign-in. `confirmPasskey` is not counted. The account's own window bounds the guesses
of someone who knows the password. It is separate from the one
`regenerateRecoveryCodes` uses.
**Fix:** tell the user to wait `retryAfter` seconds — 15 minutes at most — and
answer 429 with `Retry-After`. If the user did not try that many codes,
somebody knows their password and is guessing: reset it. Tune or switch off
with `secondFactor.throttle: { attempts, window }` or `false`.

### `CODE_INVALID` — `secondFactor.regenerateRecoveryCodes: too many codes tried — wait for the next 15-minute window`

`TokenError`, with `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, the seconds until the window frees.

**When:** `secondFactor.regenerateRecoveryCodes(user, code)` — or
`secondFactor.spendRecoveryCode(user, code)`, which shares the count, with
the message `secondFactor.spendRecoveryCode: too many codes tried …` — after five codes
were already tried for that user in the current window — whatever this code
is, **the right one included**. Nothing is compared and nothing is written.
**Why:** the call's code is the only thing between a stolen session and new
recovery codes, so its attempts are bounded as a challenge's are: five per
user, counted by the store, in fixed 15-minute windows of the clock. Every
process over the same store shares the count. A code accepted — a
regenerate, or a sign-in finished with the app — starts it again; a password
written does not.
**Fix:** tell the user to wait `retryAfter` seconds — 15 minutes at most —
and answer 429 with a `Retry-After` header, or 401 as
`@softistx/janus-hono`'s `janusErrors()` does — `retryAfter` and the
`Retry-After` header either way. If nobody tried five codes, somebody else
holds a session of theirs: revoke them with `signOutEverywhere(user)`.

```ts
if (error instanceof TokenError && error.code === 'CODE_INVALID') {
  if (error.reason === 'throttled') {
    return Response.json(
      { code: error.code, retryAfter: error.retryAfter },
      { status: 429, headers: { 'Retry-After': String(error.retryAfter) } },
    );
  }
  return Response.json({ code: error.code, attemptsLeft: error.attemptsLeft }, { status: 401 });
}
```

### The code the authenticator app shows is refused with `CODE_INVALID`

**When:** `activate` or `confirm`, with the code on screen, typed correctly.
**Why**, in the order to check:

1. **A clock is off.** A code is accepted in its own 30-second step and one step either side. A phone or a server whose clock is more than about 30 seconds away from the real time produces codes outside those three steps. How many steps are accepted is not configurable.
2. **The code was already used** — and so were the codes before it. Once a code is accepted, that code and every earlier one are refused: the user who activates and then signs in within the same 30 seconds, or who signs in twice in a row, must wait for the next code.
3. **The app holds an older secret.** `enroll` called again before `activate` replaces the secret: an entry scanned from the first `enroll` shows codes for a secret nobody holds any more.

**Fix:** for 1, keep the server's clock synchronised and ask the user to set their phone's time automatically. For 2, wait for the next code. For 3, delete the entry from the app and scan the `uri` of the last `enroll`.

```sh
timedatectl show -p NTPSynchronized   # NTPSynchronized=yes on the server
```

### A recovery code the user kept is refused with `CODE_INVALID`

**When:** `secondFactor.recover`, with a code copied from the sheet the user was shown.
**Why**, in the order to check:

1. **It was used already.** Each recovery code signs in once; `recoveryCodesLeft` told the user how many were left.
2. **The codes were replaced.** `regenerateRecoveryCodes` ends every code shown before it, and `disable` removes them all — a factor enrolled and activated again has ten new ones.
3. **It is the app's code.** `recover` takes a recovery code only; a six-digit code goes to `confirm`.
4. **A sealing key was changed under the same id.** The hash then matches nothing, and nothing else says so. Restore the original key under that id.

**Fix:** for 1 and 2, the user signs in with the app, or with an unused code of the latest sheet. With neither, the factor has to be removed for them — `disable`, by your support process — and enrolled again.

```ts
await auth.secondFactor.disable(userId); // after your own identity check: janus asks for nothing here
```

### `SECOND_FACTOR_NOT_ENROLLED` — `secondFactor.regenerateRecoveryCodes: the user has no active second factor — recovery codes come with one`

`SecondFactorError`.

**When:** `regenerateRecoveryCodes` for a user with no second factor, or one enrolled and still waiting for its first code.
**Why:** recovery codes belong to an active factor. `activate` hands out the first ten; there is nothing to replace before that.
**Fix:** offer regeneration only when `user.hasSecondFactor`; for a factor still waiting, finish `activate`, whose answer carries the codes:

```ts
if (!current.user.hasSecondFactor) return Response.json({ error: 'noSecondFactor' }, { status: 409 });
const { recoveryCodes } = await auth.secondFactor.regenerateRecoveryCodes(current.user, code);
```

### `SECOND_FACTOR_NOT_ENROLLED` — `secondFactor.activate: the user has no second factor waiting — call enroll first`

`SecondFactorError`. Also `secondFactor.confirm: the user no longer has a second factor — sign in again`, and the same from `secondFactor.recover`.

**When:** `activate` before `enroll`, or after `disable` — or after a sign-in by `signInCode` or `magicLink` that proved the e-mail for the first time, which removes a factor enrolled before it. On `confirm` or `recover`: the factor was disabled after `signIn` asked for a code, or removed by such a first proof when an outage kept its challenges from being spent — the proof spends them otherwise, and `confirm` answers `TOKEN_SPENT`.
**Why:** `activate` checks a code against the secret `enroll` wrote, and there is none. On `confirm`, the factor the challenge asked for is gone, so the challenge is spent.
**Fix:** `enroll`, show the `uri` as a QR code, then `activate` with a code from the app. After `confirm`'s refusal, sign in again: `signIn` answers a session directly for a user without a factor.

```ts
const { secret, uri } = await auth.secondFactor.enroll(user);
// …the user scans uri, or types secret…
const { user: active, recoveryCodes } = await auth.secondFactor.activate(user, code);
// show recoveryCodes once, on this response
```

### `SECOND_FACTOR_ACTIVE` — `secondFactor.enroll: the user's second factor is active — disable it first`

`SecondFactorError`. Also `secondFactor.activate: the user's second factor is already active`.

**When:** `enroll` or `activate` for a user whose factor is already active — often a form submitted twice, or a "set up again" button.
**Why:** enrolling again would replace the secret and quietly switch the factor off until the new one is activated. It is refused so that only `disable` switches it off.
**Fix:** check `user.hasSecondFactor` first. To move to a new phone, disable, then enroll:

```ts
const cleared = await auth.secondFactor.disable(user);
const { uri } = await auth.secondFactor.enroll(cleared);
```

### `<call>: …, and janus() was given no secondFactor — pass secondFactor: { issuer, keys }`

Most often: `signIn: the user's second factor is active, and janus() was given no secondFactor — pass secondFactor: { issuer, keys }`. A `TypeError`.

**When:** `signIn` for a user whose factor is active, on a `janus()` built without `secondFactor` — a second process over the same users: a worker, a script, an admin service, an older deployment. From JavaScript, `enroll`, `activate`, `confirm`, `recover` and `regenerateRecoveryCodes` on such an instance too.
**Why:** the password alone never opens a session for a user with an active factor, and an instance without keys cannot check a code. It refuses rather than sign the user in on the password alone.
**Fix:** give every `janus()` over the same users the same `secondFactor`, from one module:

```ts
// auth-config.ts, imported by every process
export const secondFactor = { issuer: 'Acme', keys } as const;

janus({ ..., secondFactor });
```

### `<call>: the secret is sealed with the key "<id>", which secondFactor.keys no longer holds — keep a key until no secret is sealed with it`

A `TypeError`.

**When:** `activate`, `confirm` or `regenerateRecoveryCodes`, for a user whose secret was sealed with a key since removed from `keys` — or with a key another deployment has and this one does not.
**Why:** each sealed secret names its key. The first key seals, every key opens, and a secret is sealed again under the first key only the next time a code of that user is accepted. A user who has not signed in since the rotation still holds the old seal.
**Fix:** put the old key back, after the new one:

```ts
secondFactor: {
  issuer: 'Acme',
  keys: [
    { id: 'k2026b', key: process.env.TOTP_KEY_K2026B ?? '' }, // seals
    { id: 'k2026a', key: process.env.TOTP_KEY_K2026A ?? '' }, // still opens
  ],
},
```

A key can go once no stored second-factor secret starts with `v1.<its id>.`,
nor any recovery code — see
[a recovery code hashed with a key removed](#call-a-recovery-code-is-hashed-with-the-key-id-which-secondfactorkeys-no-longer-holds--keep-a-key-until-no-secret-or-recovery-code-uses-it).

### `<call>: the secret does not open with the key "<id>" — was that key changed under the same id, or the secret copied from another user?`

A `TypeError`.

**When:** `activate`, `confirm` or `regenerateRecoveryCodes`.
**Why:** the key held under that id is not the one that sealed the secret: its value was changed and its id kept, or two environments sharing one database hold different keys under one id. It is also the message for a sealed secret copied onto another user — a seal is bound to the user's id — for example a user record duplicated by hand.
**Fix:** restore the original key under that id. A new key always takes a new id. For a copied record, disable the factor and have the user enroll again: `await auth.secondFactor.disable(user)`.

### `<call>: the stored secret is not a sealed one`

A `TypeError`.

**When:** `activate`, `confirm` or `regenerateRecoveryCodes`.
**Why:** the stored secret is not `v1.<key id>.<iv>.<sealed>`: it was written into the store directly — a plain base32 secret imported from another system — or cut short.
**Fix:** never write the second factor into the store yourself. Disable it and have the user enroll again:

```ts
await auth.secondFactor.disable(user);
```

### `<call>: a recovery code is hashed with the key "<id>", which secondFactor.keys no longer holds — keep a key until no secret or recovery code uses it`

A `TypeError`: a 500, never a `CODE_INVALID` that would blame the user.

**When:** `secondFactor.recover`, for a user whose recovery codes were hashed under a key since removed from `keys`.
**Why:** each recovery code's hash names its key, like a sealed secret. A secret is sealed again whenever a code is accepted; a recovery code cannot be hashed again — only its hash is kept — so it needs its key for as long as it exists. A rotation that waited only for the secrets removed the key too early.
**Fix:** put the key back, after the first one. Remove it once no user holds a recovery code hashed with it — or have those users regenerate their codes, which hashes the new ones under the first key:

```ts
// MongoDB, with @softistx/janus-mongo: matches any code in the array
await db.collection('users').countDocuments({ 'secondFactor.recoveryCodes': { $regex: '^v1\\.2026-09\\.' } });
```

```sql
-- PostgreSQL, with @softistx/janus-drizzle
select count(*) from users
where exists (select 1 from unnest(second_factor_recovery_codes) c where c like 'v1.2026-09.%');
```

### `<call>: a stored recovery code is not a keyed hash`

A `TypeError`.

**When:** `secondFactor.recover`.
**Why:** one of the user's stored recovery codes is not `v1.<key id>.<mac>`: codes written into the store directly — plain codes imported from another system — or an adapter that altered the array.
**Fix:** never write recovery codes into the store yourself; codes from another system cannot be carried over. Have the user regenerate theirs with a code from the app, which replaces the whole array:

```ts
const { recoveryCodes } = await auth.secondFactor.regenerateRecoveryCodes(current.user, code);
```

### `<call>: the <type> type has no password and the user has no e-mail, so a second factor has no account name`

A `TypeError`.

**When:** `secondFactor.enroll` on a passwordless user whose e-mail field is absent (an optional e-mail left empty). In TypeScript, `secondFactor` is absent from a type with neither a password nor an e-mail.
**Why:** the authenticator app labels its entry with the login, or with the e-mail when the type has no password; there is nothing to show.
**Fix:** give the user an e-mail before enrolling, or leave a type with no e-mail without a second factor.

### `totpCode: the secret is not base32` / `totpCode: at is not a valid Date`

Both are a `TypeError`, from `totpCode` of `@softistx/janus/testing`.

**When:** a test calls `totpCode(secret, at?)` with something that is not the secret `secondFactor.enroll` answered, or with an invalid `Date` (`new Date('soon')`, `new Date(NaN)`).
**Why:** the secret is base32 (A-Z and 2-7; spaces, `=` padding and case are ignored). A string that holds other characters, such as the `otpauth://` URI or the sealed value a store keeps, is not one. A `Date` holding `NaN` has no thirty-second step to compute.
**Fix:** pass the `secret` field of the enrolment, and a real moment, such as `clock.now()` from `fixedClock`:

```ts
const { secret } = await auth.secondFactor.enroll(user); // not enrolment.uri
const code = totpCode(secret, clock.now());
```

---

## Sign-in codes

The messages start with `signInCode.confirm` — prefixed by the type with
several user types: `patient.signInCode.confirm: …`. `signInCode.request`
throws nothing but `STORE_FAILED` and
[`MAIL_THROTTLED`](#mail_throttled--call-too-many-e-mails-asked-for-this-address--the-last-one-sent-still-works-use-it-or-wait-for-the-next-window):
an e-mail it cannot sign in is `null`.
`signInCode.confirm` also rejects with
[`CODE_INVALID`](#code_invalid--call-the-code-does-not-match-or-was-already-used),
[`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`](#token_unknown-token_spent-token_expired),
[`USER_INACTIVE`](#user_inactive--call-the-user-is-inactive) and
[`VERSION_CONFLICT`](#version_conflict--call-expected-version-n-found-m);
each of those entries has a paragraph for it.
[The sign-in code guide](guide/sign-in-code.md) has the whole flow.

### `TOKEN_STALE` — `<call>: the code was sent to an e-mail the user no longer has`

`TokenError`, carrying the `userId`.

**When:** `signInCode.confirm`, when the user's e-mail is not the one the code
was sent to: it was written outside janus, or a `request` was in flight while
the e-mail moved. After `update` or `changeEmail.confirm` moved it, the code is
`TOKEN_SPENT` instead: the move spends it.
**Why:** the code proves an address, and signing in with it would mark as
verified an address the user no longer holds. The challenge is spent.
**Fix:** answer 400, and request a new code: it goes to the current address.

```ts
const issued = await auth.signInCode.request(currentEmail);
```

### The code from an earlier e-mail is refused with `CODE_INVALID`

**When:** the visitor asked for a code twice — pressed "send again", or
opened the form in two tabs — and typed the code of the first e-mail.
**Why:** every `request` issues a new code **with its own challenge**, and a
code is checked against the challenge it was sent with. The cookie or the
form field now holds the second challenge, so the first code does not
match it — and costs an attempt.
**Fix:** with `signInCode: { live: 'all' }` the earlier code stays usable, with
its own challenge only. By default, tell the visitor that only the last code
sent works, and put the
time it was sent in the e-mail's subject or text so they can tell the
e-mails apart. The earlier challenge is spent by the new `request`: the
first code, even with its own challenge, answers `TOKEN_SPENT` (under `'all'`
it does not, until another code is confirmed).

### `signInCode.request` answers `null` for a user who exists

**When:** `signInCode.request(email)`, for an address you can see in the
database.
**Why**, in the order to check:

1. **The user is inactive.** An inactive user gets no code, and the answer
   is the same as for nobody.
2. **It is another user type.** `clinic.patient.signInCode.request` looks
   among patients only; the same address may hold a user of another type.
3. **The address is not the type's e-mail field.** A type whose `email`
   option names `contact` is looked up by `contact`. A login that looks like
   an e-mail — a `username` of `ada@example.com` — is not an e-mail, and is
   `null` too.

The e-mail is trimmed and lowercased before the lookup, so case and
surrounding spaces are never the cause.
**Fix:** `setActive(user, true)`; call the right type's `signInCode`; name
the field with `email: 'contact'`. Do not tell the visitor which case it
was — the route answers the same page either way.

### `janus: signInCode.signUp` and `magicLink.signUp` wiring messages

`TypeError`, when `janus()` is called. With several user types the message
starts with `janus: users.<name>:`.

- **`…signUp must be a boolean or a function`** — anything else was given.
- **`…signUp needs a type whose login is its e-mail — password.login is "<field>", not "<email>"`** —
  the user a code creates has only an e-mail, so it could never hold that login.
  Make the e-mail the login, or create those users yourself.
- **`janus: signInCode.signUp is set per user type`** (or `magicLink.signUp`) —
  with `users`, write it on each type that signs up.
- **`…signInCode.live is set for the whole instance`** (also `magicLink.live` and
  `magicLink.enabled`) — the reverse: move it out of the type.
- **`…signInCode must be an object — { signUp }`** (or `magicLink`).

At compile time the same refusals sit on the `signUp` key:
`signInCode.signUp needs a type with an e-mail: …`,
`…needs a type whose login is its e-mail: password.login names another field`,
and `…needs a schema the e-mail alone satisfies: make its other fields
optional`.

### A sign-up code or link is refused with `TOKEN_UNKNOWN` — `<call>: no such challenge` / `no such token`

**When:** `signInCode.confirm` or `magicLink.confirm`, for an address nobody held
when it was asked for, with the right code.
**Why:** `signUp` is a function and it answered something other than `true` — a
`boolean` check that forgot to return is enough — or `signUp` was turned off
since the code or link was sent. Nobody is created. A refusal by the function
spends the code or link, and so does a link once `signUp` is off; a code is then
only counted an attempt, and its fifth spends it.
**Fix:** return `true` for the addresses to create. To tell the visitor why,
throw your own error from the function: it reaches the caller of `confirm`.

### `request` answers `null` for a new address under `signUp`

**When:** `signInCode.request` or `magicLink.request` on a type with `signUp`,
for an address nobody holds: nothing to send, and no error.
**Why:** the address is not one `signUp` mails — whitespace inside it, a control
or invisible character, one of `<>(),;:"[]\`, two `@`, an empty domain label,
more than 254 characters, a form NFKC would change — or the type's schema refuses
it, rewrites it, or needs another field.
**Fix:** pass the bare address (`ada@example.test`, never
`Ada <ada@example.test>`), and make the schema's other fields optional.

### A sign-up fails with `USER_INVALID` at `confirm`

**When:** `signInCode.confirm` or `magicLink.confirm` on a type with `signUp`,
with a code or link sent before the schema changed — a deployment — or past a
check that answers differently the second time.
**Why:** the schema no longer accepts the address alone, or now drops or
rewrites it (`does not keep the address signing up`). Nobody is created, and the
code or link is spent.
**Fix:** ask for a new one. Keep the other fields optional, and keep the e-mail
as given — trimmed and lowercased, and no other change.

### `TS2339: Property 'signInCode' does not exist on type 'TypeApi<…>'.`

Also `Property 'signInCode' does not exist on type 'Janus<…>'.`, with the
single-type form, `janus({ user })`.

**When:** `tsc`, on `auth.signInCode` or `clinic.<type>.signInCode`.
**Why:** the user type has no e-mail: no field called `email`, and no
`email` option naming one. A code has nowhere to be sent, so the flow is
absent from the type.
**Fix:** name the field that holds the e-mail:

```ts
janus({
  users: {
    staff: { schema: Staff, password: { login: 'username' }, email: 'workEmail' },
  },
  ...
});
```

---

## Sign-in codes by phone

The messages start with `phoneCode.request` or `phoneCode.confirm` — prefixed
by the type with several user types: `member.phoneCode.confirm: …`.
`phoneCode.confirm` refuses with the e-mailed code's `CODE_INVALID`,
`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED` and `USER_INACTIVE`, read as
[those entries](#sign-in-codes) say with `phoneCode` for `signInCode`.
[The phone code guide](guide/phone-code.md) has the whole flow.

### `phoneCode.request: too many codes asked for this phone number — the last one sent still works; use it, or wait for the next window`

`MailThrottledError` (`MAIL_THROTTLED`), with `retryAfter` and `userType`.

**When:** `phoneCode.request` (or `prepare`) for one number, past five requests
in the current 10-minute window — whether or not anybody holds the number.
**Why:** the mail throttle counts codes asked for a number, in a count of its
own: a loop on `signInCode.request` never shuts `phoneCode`. A refused request
issues and spends nothing, and the last code sent still works.
**Fix:** answer 429 with a `Retry-After` header, and tell the visitor to use
the last message they received or to wait `retryAfter` seconds. `janus` never
sees IP addresses and an SMS costs money: rate-limit the route per client
yourself. In tests, advance the clock past `retryAfter`, or wire
`mail: { throttle: false }`.

```ts
import { MailThrottledError } from '@softistx/janus';

try {
  await auth.member.phoneCode.request(phone);
} catch (error) {
  if (error instanceof MailThrottledError) {
    return new Response(null, { status: 429, headers: { 'retry-after': String(error.retryAfter) } });
  }
  throw error;
}
```

### `<call>: the phone number is in no international form (E.164)`

`UserInvalidError` (`USER_INVALID`), whose `issues` hold
`{ path: ['phone'], message: 'is not a phone number in international form (E.164)' }`
(the field is the one `phone` names). On `create` and `update` the message is
`<call>: the fields do not match the <type> schema (1 issue, at phone)`.

**When:** `phoneCode.request` or `prepare` with a value that is not a number in
E.164, before anything is counted — or `create`, `update` or `signUp` of a user
of a phone type whose number is not.
**Why:** `janus` reads separators (spaces, hyphens, dots, parentheses) away and a
leading `00` as `+`, then wants `+` and 8 to 15 digits, the first not a zero. A
national number such as `0612345678` is **not** read: which country it belongs
to is the application's to know.
**Fix:** convert it before the call, and answer the form 400:

```ts
const international = `+33${national.replace(/^0/, '')}`; // from the country the visitor chose
await auth.member.phoneCode.request(international);
```

### `phoneCode.confirm: the code was sent to a phone number the user no longer has`

`TokenError` (`TOKEN_STALE`), carrying the `userId`.

**When:** `phoneCode.confirm`, when the user's number changed while the code
was being confirmed — a write that raced it. A move by `update` before the
confirmation spends the user's sign-in codes instead, so that code is
`TOKEN_SPENT`, and moving back to the number revives none.
**Why:** the code proves a number, and signing in with it would mark as verified
one the user no longer holds. The challenge is spent.
**Fix:** answer 400 and request a new code: it goes to the current number.

### `PHONE_CHANGE_NEEDS_PROOF`

`PhoneChangeNeedsProofError`, 409, carrying `userId` and `userType`. Three
messages:

- `<call>: the user holds a second factor — setting or moving the phone number with update would leave it unproved and its first proof would drop it; use changePhone, which proves the new number and keeps both` (or `a passkey`): from `update`. Nothing was written. Prove the new number with `changePhone`, which keeps the factor and the passkeys, or leave the number as it is.
- `<call>: the phone number stopped being verified while the passkey was registered — nothing was kept; prove it with changePhone, then register again`: from `passkeys.register`, when the number lost its proof between the check and the write. The passkey was deleted; prove the number with `changePhone`, then register again.
- `<call>: the phone number is not verified — a second factor is enrolled after it is proved (changePhone), or once it is removed` (or `activated`, or `a passkey is registered`): prove the number with `changePhone` first, or remove it with `update`.
- `phoneCode.confirm: the account's e-mail is proved and its phone number is not — the number is proved from the account with changePhone, never by signing in with it; it was detached from the account`: on a type with both channels. The account is untouched but for the number, which is removed when the field is optional. Answer it as a refused sign-in. See [two channels on one account](guide/phone-code.md#two-channels-on-one-account).

### An e-mailed code and a phone code cancel each other

**When:** a visitor on a type with both an e-mail and a `phone` asked for a code
by SMS, then by e-mail (or the reverse), and typed the first one: `TOKEN_SPENT`.
Or the challenge of one channel was given to the other's `confirm`:
`TOKEN_UNKNOWN`, which costs an attempt.
**Why:** both codes are of one kind and, by default, **one is live per user**: a
`request` on either spends the other's (under `signInCode: { live: 'all' }` the
code confirmed spends the other instead). Each `confirm` also refuses the other channel's
challenge as unknown.
**Fix:** keep one cookie per flow, offer one channel at a time, and tell the
visitor only the last code sent works. Their throttles count apart: a loop on
one never shuts the other.

### `janus: the user type "<name>" configures phone and store.users does not keep phoneVerifiedAt …`

A `TypeError`, the full message: `janus: the user type "<name>" configures phone
and store.users does not keep phoneVerifiedAt (store.users.phoneProof is not
true) — createMemoryStores() and @softistx/janus-mongo's stores keep it;
@softistx/janus-drizzle's need defineJanusTables({ phone: true })`.

**When:** `janus()`, with a type that has `phone` over a users store that does not
say it keeps the phone proof.
**Why:** a store that drops `phoneVerifiedAt` would answer every proved number
as unproved and run the first proof — which drops the password and the second
factor — on every code.
**Fix:** over Drizzle, `defineJanusTables({ phone: true })` and run the migration
that adds the nullable `phone_verified_at` column; a store of your own keeps
`UserRecord.phoneVerifiedAt` and sets `phoneProof: true`
([the conformance cases](guide/adapters.md) `users.phoneVerifiedAtSlot` and
`users.phoneVerifiedAtAbsent` check it).

```ts
export const tables = defineJanusTables({ phone: true });
```

### `phoneCode.confirm` answers `USER_INVALID` for a number that signs up

`UserInvalidError`, from the first `confirm` of a type with `phone: { signUp: true }`.

**When:** the code was right, the number is new, and the user could not be created.
**Why:** the user is created from `{ [field]: phone }` alone, and the schema
refuses it — another field is required. The challenge is spent.
**Fix:** make the other fields optional and collect them after the sign-in, with
`update`. The compiler says so beforehand: see below.

### `TS2339: Property 'phoneCode' does not exist on type 'TypeApi<…>'.`

**When:** `tsc`, on `auth.phoneCode` or `clinic.<type>.phoneCode`.
**Why:** the type did not opt in. A field called `phone` is not enough, and
`phone` beside `users` (outside any type) is a compile error of its own.
**Fix:** name the field on the type:

```ts
janus({
  users: { member: { schema: z.object({ phone: z.string() }), phone: 'phone' } },
  store: createMemoryStores(),
});
```

### A `phone` option the compiler refuses

**When:** `tsc`, on a `phone` of a type.
**Why**, by what the error says:

- **`phone.signUp needs a schema the phone number alone satisfies: make its other fields optional`** — `signUp: true` creates the user from the number alone.
- **`"phoneVerified" is a field janus sets itself on a type with a phone; rename it`** — the schema of a phone type may not declare `phoneVerified`; it is the proof `janus` sets. Other types' schemas may use the name. At run time it is `USER_INVALID` (`set by janus, not by a request`).
- **`"<name>" is not a string field; name one of`** — the phone field must be a string field of the schema (optional allowed), and the error lists the fields that are.
- **`beside an e-mail the phone field must be optional: an unproved number is detached by the e-mail's first proof`** — on a type with an e-mail, write the phone `z.string().optional()`: the first proof of either channel removes the other's unproved identifier, which a required field forbids. A `password: { login: 'phone' }` beside an e-mail is refused the same way, since a login is required.

**Fix:** change the schema or the name; the message names it.

## Sign-in links

`magicLink.confirm`'s messages start with `magicLink.confirm` — prefixed by
the type with several user types: `patient.magicLink.confirm: …`.
`magicLink.request` throws nothing but `STORE_FAILED`,
[`MAGIC_LINK_DISABLED`](#magic_link_disabled--call-magic-link-sign-in-is-disabled) (so do `prepare` and `confirm`, with the switch off) and
[`MAIL_THROTTLED`](#mail_throttled--call-too-many-e-mails-asked-for-this-address--the-last-one-sent-still-works-use-it-or-wait-for-the-next-window):
an e-mail it cannot sign in is `null`. `magicLink.confirm` rejects with
[`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`](#token_unknown-token_spent-token_expired),
[`TOKEN_STALE`](#token_stale--call-the-token-was-sent-to-an-e-mail-the-user-no-longer-has),
[`USER_INACTIVE`](#user_inactive--call-the-user-is-inactive) and
[`VERSION_CONFLICT`](#version_conflict--call-expected-version-n-found-m);
each of those entries has a paragraph for it. On a type with a password or an e-mail in
an instance given a `secondFactor`, reading its `token` before narrowing on
`status` is the `TS2339` of `signIn`'s. [The sign-in link guide](guide/magic-link.md)
has the whole flow.

### A sign-in link answers `TOKEN_SPENT` on the user's first click

`magicLink.confirm: the token was already used`, when the user swears they
clicked once.

**When:** a route calls `magicLink.confirm` on the `GET` of the link — and
most often for users behind a corporate mail gateway, or of a webmail that
checks links.
**Why:** a mail scanner opened the link before the user did. Gateways,
safe-browsing checks and antivirus fetch every URL in an e-mail, and some
run the page's scripts; a `GET` that confirms spent the token for them.
**Fix:** make the link's `GET` a page that spends nothing, and confirm from
its button's `POST` — not from a script that submits by itself, which a
scanner that runs scripts submits too:

```ts
// GET /sign-in/link?token=…  → a page whose <form method="post"> holds the token, and a button
// POST /sign-in/link         → the one place that calls confirm
const token = String((await request.formData()).get('token') ?? '');
const signedIn = await auth.magicLink.confirm(token);
```

The [guide](guide/magic-link.md#confirming-from-a-post-never-from-the-links-get)
has the page, with the headers it needs.

### The link's own button answers `403`

**When:** the page the e-mailed link opens posts its token, and the route
that checks the `Origin` before `magicLink.confirm` refuses it — for every
user, or only on plain HTTP off `localhost` and in older browsers.
**Why:** the page is sent with `Referrer-Policy: no-referrer`, and under it
the browser posts the form with `Origin: null`. A check on `Origin` alone
refuses every such `POST`; one that tries `Sec-Fetch-Site: same-origin`
first refuses it wherever the browser sends no `Sec-Fetch-Site`. A
mismatched `ORIGIN` — `http` for `https`, a port, a trailing `/` — does the
same.
**Fix:** send the page with `Referrer-Policy: strict-origin`, and set
`ORIGIN` to the scheme, host and port the address bar shows. A `Referer`
then holds the origin only, never the path and its token, and the form
carries its real `Origin`:

```ts
new Response(html, { headers: { 'Referrer-Policy': 'strict-origin', 'Cache-Control': 'no-store' } }); // the GET page
if (request.headers.get('Origin') !== ORIGIN) return new Response(null, { status: 403 }); // on the POST
```

The [guide](guide/magic-link.md#confirming-from-a-post-never-from-the-links-get)
has the page and the route.

### The link signed in another device than the one that asked

**When:** a user asks for a link on a laptop and opens the e-mail on their
phone: the phone is signed in, the laptop still waits.
**Why:** the session opens in the browser that posts the token — whoever
opens the link signs in, wherever they open it. That is what a link is.
**Fix:** say on the page that asked "open the link on this device", or send
a [sign-in code](guide/sign-in-code.md) instead: it is typed into the page
that asked for it, so the sign-in completes there.

### `magicLink.request` answers `null` for a user who exists

**When:** `magicLink.request(email)`, for an address you can see in the
database.
**Why:** the same three causes as a
[sign-in code's `null`](#signincoderequest-answers-null-for-a-user-who-exists):
the user is inactive, is of another user type, or the address is not the
type's e-mail field.
**Fix:** as there. Do not tell the visitor which — the route answers the
same page either way.

### `TS2339: Property 'magicLink' does not exist on type 'TypeApi<…>'.`

Also `Property 'magicLink' does not exist on type 'Janus<…>'.`, with the
single-type form.

**When:** `tsc`, on `auth.magicLink` or `clinic.<type>.magicLink`.
**Why:** the user type has no e-mail, so a link has nowhere to be sent — as
for [`signInCode`](#ts2339-property-signincode-does-not-exist-on-type-typeapi).
Or `@softistx/janus` is older than 0.15, which brought `magicLink`.
**Fix:** name the field that holds the e-mail with the type's `email`
option, or upgrade `@softistx/janus`.

### `TS2559: Type 'string' has no properties in common with type 'SignInOptions'.`, on `magicLink.confirm`

Before 0.17: `TS2554: Expected 1 arguments, but got 2.`

**When:** `tsc`, on `magicLink.confirm(challenge, code)` — a sign-in code's
route copied for a link.
**Why:** a link carries no code: its token is the whole secret. The second
argument is `SignInOptions`, `{ device }`, which a string is not.
**Fix:** `magicLink.confirm(token)`, with the token the link's page posted —
and `magicLink.confirm(token, { device: cookie ?? null })` with
[devices](guide/devices.md).

---

## Step-up

The messages start with `stepUp.request` or `stepUp.confirm` — prefixed by
the type with several user types: `patient.stepUp.confirm: …`.
`stepUp.confirm` also rejects with
[`CODE_INVALID`](#code_invalid--call-the-code-does-not-match-or-was-already-used),
[`TOKEN_UNKNOWN`, `TOKEN_SPENT`, `TOKEN_EXPIRED`](#token_unknown-token_spent-token_expired),
[`TOKEN_STALE`](#token_stale--call-the-code-was-sent-to-an-e-mail-the-user-no-longer-has),
[`USER_INACTIVE`](#user_inactive--call-the-user-is-inactive) and
[`VERSION_CONFLICT`](#version_conflict--call-expected-version-n-found-m),
as `signInCode.confirm` does. [The step-up guide](guide/step-up.md) has the
whole flow.

### `STEP_UP_REQUIRED` — `assertFresh: the session proved who it is longer ago than maxAge — confirm with a step-up`

`StepUpRequiredError`, carrying the `userId`; `statusOf` answers 403, and
so does `@softistx/janus-hono`'s `janusErrors()`.

**When:** `assertFresh(session, maxAge)` — or `fresh(maxAge)` in a Hono
app, whose message starts `fresh():` instead — on a session that signed
in, or was last confirmed by a step-up, `maxAge` ago or more.
**Why:** the route asks for a recent proof of who the user is; renewal
keeps a session alive but proves nothing, so it never moves
`authenticatedAt`.
**Fix:** this is not a denial. Answer 403 with the code, and have the
client run a step-up, then send the request again:

```ts
const issued = await auth.stepUp.request(current.user);
// … the user types the code …
await auth.stepUp.confirm(request, challenge, code); // authenticatedAt: now
```

### `TOKEN_UNKNOWN` — `stepUp.confirm: no such challenge`, with a challenge just issued

**When:** `stepUp.confirm(request, challenge, code)`, with the challenge
`stepUp.request` answered a moment ago.
**Why**, in the order to check:

1. **The request presents no standing session.** `confirm` stamps the
   session the request carries: pass the request itself — the cookie or the
   `Authorization: Bearer` header — not a new one built without it.
2. **The session is another user's.** A challenge is confirmed on its
   user's own session only; one carried to another browser, signed in as
   someone else, is unknown there.
3. **The session was signed out, revoked or lapsed** since the challenge
   was issued — a password reset revokes every session.
4. **It is a sign-in code's challenge.** A step-up is a kind of its own: a
   `signInCode` challenge never confirms one.

**Fix:** confirm on the same request that asked; after a sign-out, sign in
again — which is fresh on its own.

### `TOKEN_UNKNOWN` — `stepUp.confirm: the session was signed out while the code was checked`

**When:** `stepUp.confirm`, when the session was revoked — a sign-out in
another tab, a password reset — between the check of the code and the
write that stamps the session.
**Why:** a confirmation never brings a revoked session back: the store
writes `authenticatedAt` only while `revokedAt` is empty. The challenge was
spent.
**Fix:** answer 401 and sign in again.

### `SECOND_FACTOR_ACTIVE` — `stepUp.confirm: the user's second factor became active since the code was sent — request a step-up again`

`SecondFactorError`, carrying the `userId`.

**When:** `stepUp.confirm` with an e-mailed code, for a user who activated
their second factor after `stepUp.request`.
**Why:** a step-up is never weaker than the sign-in the account asks for —
once the factor is active, only the app's code confirms. The challenge is
spent.
**Fix:** call `stepUp.request` again: it answers `via: 'secondFactor'`, and
the user types the code from their app.

### `SECOND_FACTOR_NOT_ENROLLED` — `stepUp.confirm: the user no longer has a second factor — request a step-up again`

`SecondFactorError`, carrying the `userId`.

**When:** `stepUp.confirm` on a challenge issued `via: 'secondFactor'`, for
a user whose factor was disabled since.
**Why:** there is no secret left to check the app's code against. The
challenge is spent.
**Fix:** call `stepUp.request` again: it answers `via: 'email'`, with a code
to send.

### `CODE_INVALID` — `stepUp.confirm: too many codes tried — wait for the next 15-minute window`

`TokenError`, `attemptsLeft: 0`, `reason: 'throttled'` and `retryAfter`, the seconds until the window frees.

**When:** `stepUp.confirm` with an app's code, after five app codes for
the same user in the current 15-minute window — across step-ups and
`secondFactor.regenerateRecoveryCodes`, which share the count.
**Why:** a challenge takes five attempts, but a stolen session could ask
for challenge after challenge; the window caps its guesses per user.
**Fix:** tell the user to wait `retryAfter` seconds: **a new challenge does
not help**. A challenge whose own five tries are spent while the window is
free is `CODE_INVALID` with `attemptsLeft: 0` and no `reason` — there, request
a new challenge. It is the
[same count as `regenerateRecoveryCodes`](#code_invalid--secondfactorregeneraterecoverycodes-too-many-codes-tried--wait-for-the-next-15-minute-window).

### `NOT_FOUND` — `stepUp.request: the user has no e-mail`

`NotFoundError`, carrying the `userId`.

**When:** `stepUp.request(user)` for a user whose e-mail field is empty —
an optional field left unset — and whose second factor is not active.
**Why:** the code has nowhere to be sent.
**Fix:** ask for the e-mail first. A user with an active second factor
never meets this: the step-up asks for their app's code.

### `TS2339: Property 'code' does not exist on type 'StepUpByEmail<…> | StepUpByApp<…>'.`

Followed by `Property 'code' does not exist on type 'StepUpByApp<…>'.`

**When:** `tsc`, on `issued.code` after `stepUp.request`, with
`secondFactor` configured on a type with a password, or on a passwordless type with an e-mail.
**Why:** a user whose factor is active is sent no code — the answer is
`via: 'secondFactor'`, with a challenge only. `request(user)` without `via`
answers `StepUpByEmail` or `StepUpByApp`; `request(user, { via: 'passkey' })`
(with `passkeys` configured) answers `StepUpByPasskey`, which has `options`
and no code either.
**Fix:** narrow on `via` first:

```ts
const issued = await auth.stepUp.request(user);
if (issued.via === 'email') await sendMail(issued.email, issued.code);
```

### `TS2339: Property 'stepUp' does not exist on type 'TypeApi<…>'.`

**When:** `tsc`, on `clinic.<type>.stepUp` or `auth.stepUp`.
**Why:** the user type has no e-mail, as for
[`signInCode`](#ts2339-property-signincode-does-not-exist-on-type-typeapi):
a code has nowhere to be sent.
**Fix:** name the field that holds the e-mail with the `email` option.

---

## Devices

The three messages below are bare `TypeError`s, thrown by a sign-in before
anything is written — a `signUp` creates no user. `<call>` is the call you
wrote: `signIn`, `secondFactor.recover`, `patient.magicLink.confirm`. A
device token itself is never refused: one that proves nothing is a new
device. [The devices guide](guide/devices.md) has the whole flow.

### `<call>: a device was given, but janus() has no devices — pass devices: { keys }`

**When:** a sign-in given `{ device }` — `{ device: null }` included — on a
`janus()` wired without `devices`. Most often one instance of several: the
one that serves another route — the second factor's code, a sign-in link —
was built from another configuration.
**Why:** a device token is signed and checked with `devices.keys`; without
keys there is nothing to sign it with, and answering `newDevice: false` would
hide a notice you meant to send.
**Fix:** give every `janus()` that signs users in the same `devices` — build
the configuration once and import it:

```ts
export const devices = { keys: [{ id: '2026-09', key: process.env.DEVICES_KEY_2026_09 ?? '' }] } as const;
janus({ ...config, devices });
```

Or stop passing `{ device }` where devices are not wanted.

### `<call>: options must be { device }, or left out — the token goes under device`

**When:** from JavaScript, or through a cast, options that are not an
object — most often the token itself, `auth.signIn(credentials, deviceOf(c))`,
where `{ device: deviceOf(c) }` belongs. Left unrefused, that sign-in would
be silently untracked: no token, no notice.
**Why:** the last argument is `SignInOptions`, `{ device }`, or nothing.
**Fix:**

```ts
await auth.signIn(credentials, { device: token ?? null });
```

### `passkeys.signIn: options.guard must be a function`

**When:** from JavaScript or through a cast, `auth.passkeys.signIn(challenge, response, { guard })` was given something that is not a function.
**Why:** it is checked before the challenge is spent, so the visitor loses nothing.
**Fix:** pass `guard: (user) => { … }` (it may be async and throws to refuse), or leave it out.

### `secondFactor.confirm: options.guard must be a function`

The same message with `secondFactor.recover:` in front is `recover`'s.

**When:** from JavaScript or through a cast, `secondFactor.confirm` or `secondFactor.recover` was given a `guard` that is not a function.
**Why:** it is checked before the challenge is counted, so the visitor loses nothing.
**Fix:** pass `guard: (user) => { … }` (it may be async and throws to refuse), or leave it out.

### `<call>: options.device must be the device token the client holds, or null when it holds none`

**When:** from JavaScript, or through a cast, a `device` that is neither a
string nor `null`: a number, an object — the cookie jar, a parsed cookie, the
previous `SignedIn` instead of its `deviceToken`. `undefined` is not refused:
it means "not tracked".
**Why:** `device` is the token the client holds, as a string, or `null` when
it holds none.
**Fix:**

```ts
await auth.signIn(credentials, { device: previous.deviceToken }); // the string, or null
```

### Every sign-in reports a new device

**When:** `newDevice` is `true` — and `user.newDeviceSignedIn` sent, and a
notice e-mailed — at every sign-in of a user who always uses the same
browser.
**Why:** the token the sign-in is given does not prove this user signed in
there. In order of likelihood:

- **the device cookie is not kept.** It was never set from `deviceToken`;
  it was set without `Max-Age` or `Expires`, so the browser drops it when it
  closes; it is `Secure` on a plain `http://` origin other than
  `localhost`; its `Path` or `Domain` leaves out a sign-in route; or it is
  written under one name and read under another;
- **a confirmation is given `null`** rather than the cookie — a
  `{ device: null }` written in the second factor's route — so each
  confirmation is a device holding no token;
- **a device key was removed**, or two instances hold different keys: each
  device is new once after a removal, and at every sign-in that reaches the
  other instance;
- **two people share the browser** and take turns: one cookie holds one
  user's token, and the other's proves nothing.

**Fix:** set the cookie from every answer's `deviceToken`, long-lived and
sent to every sign-in route, and read it under the same name:

```ts
headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken));
```

Give the confirmations the cookie too, and every `janus()` the same
`devices`. The shared browser is not a bug: it is the price of storing
nothing.

### `RangeError: deviceCookie(): maxAge must be a number of seconds from 0 to 34560000 (400 days), got …`

**When:** `deviceCookie(token, options)` is called
with a `maxAge` that is not a finite number from 0 to 34560000 — `NaN`,
`Infinity`, a negative value, or above 400 days — most often milliseconds
given where seconds belong. It throws after the sign-in completed: the
session exists, the response is not sent.
**Why:** a browser keeps a cookie 400 days at most, and `deviceCookie` refuses
a `maxAge` it would not keep rather than write it.
**Fix:** give seconds within 0 to 34560000 — or leave `maxAge` out, which is
400 days.

```ts
headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken, { maxAge: 60 * 60 * 24 * 180 })); // 180 days
```

### `TypeError: deviceCookie(): …` (a name, prefix or attribute the browser would refuse)

**When:** `deviceCookie(token, options)` is called
with a `name` that is not a valid cookie name, a `__Secure-` name without
`secure: true`, a `__Host-` name without `secure: true`, with a `path` other
than `'/'` or with a `domain`, or a `domain`, `path` or `sameSite` holding
`;`, a carriage return or a line feed. The message names the option.
**Why:** `deviceCookie` refuses what Hono's `setCookie` refuses: a browser
would drop the cookie, and a `;` or line break in an attribute could inject
another one.
**Fix:** meet the prefix's terms, or drop the prefix — `__Host-` asks `Secure`,
`Path=/` and no `Domain`; the adapters' `device` options are the same object.

```ts
headers.append('Set-Cookie', deviceCookie(signedIn.deviceToken, { name: '__Host-device' })); // Secure, Path=/, no Domain
```

### A new device is never reported: `newDevice` is always `false`

**When:** a user signs in from a browser that never saw them, and nothing is
reported: `newDevice: false`, `deviceToken: null`, no event.
**Why:**

- **no `device` was given** — absent, or `undefined`: a cookie read as
  `string | undefined` passed as it is, which compiles unless your tsconfig
  has `exactOptionalPropertyTypes`. Absent means *not tracked*, not *new*;
- **the device was not given again** to `secondFactor.confirm` or `recover`:
  for a user with an active second factor, the challenge `signIn` answered
  carries none, and the confirmation decides alone;
- `newDevice` read on `signUp`'s answer, which is never new.

**Fix:** pass `null` for a client with no token, and the device to every
call that opens a session:

```ts
const device = cookie ?? null;
const result = await auth.signIn(credentials, { device });
if (result.status === 'secondFactor') await auth.secondFactor.confirm(result.challenge, code, { device });
```

### `TS2379: Argument of type '{ device: string | undefined; }' is not assignable to parameter of type 'SignInOptions' with 'exactOptionalPropertyTypes: true'.`

It goes on: `Type 'string | undefined' is not assignable to type 'string | null'.`

**When:** `tsc`, with `exactOptionalPropertyTypes`, on a sign-in given a
cookie read as `string | undefined`.
**Why:** `undefined` would mean *not tracked*: a browser without a cookie
would never be given a token, and never reported. `null` says the client
holds none.
**Fix:** `{ device: cookie ?? null }`. Without that compiler option, the same
line compiles and tracks nothing — write `?? null` there too.

### `TS2739: Type '{ … }' is missing the following properties from type 'SignedIn<…>': newDevice, deviceToken`

**When:** `tsc`, on a `SignedIn` built by hand — a test double of `signIn`,
a stub of `auth` — after upgrading to 0.17.
**Why:** every answer that opens a session now carries `newDevice` and
`deviceToken`.
**Fix:**

```ts
const signedIn: SignedIn<User> = { status: 'signedIn', user, session, token, newDevice: false, deviceToken: null };
```

### `TS2559: Type 'string' has no properties in common with type 'SignInOptions'.`, on `secondFactor.confirm` or `signInCode.confirm`

Also: `Type '"<value>"' has no properties in common with type 'SignInOptions'.`
for a literal token, and `TS2345: Argument of type 'string | undefined' is
not assignable to parameter of type 'SignInOptions | undefined'.` — or
`'string | null'` — for a cookie or an earlier `deviceToken`, given as is.

**When:** `tsc`, on `secondFactor.confirm(challenge, code, token)` or
`signInCode.confirm(challenge, code, token)` — the device token given as a
bare string, or as a nullable one.
**Why:** the options come last, as an object: `{ device }`.
**Fix:** `secondFactor.confirm(challenge, code, { device: token ?? null })`.

### `TS2322: Type 'string | null' is not assignable to type 'string'.`, on `deviceToken`

**When:** `tsc`, reading `signedIn.deviceToken` as a `string` — to set a
cookie.
**Why:** it is `null` when the sign-in was given no `device`: nothing was
minted then.
**Fix:** set the cookie only for a token — `if (signedIn.deviceToken !==
null) …` — or give every sign-in a `device`.

---

## Social sign-in

### `FLOW_EXPIRED` — `social.complete: the flow is unknown, used or lapsed — start it again`

`SocialError`, 400.

**When:** the provider's callback reaches `social.complete` a second time (the visitor reloads or presses back), after more than `tokens.socialFlow` (ten minutes), or with a cookie value nobody issued.
**Why:** a flow is single-use. Once its `state` matched, every outcome — a success, `PROVIDER_ERROR`, `SIGN_UP_DISABLED` — spends it, and a lapsed one is spent too.
**Fix:** answer 400 and send the visitor to `social.start` again; clear the cookie with `auth.social.cookie.clear()`. Raise `tokens: { socialFlow: '15m' }` only if visitors take longer at the provider.

### `FLOW_MISMATCH` — `social.complete: the link this sign-in went through was removed while it ran`

`SocialError`, 400, `flowSpent: true`.

**When:** the provider account was unlinked (`social.unlink`, or a takeover by `social.unverifiedHolder: 'replace'`) while this sign-in through it was completing.
**Why:** `complete` reads the link again after writing the session, so a removed link leaves no session behind. The session was revoked, or the second-factor challenge spent.
**Fix:** send the visitor to `social.start` again; they are now treated as the account's link says.

### `FLOW_MISMATCH` — `social.complete: the link for this social account is older than the first proof of the user's e-mail, and cannot be used — start it again`

`SocialError`, 400, `flowSpent: true`.

**When:** a sign-in, a step-up or a link flow reaches a link made before a provider replaced the unverified holder of the account (`social.unverifiedHolder: 'replace'`, [`user.socialLinksSince`](guide/social.md#an-unverified-user-holds-the-e-mail)), and whose delete failed then.
**Why:** that link belonged to whoever held the account before its e-mail was proved, so it is not a way in. It is deleted as the refusal is answered.
**Fix:** send the visitor to `social.start` again: the link is gone, and the sign-in follows the provider's e-mail as for any unlinked account. If it keeps being refused, the store is failing the delete: fix that. If the link refused is the one just made by the legitimate owner, the clocks of your instances differ by more than the time between the two writes; synchronize them.

### `FLOW_MISMATCH` — `social.complete: the flow cookie is missing or malformed` / `the callback's state is not this flow's` / `the flow cookie's contents were changed` / `this link was started by another user`

`SocialError`, 400.

**When:** the callback arrives without the flow cookie, with a `state` that is not this flow's, with a cookie that was edited, or — for a link — from a different signed-in user than the one who started it.
**Why:** the cookie and the `state` bind a callback to the browser that started the flow. The usual cause is a cookie that did not travel: set on another host or path than the callback's, `Secure` on plain `http`, `SameSite=Strict` added by a proxy, or a BFF that never forwarded it. A missing cookie or a foreign `state` leaves the flow unspent; the other two spend it.

**A link flow also ends here when your session cookie is `sameSite: 'strict'`.** The provider's callback is a cross-site navigation, so the browser leaves a Strict cookie out, `authenticate` finds no session, the callback has no `current`, and the flow is spent. Use `sameSite: 'lax'` for the session cookie when users link accounts.

**A link flow started before the user's e-mail was proved ends here too** (`the user's e-mail was proved after this link was started — start it again`): a first proof of the address (a sign-in code or link, `verifyEmail`, `social.unverifiedHolder: 'replace'`) ends what was opened before it, a link waiting at the provider included. Call `social.link` again.

**Fix:** send the cookie with the callback request and give `complete` its value unchanged:

```ts
const flow = new RegExp(`(?:^|; )${auth.social.cookie.name}=([^;]*)`).exec(request.headers.get('cookie') ?? '')?.[1] ?? '';
await auth.social.complete({ callback: new URL(request.url).searchParams, flow, current }); // `current` only for a link
```

### `FLOW_PURPOSE_MISMATCH` — `social.complete: this is a sign-in flow, and a link flow was expected` / `this is a link flow, and a sign-in flow was expected`

`SocialError`, 400.

**When:** `social.complete` was given `purpose: 'link'` and the flow came from `social.start`, or `purpose: 'signIn'` and it came from `social.link`.
**Why:** `start` and `link` answer the same kind of `flow` string, and `complete` alone tells them apart. The `purpose` makes an endpoint that is only for one kind refuse the other before the provider is called, so a sign-in flow handed to a link endpoint cannot sign anybody in. The flow is spent (`flowSpent: true`); nothing was linked or signed in.
**Fix:** a mismatch is a wrong endpoint or a forged request: clear the cookie, answer 400 and start the right flow. If both kinds legitimately reach the endpoint, leave `purpose` out.

```ts
await auth.social.complete({ callback, flow, current, purpose: 'link' });
```

### `RETURN_TO_INVALID` — `social.start: returnTo must be a path of this site — starting with a single "/", with no "\", no empty or "." segment and no scheme`

`SocialError`, 400. Also from `social.link`.

**When:** `returnTo` is a full URL, starts with `//`, has an empty, `.` or `..` segment (`/.//evil.test` reads as `//evil.test` in a browser), holds a backslash or a control character, or is over 2048 characters.
**Why:** a `returnTo` the visitor is redirected to after sign-in is an open redirect unless it stays on your site. Nothing was started.
**Fix:** pass a path; take it from your own state, not from a raw query string:

```ts
await auth.social.start({ provider: 'google', returnTo: '/billing?plan=pro' });
```

### The provider's avatar never shows

**When:** a user signs in with a social provider that has a photo, and `user.avatar` stays `null`.

**Why:** janus never sets the avatar from a provider. `social.complete` and the `user.socialLinked` event give you `profile.picture`, and nothing more happens: the core fetches nothing and stores nothing. Also, `profile.picture` is absent when the provider sent no picture (the claim is missing, or the `profile` scope was not asked), when its value is not an absolute `https:` URL, or when it is longer than 2048 characters: the core drops it. On a provider whose picture is per tenant (the provider), a tenant without a photo for the user sends none.

**Fix:** read `done.profile.picture`; when it is a string, download it server-side into your storage and call `avatar.set` (the whole recipe, with limits and when to import: [the provider's picture as the avatar](guide/avatars.md#use-the-providers-picture-as-the-users-avatar)). When it is `undefined`, check the provider's scopes (`profile` for an OIDC provider) and log `identity.picture` in your provider's `exchange`:

```ts
// importAvatar is yours: download, store, avatar.set
if (done.status === 'signedIn' || done.status === 'linked') {
	if (done.profile.picture !== undefined) await importAvatar(done.user.id, done.profile.picture);
}
```

### `PROVIDER_ERROR` — `social.complete: the provider "<name>" failed`

`SocialError`, 502, carrying `provider` and `reason`: `'denied'`, `'refused'` or `'unreachable'`. The original failure is its `cause`. Also from `social.start`, when the provider is unreachable; and `social.complete: the provider "<name>" answered no usable identity — accountId, email and emailVerified are required` for an identity the core cannot keep.

**When:** the visitor refused at the provider (`denied`), the token exchange or the ID token check failed (`refused`), or the provider could not be reached, at `start` or at `complete` (`unreachable`).
**Why:** `exchange` or `authorizationUrl` threw. Any failure of the provider becomes this code, so the core never answers a provider's message. An identity with an empty, over-512-character or NUL-holding `accountId`, or without a string `email` and a boolean `emailVerified`, is `refused` too.
**Fix:** answer 502, show the visitor a neutral "try again", and read `reason` and `cause` in your logs. **Never put `reason` in a response body.** If it is always `refused`, check the provider's client id, secret and redirect URI:

```ts
if (error instanceof SocialError && error.code === 'PROVIDER_ERROR') logger.warn({ provider: error.provider, reason: error.reason, cause: error.cause });
```

### `SOCIAL_PROVIDER_UNKNOWN` — `social.start: the user type configures no such social provider`

`SocialError`, 404, carrying `provider`. Also `this user's type configures no social provider` when the type has none.

**When:** `social.start`, `social.link` or `social.complete` named a provider the user type does not have: the name is not under `social.providers`, **and** either there is no `social.resolveProvider`, the name fails the provider-name pattern (the resolver is never called for it), the resolver answered `null`, or the connection was removed between `start` and `complete` (then the error carries `flowSpent: true` and the flow's `returnTo`).
**Why:** the name came from a URL or a form (`/auth/:provider`) and is not one of yours. Names are lowercase letters, digits and `-`, starting with a letter, at most 32 characters.
**Not this:** a `StoreFailure` thrown by `resolveProvider` propagates as itself, it is never an unknown provider: check the resolver's database.
**Fix:** answer 404 and list the providers explicitly, or make the resolver answer the connection:

```ts
const social = { providers: { google, github } }; // a request for /auth/gitlab is SOCIAL_PROVIDER_UNKNOWN
```

### `janus: social.providers must name at least one provider, or social.resolveProvider must be given`

A `TypeError` at wiring, and a compile error: `social` has neither a non-empty `providers` nor a `resolveProvider`.

**Fix:** list the providers, give a resolver, or both.

```ts
social: { providers: { google } }, // or: { resolveProvider: async (name) => lookup(name) }
```

### `janus: social.resolveProvider must be a function …`

A `TypeError` at wiring: `resolveProvider` is not a function (a map, a provider, a string).

**Fix:** give `(name) => Promise<SocialProvider | null>`; a map of providers goes under `providers`.

### `social.resolveProvider("<name>") must answer a provider …`

A `TypeError` at `start`, `link` or `complete`: the resolver answered something that is neither `null` nor an object with `authorizationUrl` and `exchange` (`undefined` from a missing `return`, a record not turned into a provider).

**Why:** a bug in the resolver, not a refusal. At `complete` the flow was already spent, so the user starts again.
**Fix:** answer `null` for an unknown name and a built `SocialProvider` otherwise.

### `federatedAmr: …`

A `TypeError` at wiring (`social.providers.<name>`) or when `social.resolveProvider("<name>")` answers a provider: the provider's `federatedAmr` has an unknown key, is not `{ acr?, amr? }`, maps an upstream value to something other than a non-empty array, or lists a method outside RFC 8176.

**Why:** the mapping decides what the session records, so a bad one is refused rather than guessed. `fed` is always recorded and cannot be listed.
**Fix:** keep only `acr` and `amr`, map each upstream value to an array of RFC 8176 methods (`pwd`, `otp`, `hwk`, `user`, `mfa`, `sms`, `swk`, `pin`, `fpt`, `face`, `iris`, `retina`, `mca`, `sc`, `tel`, `vbm`, `geo`, `kba`, `rba`, `wia`), and drop `fed`.

### `SIGN_UP_DISABLED` — `social.complete: nobody holds this account's e-mail, and the user type does not sign strangers up`

`SocialError`, 403, carrying `provider`.

**When:** a visitor signs in with a provider account that is not linked, and no user of the type holds its e-mail.
**Why:** `social.signUp` is absent or `false`, so a stranger is refused. Nothing was created. The answer tells the visitor that no account holds that address.
**Fix:** to let strangers in, give the type a `signUp`; to keep them out, tell the visitor to sign up or be invited first, then link the provider:

```ts
social: { providers: { google }, signUp: (profile) => ({ email: profile.email ?? '', name: profile.name ?? 'Unnamed' }) },
```

### `EMAIL_NOT_VERIFIED_FOR_LINK` — `social.complete: a user holds this e-mail, and the provider or the account does not vouch for it — sign in another way, then link the account`

`SocialError`, 409, carrying `provider`.

**When:** the provider's account is not linked, and a user of the type holds its e-mail, but the provider reports `emailVerified: false` or the local account never verified its address.
**Why:** linking on an address one side has not proved would hand the account to whoever controls the unproven side. Nothing was linked. The answer tells the visitor an account exists for that address.
**Fix:** the user signs in the way they have, and links from `social.link`, which needs no e-mail match. If the local address is unverified, have them prove it first (`verifyEmail.confirm`). If the account was registered by somebody else, they recover it: `resetPassword`, or `verifyEmail` with `{ firstProof: true }`, which prove the address and drop the squatter's password.
**Also:** where anyone can create an unverified account for an address, this refusal locks its real owner out of the provider sign-in. `social.unverifiedHolder: 'replace'` (or a function, per provider and address) lets a provider that vouches for the e-mail take the unverified account over: its credentials, links and sessions go first, and the answer carries `replaced: true`. See [social sign-in](guide/social.md#an-unverified-user-holds-the-e-mail).

### `SOCIAL_ACCOUNT_TAKEN` — `social.complete: this social account is already linked to another user`

`SocialError`, 409, carrying `provider`.

**When:** a link flow completes with a provider account another user holds, or a sign-in finds the account linked to a user of another type.
**Why:** a provider account links to one user per instance, so one Google account cannot be both a patient and a staff member.
**Fix:** answer 409. The other user unlinks it (`social.unlink`) first, or the visitor uses another provider account.

### `SOCIAL_STEP_UP_UNMET` — `social.complete: the provider's answer does not prove the step-up the flow asked for`

`SocialError`, 403, carrying `provider`, `returnTo`, `flowSpent: true` and `reason` (`'acr'` or `'authTime'`, for logs only).

**When:** a flow started with `stepUp` completes and the identity has no `acr` or one that was not asked for, no `authTime` or one older than `maxAge` plus 60 s, or the provider stopped setting `supportsStepUp` since `start`.
**Why:** `acr_values` and `max_age` are requests, and the provider may ignore them; the core trusts only the evidence the identity carries, on its own clock, and a missing one is unmet. The flow is spent and nobody signed in or linked.
**Fix:** answer 403 or send the visitor back with `?socialError=SOCIAL_STEP_UP_UNMET` and offer to try again; log `reason`. If every attempt fails, check that the provider honours `acr_values` (some, such as Google, do not) and reports `acr` / `auth_time`.

### `LAST_SIGN_IN_METHOD` — `social.unlink: this is the user's only way to sign in — set a password or link another account first`

`SocialError`, 409, carrying `provider`.

**When:** `social.unlink` for a user with no password, no other link and, on a type with no password, no verified e-mail.
**Why:** deleting the link would lock the user out. The check counts a password, the other links and — on a type with no password — a verified e-mail. Nothing was deleted.
**Fix:** answer 409; ask the user to add a way in, then unlink:

```ts
await auth.setPassword(user, newPassword); // or link another account, then:
await auth.social.unlink(user, { provider: 'google', accountId });
```

### `EMAIL_UNVERIFIED` — `social.complete: the provider does not vouch for an e-mail, so no account is created`

`EmailUnverifiedError`, 403, carrying `provider`.

**When:** a stranger signs in with a provider that reports `emailVerified: false` or no e-mail, on a type with `social.signUp`.
**Why:** a user is created only for an e-mail the provider vouches for. Nothing was created.
**Fix:** answer 403 and ask the visitor to use a provider account with a verified address, or to sign up another way. If your provider package knows the address is verified, make it report `emailVerified: true` — never by default.

### `janus: the user type "<name>" configures social and store.socialLinks is missing …`

A `TypeError` at wiring: `<where>: the user type "<name>" configures social and store.socialLinks is missing — createMemoryStores() has it; an adapter's stores need its social links table or collection`.

**When:** `janus()` with a user type that configures `social`, on stores that lack the `socialLinks` slot.
**Why:** the links between users and provider accounts have nowhere to live. Stores written before social sign-in have no such slot.
**Fix:** use `createMemoryStores()`, or upgrade the adapter and run its migration (the links table or collection, and the `socialFlow` token kind):

```ts
const store = { ...createMemoryStores(), ...adapterStores, socialLinks: adapterSocialLinks };
```

### `social.countLinks: store.socialLinks does not implement countSocialLinks …`

An `UnsupportedError` (`UNSUPPORTED`, 501) when `auth.social.countLinks(...)` is called: `social.countLinks: store.socialLinks does not implement countSocialLinks — use a store that does, or implement the method`.

**When:** `countLinks` on a store whose `socialLinks` slot does not implement the optional `countSocialLinks(provider)`.
**Why:** the method is optional on the port, so a store written before it compiles and signs in; only the count needs it.
**Fix:** upgrade `@softistx/janus-mongo` or `@softistx/janus-drizzle`, use `createMemoryStores()`, or add the method to your store:

```ts
const socialLinks = { ...mine, countSocialLinks: (provider) => countRows({ provider }) };
```

### `janus: social.unverifiedHolder must be 'refuse', 'replace' or a function …`

A `TypeError` at wiring: `<at>: social.unverifiedHolder must be 'refuse', 'replace' or a function that takes the holder and the profile and answers one of them`.

**When:** `social: { unverifiedHolder }` is something else: `true`, another word, an object.
**Why:** the option decides whether a provider may take over an unverified account, so a value that is not understood is refused, not read as a default.
**Fix:** leave it out (`'refuse'`), or pass `'replace'` or a function:

```ts
social: {
	providers: { google },
	unverifiedHolder: (holder, profile) => (profile.provider === 'google' ? 'replace' : 'refuse'),
},
```

See [social sign-in](guide/social.md#an-unverified-user-holds-the-e-mail).

### `janus: social.signUp needs a type whose login is its e-mail …`

A `TypeError` at wiring, and a compile error: `<at>: social.signUp needs a type whose login is its e-mail — password.login is "<field>", not "<email field>"`.

**When:** `social: { signUp }` on a type that signs in with a username, or any login other than its e-mail.
**Why:** a provider would claim a login on the strength of an e-mail alone; a taken username would reveal an account.
**Fix:** drop `signUp` (strangers get `SIGN_UP_DISABLED`), sign users up another way and link, or make the e-mail the login:

```ts
password: { login: 'email' },
```

---

## Passkeys

### `PASSKEY_INVALID` — `passkeys.register: the browser's response did not verify (<reason>) — ask for new options`

`PasskeyError`, 400, carrying `reason` (`malformed`, `challenge`, `origin`, `rpId`, `userVerification`, `signature`, `counterRegression`, `unsupported`), `userId` and `userType`.

**When:** `passkeys.register` was given a response the verifier refused.
**Why:** the response is not the one the options asked for: a wrong `challenge`, an `origin` or `rpId` that is not the configured one, a user who was not verified when `userVerification` is `'required'`, a bad signature, or JSON that is not a credential. The challenge is spent either way. `reason` is for your logs; do not send it to the page.
**Fix:** answer 400, and ask for new options. For `origin` or `rpId`, compare `passkeys.origins` and `rpId` with the address bar the page is served from.

```ts
const { options, challenge } = await auth.passkeys.registrationOptions(user);
```

### `PASSKEY_INVALID` — `<call>: name must be 1 to 100 characters once trimmed`

`PasskeyError`, 400, carrying `field: 'name'`.

**When:** `passkeys.register` or `passkeys.rename` with a name that is empty, over 100 characters once trimmed, not a string, or holding a NUL or a lone surrogate.
**Why:** the name is what the user sees in their list. `register` checks it before the challenge is spent, so the user can correct it and send the same response again.
**Fix:** answer 400 with `field`, and let the user retype the name.

### `PASSKEY_INVALID` — `passkeys.signInOptions: rpId is neither the instance's nor a configured legacy one`

`PasskeyError`, 400, carrying `reason: 'rpId'`. Nothing is issued.

**When:** `passkeys.signInOptions({ rpId })` with a value that is not a string, or that is neither `passkeys.rpId` nor the `rpId` of an entry of `passkeys.legacyRpIds` (a match is exact: no case folding, suffix or prefix). Also after a sunset: the entry was removed while the page still asked for it.
**Why:** a challenge is bound to one relying party, and only the configured ones may be asked for.
**Fix:** ask for the rpId of the host the visitor is on, and only when it is a legacy one you still list; otherwise call `signInOptions()` with no argument. A legacy passkey whose entry was removed no longer signs in: the user signs in another way and registers a passkey again under the instance's rpId.

**Imported records are compared exactly.** A record's `rpId` must equal the entry's `rpId` (lowercase, no port, no trailing dot) and its `userHandle` must be the unpadded base64url the browser sends; anything else is refused with `CREDENTIALS_INVALID`.

### `PASSKEY_TAKEN` — `passkeys.register: this credential is already registered`

`PasskeyError`, 409.

**When:** the credential the response proved is already stored, for this user or another.
**Why:** a credential id is unique across all users, and the first registration keeps it. Nothing was written. The excluded credentials in `registrationOptions` make a browser refuse the same authenticator for the same user, so this is mostly a replay or a cloned response.
**Fix:** answer 409; to replace a passkey, `passkeys.remove` it first.

### `PASSKEY_LIMIT` — `passkeys.register: the user already holds <n> passkeys — remove one first`

`PasskeyLimitError`, 409, carrying `maxActive` (the cap) and `userId`.

**When:** `passkeys.register` for a user who already holds `passkeys.maxPerUser` passkeys (10 by default).
**Why:** a cap keeps a stolen session from filling the list. It is checked before the challenge is spent, so the same challenge and response work once a passkey is removed.
**Fix:** answer 409 and let the user remove one (`passkeys.list`, then `passkeys.remove`), or raise the cap:

```ts
passkeys: { /* … */ maxPerUser: 20 },
```

### `SECOND_FACTOR_NOT_ENROLLED` — `passkeys.registrationOptions: the user has no active TOTP — a passkey is only registered beside one`

Only with `passkeys.firstFactor` off: with it on, a passkey needs no TOTP.

`SecondFactorError`, 409, carrying `userId` and `userType`. Also from `passkeys.register` when the TOTP was disabled between the two calls, or while the passkey was being stored: the passkey is deleted then, with no event.

**When:** a user without an **active** TOTP — none, or one enrolled but never activated — asks to register a passkey.
**Why:** a passkey is a second factor beside TOTP, never instead of it.
**Fix:** answer 409 and send the user through `secondFactor.enroll` and `activate` first. A passkey-only user is served by `passkeys: { firstFactor: true }`, which also lets `stepUp.request(user, { via: 'passkey' })` work without a TOTP (user verification then required); `stepUp.request` raises the same code, with `a passkey is only registered beside one`, while it is off.

### `CODE_INVALID` — `secondFactor.confirmPasskey` / `stepUp.confirmPasskey` refused an assertion

A passkey step-up of a user with no active TOTP also refuses an assertion without user verification (`userVerified: false`).

`TokenError`, 401, carrying `attemptsLeft`, `userId` and `userType`.

**When:** the browser's answer did not verify; named a credential that is not the user's or does not exist; was made for another challenge (another `signIn`, or a step-up's); had a counter that did not move forward (both counters non-zero) — which also emits `user.passkeyCloneSuspected`; or the sealing keys were rotated between `signIn` and the assertion.
**Why:** every such refusal is one attempt of the challenge's five, shared with the app's codes, and tells the visitor nothing more. The cause is in the verifier's `reason` only if your verifier logs it, and in `user.passkeyCloneSuspected` for a regression.
**Fix:** let the user try again (`attemptsLeft`), or sign in again once it reaches `0`. If every assertion fails, check that the page passed `result.passkeyOptions` (or `issued.options`) unchanged to `navigator.credentials.get`, and that `rpId` and `origins` match the page. A regression that is a false alarm (a restored backup) is cleared by removing the passkey and registering it again.

```ts
if (result.status === 'secondFactor' && result.methods.includes('passkey')) {
	const assertion = await navigator.credentials.get({ publicKey: parse(result.passkeyOptions) });
}
```

### `SECOND_FACTOR_NOT_ENROLLED` — `stepUp.request: the user holds no passkey …`

`SecondFactorError`, 409, carrying `userId` and `userType`. Also `stepUp.confirmPasskey: the user no longer has a second factor — request a step-up again` (the TOTP was disabled between the request and the confirmation: the challenge is spent), and `secondFactor.confirmPasskey: the user no longer has a second factor — sign in again`.

**When:** `stepUp.request(user, { via: 'passkey' })` for a user with no passkey, or without an active TOTP while `passkeys.firstFactor` is off.
**Why:** nothing could answer the challenge, and a code is not silently sent instead.
**Fix:** for the "no longer has a second factor" form, request a new step-up (or sign in again) with what the user has now. Otherwise offer `stepUp.request(user)` (the app's code) to a user with no passkey, or send them to register one. Read `result.methods` / `passkeys.list(user)` to decide which to offer.

### `CREDENTIALS_INVALID` with `reason: 'passkey'`, and the `TypeError` naming `passkeys.firstFactor`

`CredentialError`, 401, from `passkeys.signIn`. The other is a `TypeError` from `passkeys.signInOptions` or `passkeys.signIn` naming `passkeys.firstFactor`.

**When:** the assertion was refused: unknown credential (including one made on another store), malformed response, a user handle that does not match, wrong `rpId` or origin, or a counter regression (which also emits `user.passkeyCloneSuspected`). A missing, unknown, spent or lapsed challenge is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or `TOKEN_EXPIRED` instead; an inactive user or unverified e-mail is `USER_INACTIVE` or `EMAIL_UNVERIFIED`, only once the assertion verified. The `TypeError` is a call made with `firstFactor` off.
**Why:** one answer for every cause, so the response does not tell an attacker which part failed; the challenge is spent by the first try.
**Fix:** answer 401 (for the `TOKEN_*` errors too) and ask for new `signInOptions`. For the `TypeError`, turn it on:

```ts
passkeys: { /* … */ firstFactor: true },
```

### `janus: passkeys needs secondFactor …`, `store.passkeys is missing`, `passkeys.rpId` / `origins` / `verifier` …

A `TypeError` at wiring, and for the first two a compile error on the `passkeys` key.

**When:** `passkeys` without `secondFactor` and without `firstFactor: true` (first-factor passkeys seal nothing and need no sealing key); with a store that has no `passkeys` slot (`janus() is given passkeys and store.passkeys is missing`); an `rpId` that is not a lowercase host; no `origins`, or one that is not an `https` origin (or `http://localhost` / `http://<name>.localhost` / `http://127.0.0.1`, any port) on `rpId`; a `relatedOrigins` entry that is not a well-formed `https` origin; a `verifier` missing a method; a `userVerification` outside the three; a `freshWithin` that is not a duration; a `maxPerUser` that is not a positive integer.
**Why:** each would make registration fail for every user, or accept a response from the wrong place.
**An origin on another domain** (`passkeys.origins: "https://…" is not on rpId "example.com" — a credential is only usable from rpId or one of its subdomains`): `origins` only takes `rpId` and its subdomains. List the other domain in `relatedOrigins` instead, and serve `/.well-known/webauthn` on the `rpId` host ([related origins](guide/passkeys.md#related-origins)). `relatedOrigins` entries must be `https` origins with no path.
**`passkeys.legacyRpIds[i]`** (an rpId that is the instance's, listed twice, or not a lowercase host; no origins; an origin off that entry's rpId): a legacy entry is another relying party, with origins of its own. Remove the duplicate or the instance's own rpId from the list.
**Fix:** read the message, which names the key:

```ts
passkeys: {
	rpId: 'example.com',                  // no scheme, port or path
	rpName: 'Clinic',
	origins: ['https://app.example.com'], // on rpId
	verifier: simpleWebAuthnVerifier(),
},
```

Passkeys alone need no `secondFactor`: pass `firstFactor: true`. In local
development, `rpId: 'localhost'` with `origins: ['http://localhost:5173']` is
accepted, and so is `http://127.0.0.1` on any port. A multi-tenant dev setup
can use `rpId: 'tenant.app.localhost'` with
`origins: ['http://tenant.app.localhost:3000']`: every `*.localhost` host is a
secure context in browsers, so `http` is accepted there too. Any other `http`
host is refused. Browsers refuse an IP address as `rpId`, so prefer
`localhost`.

An adapter's stores need their passkeys table or collection — [writing an adapter](guide/adapters.md).

---

## Copying credentials (`copyCredentials`)

A `CopyCredentialsRefusal` is a `TypeError` with a closed `reason` and `afterWrite`; its message names no secret, hash or credential id. `afterWrite` says whether anything this run wrote is still stored on the target when it stops: `false` for a refusal before the first write, a passkeys-only or links-only run fully withdrawn, or a first link held; `true` when the password or second factor, or passkeys or links not withdrawn, remain (see the "meanwhile" entries below). For a failure that is not a refusal (a `StoreFailure`), `copiedBeforeFailure(error)` answers the report of what stayed, or `undefined` (read the target again after a `StoreFailure`: a write may have committed before the throw, so the report can undercount); a run that left something also sends one `user.credentialsCopied` event with `partial: true`. See [the guide](guide/account-merge.md).

### `copyCredentials: <name> must be an object` / `has a key it does not take` / `must be a plain value` / `.auth must be what janus() answered` / `.user must be a user` / `.user.id must be a non-empty string` — reason `invalid-options`

**When:** the options carry a key the call does not list, a value is an accessor, `from` or `to` lacks an `auth` or a user with a string `id`.
**Why:** the call reads own data properties only, so nothing inherited or computed between the check and the write can widen what is copied.
**Fix:** pass plain `from` and `to` objects, `{ auth, user: { id } }`.

### `copyCredentials: take.<kind> must be true or false, and is required` / `take asks for nothing: set at least one kind to true` — reason `invalid-options`

**Fix:** pass `take: { password, secondFactor, passkeys, socialLinks }`, four booleans, at least one `true`.

### `copyCredentials: from.auth and to.auth must be what janus() answered` — reason `unknown-instance`

**Why:** the object is not an instance built by `janus()` in this process (a copy, a mock, or an instance from another copy of `@softistx/janus`).
**Fix:** pass the very `auth` `janus()` returned, from one process that holds both instances, with one copy of `@softistx/janus` installed.

### `copyCredentials: the source and the target are the same user` — reason `same-user`

**Fix:** the two users must differ.

### `copyCredentials: the source and the target are on the same instance: copying credentials is for two instances` — reason `same-instance`

**Why:** both sides are one instance, or two instances over one store object: copying would only duplicate credentials inside it. Two separate `janus()` wrappers built over one database through two store objects are not detected: never do that.
**Fix:** use two separate instances.

### `copyCredentials: the source user does not exist` / `the target user does not exist` — reasons `source-missing`, `target-missing`

**Fix:** pass the id of an existing user of each instance.

### `copyCredentials: the target user has a type its instance does not know` / `the source user has a type its instance does not know` — reasons `target-missing`, `source-missing`

**Fix:** the user's `type` is not one of its instance's `types`: wire the type or pick another user.

### `copyCredentials: the source user is disabled` / `the target user is disabled` — reasons `source-disabled`, `target-disabled`

**Fix:** enable the user first.

### `copyCredentials: the source user e-mail or phone number is not proved: only a user who proved them is a person to copy from` — reason `source-unproved`

**Why:** an unproved address was typed in by whoever registered it, so the account may belong to a stranger who squatted the person's address; copying from it would carry the real owner's credentials away.
**Fix:** have the person prove the address (`verifyEmail`, `phoneCode.confirm`) on the source instance, or pick the right source user.

### `copyCredentials: the target user e-mail or phone number is not proved: prove it first (verifyEmail, phoneCode.confirm)` — reason `target-unproved`

**Why:** the credentials would land on an account whose address nobody proved.
**Fix:** prove the target's address first. Nothing was written.

### `copyCredentials: the source user has a second factor and the target would sign in without one` — reason `second-factor-required`

**Why:** copying the password or the social links alone would let the target in with one step where the source needs two.
**Fix:** also take `secondFactor`, or enrol one on the target user first.

### `copyCredentials: the source second-factor secret does not open …` — reason `secret-unreadable`

**Why:** the source's seed was sealed under a key its instance no longer holds, or for another user id. It fails closed rather than copy an unreadable seed.
**Fix:** put the key back in the source's `secondFactor.keys`, or leave `secondFactor` out of `take` and ask the person to enroll again.

### `copyCredentials: the target user already has another second factor — remove it first` — reason `second-factor-differs`

**Fix:** the target's own factor is never replaced: disable it (a step-up) first, or leave `secondFactor` out.

### `copyCredentials: a passkey belongs to a relying party the target instance does not list in passkeys.legacyRpIds, so it could never sign in` — reason `passkey-rpid-unlisted`

**Why:** a passkey signs in only under its own `rpId`: the target's `rpId` or one of its `legacyRpIds`.
**Fix:** add the source's `rpId` to the target's `passkeys.legacyRpIds` with its origins, or leave `passkeys` out. See [passkeys](guide/passkeys.md#passkeys-registered-under-another-rpid-merging-instances).

### `copyCredentials: a social account is already linked to another user of the target instance` — reason `social-link-held`

**Why:** the provider's subject belongs to a different target user: two accounts of the target already claim it. (A passkey id another target user holds is not a refusal: it is skipped and counted in `passkeys.held`.)
**Fix:** decide which account is the person and unlink it from the other one. Nothing was copied.

### `copyCredentials: the target user would hold a passkey and no active second factor: take the second factor too, or turn passkeys.firstFactor on` — reason `passkey-needs-second-factor`

**Fix:** also take `secondFactor`, or turn `passkeys.firstFactor` on in the target.

### `copyCredentials: the target user would hold more than <n> passkeys` — reason `passkey-limit`

**Fix:** raise `passkeys.maxPerUser` on the target, or remove one of its passkeys.

### `copyCredentials: no verifier of the target instance reads the source hash — wire one in verifiers` — reason `password-unverifiable`

**Why:** the target has no verifier for the hash prefix (an argon2 or bcrypt hash, a pepper or a custom hasher of the old instance).
**Fix:** wire the same verifier in the target's `verifiers`.

### `copyCredentials: the target user type does not sign in with a password` — reason `password-unsupported`

**Fix:** leave `password` out, or give the target type a password.

### `copyCredentials: the target instance has no secondFactor wiring` / `no passkeys wiring` / `the target user type has no social sign-in` — reasons `second-factor-unconfigured`, `passkeys-unconfigured`, `social-unconfigured`

**Fix:** wire that feature on the target, or leave the kind out of `take`.

### `copyCredentials: a link belongs to a provider the target instance does not configure` — reason `social-provider-unknown`

**Fix:** configure the provider on the target type, or leave `socialLinks` out.

### `copyCredentials: the target user was removed meanwhile` / `was disabled meanwhile` / `the target user e-mail or phone number is no longer proved` / `the target user lost its active second factor meanwhile` — reasons `target-missing`, `target-disabled`, `target-unproved`, `passkey-needs-second-factor`, with `afterWrite` `true` when something stays

**Why:** the target changed while the passkeys or links were being inserted. Those of this run are withdrawn; the password and second factor already written stay (then `afterWrite` is `true`).
**Fix:** fix the cause (re-enable, re-prove, re-enrol) and run the same call again: it skips what is already there.

### `copyCredentials: a passkey was registered to another user of the target instance meanwhile` / `a social account was linked to another user of the target instance meanwhile` — reasons `passkey-held`, `social-link-held`, with `afterWrite` `true` when something stays

**Why:** another user of the target took the credential between the plan and the insert, at any position of the step; the credentials this run already inserted in the step are withdrawn.
**Fix:** run the call again: a passkey held by another user is then skipped and counted in `passkeys.held`; for a link, decide which account is the person.

### A `StoreFailure` with an `AggregateError` as its `cause`

**Why:** a store failed during the write, and the withdrawal of this step's inserts failed too. The original error is what is thrown; the `cause` is an `AggregateError([prior, ...failures])` (`prior` only when the error already had a cause) that lists the failed withdrawals, and may carry store data (a driver message, an id): log it, never show it.
**Fix:** restore the store, then run the call again. A passkey or link left by a failed withdrawal is skipped on the re-run.

---

## User events

### `[JANUS_EVENT_FAILED] Warning: janus: the events listener failed on <type> <event id> for user <user id>: <name>`

A process warning, not a thrown error: the flow that sent the event answered as if nothing happened.

**When:** the function given to `janus({ events })` threw or rejected — a queue that was down, a bug in the listener.
**Why:** the write the event reports has landed. Failing the flow would tell the visitor it did not happen, and their retry would hit `LOGIN_TAKEN`. So the failure is warned about, with the event's type, its id and the user's id, and the failure's name — never its message, which may hold anything.
**Fix:** make the listener only store the event (a queue, an outbox table) and fix whatever refused it. To send the lost event again, rebuild it from the warning — its type, its `id`, the user's id; the warning has no `occurredAt`, so take the user's `updatedAt` (or the warning's own time) as an approximation:

```ts
process.on('warning', (warning) => {
  if ((warning as { code?: string }).code === 'JANUS_EVENT_FAILED') logger.error(warning.message);
});
```

### An event you expected never arrived

**When:** a `user.emailVerified` after a confirm, a `user.deleted` after a delete, a `user.created` from a sign-up.
**Why:** one of these, in order of likelihood:
- the e-mail was already verified: nothing changed, so nothing is sent;
- `delete` deleted nobody — a replay, or an id of another user type;
- a `user.newDeviceSignedIn` for a sign-in given no `device`, from a known
  device, or confirmed without the device given again — see
  [A new device is never reported](#a-new-device-is-never-reported-newdevice-is-always-false);
- the flow was refused, or the store failed during the write itself — the call threw, and nothing was written or sent;
- the process stopped between the write and the listener — events are sent at most once, from memory;
- the listener threw: look for `JANUS_EVENT_FAILED` in the process's warnings.

**Fix:** for the last two, reconcile against the users themselves and treat events as the fast path, not the record: page through `auth.list()` and compare with the receiver's copy — a user it lacks is a missed `user.created`, a user the receiver has that `auth.find` answers `null` for is a missed `user.deleted`, a user whose `emailVerified` differs is a missed `user.emailVerified`, and a user whose `hasSecondFactor` differs is a missed `user.secondFactorEnabled` or `user.secondFactorDisabled`.

A store outage **after** the write does not lose the event. `create` and `signUp` send it before the steps that follow; `delete`, `resetPassword.confirm`, and `signInCode.confirm` and `magicLink.confirm` on an e-mail never verified run theirs — removing the sessions, tokens and tuples; revoking the sessions — in a `try`, and send it from its `finally`, whether they succeeded or not. `signInCode.confirm` and `magicLink.confirm` also revoke the sessions **before** the write: an outage there leaves nothing written and nothing sent, and the next code or link proves the e-mail again.

---

## Permissions

### `PERMISSION_DEPTH` — `can: checking <type>#<permission> crossed more than <n> relations without an answer`

Also `list: listing <type>#<permission> crossed more than <n> relations without an answer`. `PermissionDepthError`, carrying `permission` and `maxDepth`.

**When:** `access.can(...)` or `access.list(...)`.
**Why:** the walk crossed more than `maxDepth` relations (25 by default) and reached no decision. It is not a denial: a check that stopped half-way decided nothing. A cycle in the data — a team member of itself — is cut silently and never causes this.
**Fix:** answer 500 and look at the model or the data: a very deep hierarchy, or a chain of subject sets. If the depth is genuine, raise it:

```ts
const access = permissions({ model, store, maxDepth: 50 });
```

### `permissions: this model was not made by defineModel() — pass what defineModel() answered`

**When:** `permissions({ model, store })`.
**Why:** `model` is the plain configuration object, or a copy of the model (spread, `structuredClone`, JSON round trip).
**Fix:**

```ts
import { defineModel, permissions } from '@softistx/janus/permissions';

const model = defineModel({ subjects: auth.types, types: { ... } });
const access = permissions({ model, store });
```

### `permissions: store.<method> is missing`

Also `permissions: maxDepth must be a positive integer`.

**When:** `permissions({ model, store })`.
**Why:** `store` must be a relation store — `write`, `has`, `findSubjectSets`, `findEntities`, `findObjects`, `deleteEntity` — not the `{ users, sessions, tokens }` given to `janus()`.
**Fix:** `permissions({ model, store: createMemoryRelations() })`, or your adapter's relation store.

### `can: <type>.<relation> reads <field>, which the object does not carry — pass the loaded object, spread`

Also `can: <type>.<relation> reads <field>, which the object holds as something other than a string id`.

**When:** `access.can(subject, permission, object)` on a type with a `fromField` relation.
**Why:** `fromField('doctorId', 'staff')` reads `doctorId` from the object you pass. Missing, it is an error, never a denial. `null` in the field holds nobody.
**Fix:** pass the loaded object, spread:

```ts
await access.can(grace, 'view', { type: 'record', ...record });
```

### `can: <type>.<name> reaches a condition, and no ctx was passed — pass { ctx }`

Also `list: <type>.<name> reaches a condition, and no ctx was passed — pass { ctx }`.

**When:** `can` or `list`, when a rule reached by the check is a `when(...)`.
**Why:** a condition runs on the `ctx` you pass. A missing `ctx` is a caller's bug, not a denial.
**Fix:**

```ts
await access.can(grace, 'edit', { type: 'record', ...record }, { ctx: { onShift: true } });
```

### `list: <type>.<relation> is read from a field, and has no lookup to find the <type>s naming a subject of type '<subject type>' — …`

**When:** `access.list(subject, permission, type)` through a `fromField` relation.
**Why:** `list()` walks backwards from the subject, so it cannot read a field of objects it has not found yet. It asks your `lookup` for the ids of the objects whose field names the subject.
**Fix:**

```ts
doctors: fromField('doctorId', 'staff', { lookup: (staffId) => db.records.idsByDoctor(staffId) }),
```

A `lookup` is your code and is not guarded: if it throws, `list()` rejects with that error. Never answer `[]` for a database that could not answer — that is an outage turned into a denial.

### `list: the lookup of <type>.<relation> must answer an array of ids`

**When:** `access.list(...)`.
**Why:** the `lookup` answered something other than `string[]` — documents, `ObjectId`s, or `undefined`.
**Fix:** `lookup: async (id) => (await findRecords({ doctorId: id })).map((r) => r.id)`.

### `grant: <type>.<relation> is read from <field>; there is nothing to store — change the <type> instead`

Also with `revoke:` and `replace:`.

**When:** `access.grant(...)`, `access.revoke(...)` or `access.replace(...)` on a `fromField` relation.
**Why:** that relation lives in the object's own data, not in a tuple.
**Fix:** update the object — for example set `record.doctorId` — in your own database.

### `grant: <type>.<relation> is not held by <holder>`

Also with `revoke:` and `replace:`.

**When:** `access.grant(object, relation, subject)`, or any subject in the list of `access.replace(object, relation, subjects)`; nothing is written.
**Why:** the model's relation does not admit that kind of subject: `members: ['staff']` refuses a `patient`, and refuses the subject set `team#members` unless it is listed.
**Fix:** grant a subject the relation admits, or add the holder to the model: `members: ['staff', 'team#members']`.
With `revoke:` on a tuple stored before the model stopped admitting it, the tuple already grants nothing; remove it through the store: `relations.write({ remove: [tuple] })`.

### `replace: the subjects must be an array`

**When:** `access.replace(object, relation, subject)` with one subject instead of a list.
**Why:** `replace` makes the list the only holders of the relation, so it takes the whole list.
**Fix:** wrap the subject, `access.replace(team, 'members', [ada])`; `[]` empties the relation. See [`replace`](guide/permissions.md#replace).

### Two `replace` calls at once leave the union of their adds

**When:** two `replace` calls on the same object and relation run concurrently.
**Why:** each reads the holders, then writes its own difference; they are not serialised, so both lists' additions can remain.
**Fix:** serialise them yourself (a lock or a queue) when one list must win. See [`replace`](guide/permissions.md#replace).

### `replace` leaves extra holders on a capped relation store

**When:** you wrote a `RelationStore` adapter, and `access.replace(object, relation, subjects)` leaves holders you meant to remove, silently.
**Why:** `replace` reads every holder of the relation through `findEntities` and `findSubjectSets` and removes those the list does not name. An adapter that caps either answer (a `LIMIT`, a first page) hides the rest from it, so they are never removed.
**Fix:** answer every holder from both methods, unpaged, and never cap. The relation-store conformance suite is the place to check an adapter.

### `holders` answers a short or empty page that has a `nextCursor`

**When:** `access.holders(object, relation, { matches })` or `{ matchesMany }` answers fewer than `first` holders, even none, and `nextCursor` is not `null`.
**Why:** a call looks at most `scanLimit` holders (500 by default) so a filter that keeps few of them has a bounded cost. When the limit is spent it answers what it kept so far and the cursor to resume from. Only a `null` `nextCursor` ends the list.
**Fix:** follow `nextCursor` until it is `null`. Read the page's users in one query with `matchesMany`, and raise `scanLimit` (or pass `Infinity`) only when a long call is acceptable. `holders: matches and matchesMany are exclusive` means both were passed: keep one.

### Other `can:`, `list:`, `grant:`, `revoke:` and `replace:` messages

Each is a `TypeError` naming the call. TypeScript refuses most of them on the argument first.

| Message | Fix |
| --- | --- |
| `can: "<name>" is not a relation or a permission of <type>` | Ask a name the type declares. |
| `<call>: "<type>" is not an object type of the model` | Use a type declared under `types`. Also for a subject set — `setOf` included — whose type is neither a user type nor an object type. |
| `<call>: the object must be { type, id, …its fields }` | `{ type: 'record', ...record }`. |
| `<call>: the subject must be a user, or { type, id }` | Pass the user from `janus()`, or `{ type, id }`. `null` is anonymous and answers `false`. |
| `<call>: the object id must be a non-empty string without @, # or parentheses` | Also for `the subject id`. Those characters belong to the tuple notation. |
| `grant: the object id holds a NUL character or a lone surrogate, which no store can keep` | Also with `revoke:` and `replace:`, and for `the subject id`. PostgreSQL refuses `\u0000` and half a surrogate pair, so janus refuses them on every adapter: clean the id where it was read. `can()` answers `false` and `list()` an empty page for such an id instead — no tuple can name it. |
| `<call>: "<relation>" is not a relation of <type>, so <type>#<relation> is no subject set` | A subject set names a relation of its type: `{ type: 'team', id, relation: 'members' }`. |
| `<call>: <type> is a user type the model does not declare as an object type, so <type>#<relation> is no subject set` | `setOf(user, relation)` names a relation on that user: declare the user type under `types` too, with that relation — see [permissions on a user](guide/permissions.md#permissions-on-a-user). The compiler refuses it first. |
| `grant: "<relation>" is not a relation of <type>` | Grant a relation, never a permission. Also with `revoke:` and `replace:` — `replace: "<relation>" is not a relation of <type>`, even for an empty list. |
| `list: the type must be an object type of the model` | The third argument is a type name: `'record'`. |
| `holders: scanLimit must be a positive integer, or Infinity` | Also `holders: matchesMany must answer one boolean per holder, in order` — answer an array as long as the batch — and `holders: matches and matchesMany are exclusive, pass one`, and `holders: matchesMany must be a function, or absent`. |
| `list: after must be the nextCursor of a page, or null` | Pass `nextCursor` back as it came. |

### `defineModel: …`

`defineModel` refuses with a `TypeError` what only running it can see. The
most common:

| Message | Fix |
| --- | --- |
| `defineModel: types.<type>.relations is now related: rename the key` | The key before 0.2. Rename it, nothing else: `related: { members: ['staff'] }`. The compiler refuses it first: `team.relations is now related: rename the key`. |
| `defineModel: types.<type>.permissions is now permits: rename the key` | The same for the permissions: `permits: { view: ['members'] }`. The compiler refuses it first: `team.permissions is now permits: rename the key`. |
| `defineModel: types.<type>.<key> is not a key of an object type: related or permits` | An object type has two keys, `related` and `permits` — `permit:`, singular, is a typo. |
| `defineModel: subjects must be an array of subject type names — auth.types from janus(), or your own` | `defineModel({ subjects: auth.types, types })` with `janus()`, or your own names alone: `subjects: ['user']`. |
| `defineModel: types declares no object type` | Declare at least one type under `types`. |
| `defineModel: types.<type> must be an object` | Also `types.<type>.related must be an object` and `types.<type>.permits must be an object`: each is keyed by name — `related: { members: ['staff'] }`. |
| `defineModel: the object type "<name>" must be a camelCase name — letters and digits, starting with a lowercase letter` | Also `types.<type>.related: "<name>" must be a camelCase name — …` for a relation, and `types.<type>.permits: …` for a permission. |
| `defineModel: types.<type>: "<name>" names a relation and a permission; rename one` | One name, one meaning. |
| `defineModel: types.<type>.related.<relation> must be a non-empty array of subject types, or fromField()` | `members: ['staff']`, or `doctors: fromField('doctorId', 'staff')`. |
| `defineModel: types.<type>.related.<relation>: "<holder>" is not a subject type` | Also `"<holder>" is not a subject set — it must name an object type and one of its relations`: `'team#members'`, a declared type and one of its relations. |
| `defineModel: types.<type>.permits.<permission> must be a non-empty array of rules` | `view: ['members']`. |
| `defineModel: pass { subjects, types }` | From JavaScript: `defineModel` was given something other than an object. |
| `defineModel: the subject type "<name>" must be a camelCase name` | A user type from `janus()` is always one; check a list of your own. |
| `defineModel: types.<type>.related.<relation>: fromField names "<name>", which is not a subject type` | `fromField('doctorId', 'staff')`: the second argument is a user type or an object type of the model. |
| `defineModel: types.<type>.related.<relation>: fromField must name a top-level field` | `fromField('doctorId', …)`, never `'doctor.id'`: the field is read from the object passed to `can()`. |
| `defineModel: types.<type>.related.<relation>: fromField's lookup must be a function` | `{ lookup: (staffId) => db.records.idsByDoctor(staffId) }`. |
| `defineModel: types.<type>.related.<relation>: a holder must be a string` | `members: ['staff', 'team#members']`. |
| `defineModel: types.<type>.permits.<permission>[<i>]: a rule is a name, an arrow, or when()` | `view: ['doctors', 'teams->view', when('doctors', test)]`. |
| `defineModel: types.<type>.permits.<permission>[<i>]: when() takes a function as its test` | `when('doctors', (ctx: { onShift: boolean }) => ctx.onShift)`. |
| `defineModel: types.<type>.permits.<permission>[<i>]: "<rule>" is not a relation or a permission of <type>` | Name a relation or a permission the type declares — `'members'`, `'manage'`. |
| `defineModel: types.<type>.permits: <a> → <b> → <a> is a loop no relation ends` | A permission must cross a relation before it reaches itself again. |
| `defineModel: … "<rule>" goes through "<relation>", which is not a relation of <type>` | An arrow starts from a relation of the same type: `'teams->view'` needs `teams` under `related`. |
| `defineModel: … "<rule>" goes through "<relation>", which can hold a subject set; an arrow follows object types only` — also `which can hold a <user type>` | An arrow's relation must hold object types: `teams: ['team']`. A user has no permissions to follow. The compiler refuses it first. |
| `defineModel: … "<rule>" names "<target>", which <type> does not declare` | Arrow to a relation or permission of the target type. |
| `defineModel: … reads <type>.<field>, and a subject set reaches <type>s nobody passed to can() — store that relation instead of reading it` | Only the object passed to `can()` carries data: a `fromField` there cannot be reached through a subject set or an arrow. Store it as a tuple. |
| `defineModel: types.<type>.permits.<permission>: "<relation>-><target>" reaches <type>.<target>, which reads <type>.<field>, and only the object passed to can() carries its data — store that relation instead of reading it` | The same through an arrow: `'teams->leads'` where the team's `leads` is a `fromField`. Store it as a tuple. |

---

## Subjects

### `parseTuple: "<text>" is not a relation tuple; expected type:id#relation@subject`

Also `parseSubject: "<text>" is not a subject; expected type:id, or type:id#relation for a subject set`.

**When:** `parseTuple(...)` or `parseSubject(...)`, a `TypeError`.
**Why:** subjects are typed. `team:t1#members@grace` — Keto's untyped subject — is refused. No part may hold `@`, `#` or a parenthesis, and a type may not hold `:`.
**Fix:**

```ts
import { parseTuple } from '@softistx/janus';

parseTuple('record:r1#teams@team:t1');
parseTuple('team:t1#members@team:t2#members');
```

### `setOf: pass a user or { type, id }, then a relation`

Also `setOf: the relation must be a non-empty string`.

**When:** `setOf(...)`, a `TypeError`.
**Why:** a set is everyone holding one relation on one user or object: it needs both.
**Fix:**

```ts
import { setOf } from '@softistx/janus';

setOf(bob, 'managers');                          // a user from janus()
setOf({ type: 'team', id: 't1' }, 'members');    // an object
```

---

## Conformance (adapter authors)

### `describeJanusStores: no test runner on globalThis — pass runner: { describe, it } (under bun test: import them from 'bun:test')`

The same for `describeRelationStores`.

**When:** loading the spec file.
**Why:** `bun test` gives a file `describe` and `it` as bare identifiers, not as properties of `globalThis`. jest, and vitest with `globals: true`, are found without it.
**Fix:**

```ts
import { describe, it } from 'bun:test';
import { describeJanusStores } from '@softistx/janus/conformance';

describeJanusStores({ name: 'my adapter', runner: { describe, it }, harness });
```

### `[JANUS_TOKEN_STORE_IGNORES_USER_ID] Warning: tokens.consumeToken answered a token of another user although a userId was given: the store ignores its fourth argument. The call was refused, but the token was spent. Put userId in the consumeToken condition and run describeJanusStores (tokens.consumeBound).`

A process warning, once per store, and `TOKEN_UNKNOWN` for the call.

**When:** `verifyEmail.confirm(token, { user })` or `changeEmail.confirm(token, { user })` on a custom `TokenStore` written before `consumeToken` took `userId`.
**Why:** the store ignores the fourth argument, so it spent and answered another user's token. The core refuses that answer, but the token is already spent and its owner's link is lost.
**Fix:** put `userId` in the `consumeToken` condition, beside the hash and the kind, in the same conditional write (never a read followed by a write), and answer `null` when it does not match.

```ts
// MongoDB: one findOneAndUpdate
{ _id: tokenHash, kind, ...(userId === undefined ? {} : { userId }) }
```

### `tokens.consumeBound` fails — `consumeToken bound to another user`, `consumeToken bound to an empty id` or `consumeToken bound to the token's own user`

**When:** running `describeJanusStores` on a custom store.
**Why:** `consumeBound` binds the spend three times. Another user's id must answer `null` (first message). An empty id `''` must answer `null` too, not mean "any user" (second). Then the token's own user must still find it unspent (third: the earlier calls spent it).
**Fix:** as above. Compare `userId` whenever it is not `undefined`, `''` included, in the write itself.

### `JANUS_CONFORMANCE_SKIPPED` — `faults not provided: the outage invariant is not proven for this adapter`

A process warning, and the outage cases reported as skipped.

**When:** running the suite with a harness that opens stores without `faults`.
**Why:** the outage cases need a way to make the database fail. Their absence is reported, never passed over.
**Fix:** return `faults` from `open()`, failing **only the method named**, the way the database really fails — for MongoDB, the `failCommand` failpoint. A wrapper that throws in front of the adapter proves the wrapper, not the adapter.

### `the error is named <Class> but is not @softistx/janus's <Class>: two copies of @softistx/janus are installed. The adapter must list it as a peer dependency, never a dependency`

**When:** a conformance case that checks the class of an error — the outage, conflict and not-found cases.
**Why:** the adapter imports its own copy of `@softistx/janus`, so its `StoreFailure`, `StoreConflict` or `NotFoundError` is not the core's, and `instanceof` fails.
**Fix:** move `@softistx/janus` to `peerDependencies` (and `devDependencies` for the tests), then reinstall.

### `expected <Class>, got <value>`

The case's own sentence first — `users.findUser under an outage`, `insertUser should refuse a taken login with StoreConflict`.

**When:** a conformance case that checks the class of an error, and the adapter threw — or answered — something else.
**Why:** the port names the class: an outage is `StoreFailure`, a taken login `StoreConflict`, an update of an unknown id `NotFoundError`. A driver's own error, or an answer where a rejection was due, fails the case.
**Fix:** wrap the driver's failure in the core's class, with the driver's error as `cause`:

```ts
try {
	return await collection.findOne({ _id: id });
} catch (cause) {
	throw new StoreFailure('users.findUser: the store could not answer', {
		slot: 'users',
		operation: 'findUser',
		cause,
	});
}
```

### `expected null, got undefined — an absence is null; undefined is a store that forgot to answer`

**When:** a conformance case on a `find*` method.
**Why:** the adapter answers `undefined` for "not found". Many drivers do; the port does not.
**Fix:** `return document ?? null;`.

### `findUser should answer recoveryCodes [] as [] — never null, never undefined`

Also `updateUser naming secondFactor should replace the second factor whole, its recovery codes in the order written`, followed by `at .recoveryCodes: expected [...], got undefined`.

**When:** the case `users.secondFactorSlot`, on an adapter written before `@softistx/janus` 0.10.
**Why:** `SecondFactorRecord` holds `recoveryCodes`, the keyed hashes of the user's recovery codes. An adapter that maps the factor field by field drops them, and one that stores "no codes" as a missing value answers `undefined` or `null` — a user who lost their phone could then never sign in with a code.
**Fix:** store the array as it is, in order, and read a missing value as `[]`:

```ts
secondFactor:
	document.secondFactor === null
		? null
		: {
				method: document.secondFactor.method,
				secret: document.secondFactor.secret,
				confirmedAt: document.secondFactor.confirmedAt,
				lastStep: document.secondFactor.lastStep,
				recoveryCodes: [...(document.secondFactor.recoveryCodes ?? [])],
			},
```

### `reauthenticateSession racing revokeSession: the session should stay revoked — one conditional write, never a read then a write`

Also `reauthenticateSession on a revoked session — a confirmation racing a revocation must never bring it back`, followed by `expected null, got {…}`.

**When:** the cases `sessions.reauthenticateRace` and `sessions.reauthenticate`, on an adapter written before `@softistx/janus` 0.12, or one that implemented `reauthenticateSession` as a read followed by a write.
**Why:** a step-up moves `authenticatedAt` with `reauthenticateSession`. An adapter that reads the session, then writes it back whole, writes `revokedAt: null` over a revocation that landed between the two: a signed-out session stands again.
**Fix:** one conditional write, whose condition holds `revokedAt` null — the one `extendSession` already has:

```ts
// MongoDB
const written = await sessions.findOneAndUpdate(
	{ _id: id, revokedAt: null },
	{ $set: { authenticatedAt: at } },
	{ returnDocument: 'after' },
);
return written === null ? null : toSession(written);
```

In SQL, `update … set authenticated_at = $2 where id = $1 and revoked_at is null returning *`; in Redis, a Lua script that checks `revokedAt == ''` before its `HSET`. See [`SessionStore.reauthenticateSession`](guide/adapters.md#sessionstorereauthenticatesession).

### `concurrent reauthenticateSession calls: the highest authenticatedAt should win — one atomic merge, never a read then a write`

Also `reauthenticateSession with an older stamp should keep the later authenticatedAt …` and `concurrent reauthenticateSession calls: every amr value should be kept — one atomic merge, never a read then a write`.

**When:** the case `sessions.reauthenticateMerge`, on an adapter written before the merge semantics (`@softistx/janus` 0.94), whose `reauthenticateSession` writes `at` and `amr` as given.
**Why:** a step-up confirmation and a `sessions.reauthenticate` can land on one session at the same time. A store that overwrites lets the writer that holds a stale read lower `authenticatedAt` or drop an `amr` method the other proved. It never grants more, but the person has to prove themselves again.
**Fix:** merge inside the write — the later stamp, the union of the methods:

```ts
// MongoDB
const written = await sessions.findOneAndUpdate(
	{ _id: id, revokedAt: null },
	{
		$max: { authenticatedAt: at },
		...(amr === undefined ? {} : { $addToSet: { amr: { $each: [...amr] } } }),
	},
	{ returnDocument: 'after' },
);
```

In SQL, `set authenticated_at = greatest(authenticated_at, $2)` and an `amr` that appends the methods it lacks; in Redis, the Lua script compares the stamp and appends the missing methods before its `HSET`. See [`SessionStore.reauthenticateSession`](guide/adapters.md#sessionstorereauthenticatesession).

### `tokens.insertToken: the store could not answer`, in `tokens.everyKind`

**When:** the case `tokens.everyKind`, on an adapter whose database lists the token kinds — a `CHECK`, a validator's enum.
**Why:** the list does not hold `stepUp`, which came in `@softistx/janus` 0.12, `magicLink`, which came in 0.15, `changeEmail`, which came in 0.23, `socialFlow`, or `passkeyRegistration` (passkeys), so the database refuses the insert, and the adapter reports it as the outage it cannot tell apart.
**Fix:** add the missing kind to the list, and ship the migration or the validator with it: `'verifyEmail', 'resetPassword', 'secondFactor', 'signInCode', 'magicLink', 'stepUp', 'changeEmail', 'socialFlow', 'passkeyRegistration'`.

### `consumeToken for a signInCode token redeemed as magicLink`, in `tokens.magicLinkKind`

Also `countAttempt for a magicLink token counted as signInCode`, `spendUserTokens of magicLink: the link only`, and `spendUserTokens of magicLink should not touch a sign-in code, nor anything else have counted it`.

**When:** the case `tokens.magicLinkKind`, on an adapter that matches a token by its hash alone, or spends a user's tokens of every kind at once.
**Why:** a sign-in code's challenge is handed to whoever asked for the code. Redeemed as a link, it would sign them in with no code at all — the kind is what keeps the two apart, so every token method must match it.
**Fix:** put `kind` in the condition of `consumeToken`, `countAttempt` and `spendUserTokens`, beside the hash or the user:

```ts
// MongoDB: consumeToken — the hash and the kind, never the hash alone
await tokens.findOneAndUpdate(
	{ _id: tokenHash, kind },
	[{ $set: { spentAt: { $ifNull: ['$spentAt', at] } } }],
	{ returnDocument: 'before' },
);
```

In SQL, `… where token_hash = $1 and kind = $2`; `spendUserTokens` holds `user_id = $1 and kind = $2`. See [`TokenStore`](guide/adapters.md#sessionstore-and-tokenstore).

### `consumeToken for a verifyEmail token redeemed as changeEmail`, in `tokens.changeEmailKind`

Also `consumeToken for a changeEmail token redeemed as verifyEmail`, `countAttempt for a changeEmail token counted as verifyEmail`, `spendUserTokens of changeEmail: the change only`, and `spendUserTokens of changeEmail should not touch a verification, nor anything else have counted it`.

**When:** the case `tokens.changeEmailKind`, on an adapter that matches a token by its hash alone, or spends a user's tokens of every kind at once. The case stores a `changeEmail` and a `verifyEmail` token for one user and one address.
**Why:** a verification link proves the address its user already holds; an e-mail change moves the user to the address its token names. Redeemed as one another, a link would verify an address it should have changed, or change one it should only have verified — the kind is what keeps the two apart, so every token method must match it.
**Fix:** put `kind` in the condition of `consumeToken`, `countAttempt` and `spendUserTokens`, exactly as for `tokens.magicLinkKind` above. If the case instead fails with `expected …, got …` on the record, the adapter dropped `address` or `codeHash`: a `changeEmail` token keeps the new address in the first and the address it replaces, keyed, in the second.
