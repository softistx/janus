---
"@softistx/janus": minor
"@softistx/janus-mongo": minor
"@softistx/janus-drizzle": minor
"@softistx/janus-graphql": minor
"@softistx/janus-mail": minor
---

An invitation can be issued by the system, with no inviter. `invitations.issue({ …, invitedBy: null })` stores and answers `invitedBy: null` (a first administrator created from a script has no user to be the inviter); `invitedBy` stays required, so leaving it out is still a type error and `INVITATION_INVALID` (`field: 'invitedBy'`), never a silent system issue. `Invitation.invitedBy`, `InvitationRecord.invitedBy` and the `invitedBy` of the invitation events are now `Id | null`: **code that reads them must handle `null`**, and **a custom `InvitationStore` must store and return `null`** (the conformance case `invitations.insert.system` checks it). `@softistx/janus-mongo` accepts `null` in its collection schema: **run `syncMongoInvitations` (or `syncAll`) before deploying**, or an insert with `invitedBy: null` fails the stored validator. `@softistx/janus-drizzle` drops `NOT NULL` from `invitations.invited_by`: **a migration is needed if you use invitations** (`ALTER TABLE "invitations" ALTER COLUMN "invited_by" DROP NOT NULL`, see the migrations guide, "To 0.19"). `@softistx/janus-graphql` makes `JanusInvitation.invitedBy` nullable (`ID`, was `ID!`); the `issueInvitation` mutation still records the signed-in user. `@softistx/janus-mail`: `mail.invitation(to, { inviter?, … })` takes no `inviter` for such an invitation, and the e-mail names no one: « Vous êtes invité à rejoindre {organization} » / "You are invited to join {organization}", in the subject, the HTML and the text; templates of your own are given `inviter` only when there is one. Fixes #563.
