import { describe, expect, test } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
	TokenError,
	type UserEvent,
} from '@softistx/janus';
import { ORIGIN, RP_ID, softwareAuthenticator } from '../test/authenticator';
import { totpCode } from '../test/totp';
import { simpleWebAuthnVerifier } from './verifier';

/**
 * The core against the real verifier: `janus()`'s base64url secret and HMAC
 * challenge go through `fromBase64Url`, `generate*Options`, the authenticator's
 * clientData and back into `expectedChallenge`. Nothing here is faked.
 */

type Person = { readonly email: string; readonly name: string };

/** A Standard Schema by hand: this package carries no validation library. */
const user = {
	'~standard': {
		version: 1 as const,
		vendor: 'spec',
		validate: (value: unknown) => ({ value: value as Person }),
		types: undefined as unknown as { input: Person; output: Person },
	},
};
const credentials = { email: 'ada@example.test', password: 'correct horse' };
const bearer = (token: string) =>
	new Headers({ authorization: `Bearer ${token}` });

function instance() {
	const clock = fixedClock(Date.UTC(2026, 8, 26));
	const events: UserEvent[] = [];
	const auth = janus({
		user,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
		passkeys: {
			rpId: RP_ID,
			rpName: 'Clinic',
			origins: [ORIGIN],
			verifier: simpleWebAuthnVerifier(),
		},
		events: (event) => {
			events.push(event);
		},
	});
	return { auth, clock, events };
}

/** Ada signed up, her TOTP active, and one passkey registered through the real attestation. */
async function registered() {
	const context = instance();
	const { auth, clock } = context;
	await auth.signUp({ name: 'Ada', ...credentials });
	const first = await auth.signIn(credentials);
	if (first.status === 'secondFactor') throw new Error('no TOTP yet');
	const { secret } = await auth.secondFactor.enroll(first.user);
	await auth.secondFactor.activate(first.user, totpCode(secret, clock.now()));
	const current = await auth.authenticate(bearer(first.token));
	if (current === null) throw new Error('expected a session');

	const authenticator = await softwareAuthenticator();
	const options = await auth.passkeys.registrationOptions(first.user);
	const response = await authenticator.register({
		challenge: options.challenge,
	});
	await auth.passkeys.register(current, {
		challenge: options.challenge,
		response,
		name: 'Laptop',
	});
	return { ...context, authenticator, user: first.user };
}

async function secondFactorChallenge(
	auth: ReturnType<typeof instance>['auth'],
) {
	const result = await auth.signIn(credentials);
	if (result.status !== 'secondFactor') throw new Error('expected a challenge');
	return result;
}

const challengeOf = (options: Readonly<Record<string, unknown>> | undefined) =>
	String(options?.['challenge']);

describe('janus() over the real passkey verifier', () => {
	test('a registered passkey answers the sign-in challenge and opens a session', async () => {
		const { auth, authenticator } = await registered();
		const issued = await secondFactorChallenge(auth);
		expect(issued.methods).toEqual(['totp', 'passkey']);
		expect(issued.passkeyOptions).toBeDefined();

		const signed = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			await authenticator.assert({
				challenge: challengeOf(issued.passkeyOptions),
				counter: 1,
			}),
		);
		expect(await auth.authenticate(bearer(signed.token))).not.toBeNull();
	});

	test('the same registered passkey signs a step-up', async () => {
		const { auth, clock, authenticator, user: ada } = await registered();
		const issued = await secondFactorChallenge(auth);
		const signed = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			await authenticator.assert({
				challenge: challengeOf(issued.passkeyOptions),
				counter: 1,
			}),
		);
		clock.advance(30_000);

		const step = await auth.stepUp.request(ada, { via: 'passkey' });
		const session = await auth.stepUp.confirmPasskey(
			bearer(signed.token),
			step.challenge,
			await authenticator.assert({
				challenge: challengeOf(step.options),
				counter: 2,
			}),
		);
		expect(session.id).toBe(signed.session.id);
	});

	test('a signature with a counter that went back emits user.passkeyCloneSuspected', async () => {
		const { auth, events, authenticator } = await registered();
		const first = await secondFactorChallenge(auth);
		await auth.secondFactor.confirmPasskey(
			first.challenge,
			await authenticator.assert({
				challenge: challengeOf(first.passkeyOptions),
				counter: 5,
			}),
		);

		const again = await secondFactorChallenge(auth);
		const refusal = await auth.secondFactor
			.confirmPasskey(
				again.challenge,
				await authenticator.assert({
					challenge: challengeOf(again.passkeyOptions),
					counter: 3,
				}),
			)
			.catch((error: unknown) => error);
		// The core answers a refused assertion with CODE_INVALID; the event below tells
		// a counter regression from a failed signature or challenge.
		expect(refusal).toBeInstanceOf(TokenError);
		expect((refusal as TokenError).code).toBe('CODE_INVALID');
		const suspected = events.filter(
			(event) => event.type === 'user.passkeyCloneSuspected',
		);
		expect(suspected).toHaveLength(1);
		expect(suspected[0]?.passkey?.credentialId).toBe(
			authenticator.credentialId,
		);
	});
});
