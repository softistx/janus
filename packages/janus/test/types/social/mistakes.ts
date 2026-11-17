/**
 * Social sign-in: a provider that is not configured, a type that has no
 * social, a social block on a type with no e-mail, a `signUp` that answers
 * the wrong fields or sits on a type signing in by username, a link given a
 * bare user, and a result switch missing a status. Cases S1 to S15.
 */

import { z } from 'zod';
import {
	type Authenticated,
	janus,
	type SocialCompleted,
} from '../../../src/index';
import { clinic, idp, one, plain, request, store } from './fixtures';

async function socialMistakes() {
	// ── S1. A misspelled provider ─────────────────────────────────────────
	// @ts-expect-error 'goggle' is not 'google' | 'github'
	void one.social.start({ provider: 'goggle' });

	// ── S2. A type that has no social ─────────────────────────────────────
	// @ts-expect-error 'staff' configures no social
	void clinic.social.start({ type: 'staff', provider: 'google' });

	// ── S3. Several social types, no type named ───────────────────────────
	// @ts-expect-error `type` is required: patient and guest both have social
	void clinic.social.start({ provider: 'google' });

	// ── S4. Social on an instance without any ─────────────────────────────
	// @ts-expect-error no type configures social, no `auth.social`
	void plain.social;

	// ── S5. A provider unlinked that is not configured ────────────────────
	// @ts-expect-error 'facebook' is not a provider of this instance
	void one.social.unlink('u', { provider: 'facebook', accountId: 'a' });

	// ── S6. A link given a bare user reference ────────────────────────────
	// @ts-expect-error freshness is the session's: `link` takes the Authenticated
	void one.social.link('user-id', { provider: 'google' });

	// ── S7. Social on a type with no e-mail ───────────────────────────────
	void janus({
		users: {
			staff: {
				schema: z.object({ username: z.string() }),
				// @ts-expect-error the schema has no e-mail: social needs one
				social: { providers: { google: idp } },
			},
		},
		store,
	});

	// ── S8. A signUp that answers fields the schema does not read ─────────
	void janus({
		user: z.object({ email: z.email(), name: z.string() }),
		store,
		social: {
			providers: { google: idp },
			// @ts-expect-error `name` is required and missing
			signUp: (profile) => ({ email: profile.email ?? '' }),
		},
	});

	// ── S9. A signUp on a type that signs in by username ──────────────────
	void janus({
		user: z.object({ email: z.email(), username: z.string() }),
		password: { login: 'username' },
		store,
		hasher: undefined as never,
		social: {
			providers: { google: idp },
			// @ts-expect-error the login is `username`, not the e-mail
			signUp: (profile) => ({ email: profile.email ?? '', username: 'x' }),
		},
	});

	// ── S10. A result switch that forgets a status ────────────────────────
	const result = await one.social.complete({
		callback: new URLSearchParams(),
		flow: 'f',
	});
	// @ts-expect-error 'linked' is not handled, so the result may be a SocialLinked
	const signedIn: { token: string } = result;
	void signedIn;

	// ── S11. A purpose that is neither a sign-in nor a link ───────────────
	await one.social.complete({
		callback: new URLSearchParams(),
		flow: 'f',
		// @ts-expect-error `purpose` is 'signIn' or 'link'
		purpose: 'both',
	});
	// ── S12. An acrValues that is a string, not a list ────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error `acrValues` is an array of strings
		stepUp: { acrValues: 'mfa' },
	});

	// ── S13. A maxAge that is not a number of seconds ─────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error `maxAge` is seconds, a number
		stepUp: { maxAge: '5m' },
	});

	// ── S14. A step-up that asks for nothing ──────────────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error give acrValues, maxAge or both
		stepUp: {},
	});

	// ── S15. A step-up key that is neither ────────────────────────────────
	void one.social.start({
		provider: 'google',
		// @ts-expect-error only `acrValues` and `maxAge`
		stepUp: { maxAge: 60, prompt: 'login' },
	});
	void request;
}

/** A hand-built result is typed by its status. */
declare const completed: SocialCompleted<{ readonly id: string }>;
// @ts-expect-error `linked` has no session token
void (completed.status === 'linked' && completed.token);
declare const current: Authenticated<{ readonly id: string }>;
void current;

export { socialMistakes };
