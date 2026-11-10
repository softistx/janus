import type { CredentialCode } from './codes.credentials';
import type { KeyAndInvitationCode } from './codes.invitations';
import type { OneTimeCode } from './codes.one-time';
import type { RecordCode } from './codes.records';
import type { SocialAndPasskeyCode } from './codes.social';

/**
 * What this package refuses, as a string a caller can switch on.
 *
 * Every code is a **refusal at call time, on a value that could have come from
 * a request** — which is the rule that decides whether something belongs here
 * or stays a bare `TypeError`. A refusal that can only come from how the
 * application was wired (`janus()` with no schema, a lifespan that is
 * not a duration, a store missing a method) throws a plain `TypeError`
 * instead: no request handler should ever answer one, so no handler needs to
 * tell it apart from the others.
 *
 * The codes are `SCREAMING_SNAKE`, and that is not an exception to this
 * repository's camelCase rule — they are data values, not API identifiers, the
 * same shape `code` has in `@softistx/mongo` and `@softistx/redis`. Every *key* in
 * this package is camelCase.
 */
export type JanusErrorCode =
	| RecordCode
	| CredentialCode
	| OneTimeCode
	| KeyAndInvitationCode
	| SocialAndPasskeyCode;
