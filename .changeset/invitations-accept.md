---
'@softistx/janus': minor
'@softistx/janus-telemetry': patch
---

`auth.invitations.accept({ code, password?, device? })` accepts an invitation for the person who followed its link. It claims the invitation first, under its version, so of two concurrent accepts exactly one wins and the other is `INVITATION_INVALID`; then, by who holds the address: nobody, and the user `invitations.create` describes is created with their e-mail proved and `password` set; a user whose e-mail was never proved, and `verifyEmail.proveFirst` runs (their password and second factor are dropped, every session revoked) before `password` is set; a user whose e-mail is proved and who has a password, and they are left as they are, the password ignored, with nobody signed in (`status: 'signIn'`: send them to the sign-in page); a user whose e-mail is proved and who has no password (what a failed `setPassword` leaves), and the `password` given is set and they are signed in, so a retry can finish the first try. It then calls `onAccepted` and signs a new or newly proved user in as `signInProven` does: `signedIn` with the session token, or `secondFactor`. If anything fails before `onAccepted` returns, the claim is released and the invitation can be accepted again; a release that fails too is a `JANUS_INVITATION_RELEASE_FAILED` warning and the first error is the one thrown. A deactivated user, and a version that moves while the acceptor is recorded, are `INVITATION_INVALID` like any code that cannot be accepted, not `USER_INACTIVE` or `VERSION_CONFLICT`. `AcceptedInvitation` is the answer, and `invitation.accepted` joins the invitation events (never carrying the address or the code).

New refusal `PASSWORD_REQUIRED` (400), with `PasswordRequiredError`: a password is needed (a new user, or an e-mail never proved) and none was given, with nothing written; an exhaustive switch over `JanusErrorCode` must handle it. `InvitationEventType` gains `'invitation.accepted'`, which an exhaustive switch must handle too.

`janus({ invitations })` now refuses, at wiring and in the types, a user type that cannot accept one: it must sign in with a password whose login is its e-mail, `invitations.type` is required with several user types, and a `type` that is none of them is a compile error.

`@softistx/janus-telemetry` classifies `PASSWORD_REQUIRED` as a refusal.
