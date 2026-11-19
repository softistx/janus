import { describe, expect, test } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
	TokenError,
	type UserEvent,
} from '@softistx/janus';
import { totpCode } from '../test/totp';
import { ORIGIN, RP_ID, softwareAuthenticator } from './testing';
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

const RELATED = 'https://shop.customer.test';

function instance(relatedOrigins?: readonly string[]) {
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
			...(relatedOrigins === undefined ? {} : { relatedOrigins }),
			verifier: simpleWebAuthnVerifier(),
		},
		events: (event) => {
			events.push(event);
		},
	});
	return { auth, clock, events };
}

/** Ada signed up, her TOTP active, and one passkey registered through the real attestation. */
async function registered(relatedOrigins?: readonly string[]) {
	const context = instance(relatedOrigins);
	const { auth, clock } = context;
	await auth.signUp({ name: 'Ada', ...credentials });
	const first = await auth.signIn(credentials);
	if (first.status === 'secondFactor') throw new Error('no TOTP yet');
	// A second factor needs a proved e-mail.
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send(first.user)).token,
	);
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

	test('a related origin on another host signs in, and an unlisted one is refused', async () => {
		const { auth, authenticator } = await registered([RELATED]);
		const from = async (origin: string) => {
			const issued = await secondFactorChallenge(auth);
			return auth.secondFactor
				.confirmPasskey(
					issued.challenge,
					await authenticator.assert({
						challenge: challengeOf(issued.passkeyOptions),
						counter: 1,
						origin,
					}),
				)
				.catch((error: unknown) => error);
		};
		expect(await from('https://other.customer.test')).toBeInstanceOf(
			TokenError,
		);
		const signed = await from(RELATED);
		expect(signed).not.toBeInstanceOf(Error);
		expect(
			await auth.authenticate(bearer((signed as { token: string }).token)),
		).not.toBeNull();
	});

	test('a related origin is refused when none is declared', async () => {
		const { auth, authenticator } = await registered();
		const issued = await secondFactorChallenge(auth);
		const refusal = await auth.secondFactor
			.confirmPasskey(
				issued.challenge,
				await authenticator.assert({
					challenge: challengeOf(issued.passkeyOptions),
					counter: 1,
					origin: RELATED,
				}),
			)
			.catch((error: unknown) => error);
		expect(refusal).toBeInstanceOf(TokenError);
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

/** The same instance with passkeys as a first factor, and Ada with no TOTP. */
function firstFactorInstance() {
	const clock = fixedClock(Date.UTC(2026, 8, 26));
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
			firstFactor: true,
		},
	});
	return { auth, clock };
}

async function registeredWithoutTotp() {
	const context = firstFactorInstance();
	const { auth } = context;
	const created = await auth.signUp({ name: 'Ada', ...credentials });
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send(created.user)).token,
	);
	const first = await auth.signIn(credentials);
	if (first.status !== 'signedIn') throw new Error('expected a session');
	const current = await auth.authenticate(bearer(first.token));
	if (current === null) throw new Error('expected a session');
	const authenticator = await softwareAuthenticator();
	const options = await auth.passkeys.registrationOptions(first.user);
	await auth.passkeys.register(current, {
		challenge: options.challenge,
		response: await authenticator.register({ challenge: options.challenge }),
		name: 'Laptop',
	});
	const handle = Buffer.from(first.user.id).toString('base64url');
	return { ...context, authenticator, user: first.user, options, handle };
}

describe('janus() over the real passkey verifier: a passkey as a first factor', () => {
	test('asks for a discoverable credential and a verified user at registration', async () => {
		const { options } = await registeredWithoutTotp();
		expect(options.options).toMatchObject({
			authenticatorSelection: {
				residentKey: 'required',
				userVerification: 'required',
			},
		});
	});

	test('registers with no TOTP and signs in with the passkey alone', async () => {
		const {
			auth,
			authenticator,
			user: ada,
			clock,
		} = await registeredWithoutTotp();
		clock.advance(60_000);

		const { options, challenge } = await auth.passkeys.signInOptions();
		expect(options).toMatchObject({ userVerification: 'required' });
		const signed = await auth.passkeys.signIn(
			challenge,
			await authenticator.assert({
				challenge: challengeOf(options),
				counter: 1,
				userHandle: Buffer.from(ada.id).toString('base64url'),
			}),
		);

		expect(signed.user.id).toBe(ada.id);
		expect(signed.session.authenticatedAt).toEqual(clock.now());
		expect(signed.session.amr).toEqual(['hwk', 'user']);
		expect(await auth.authenticate(bearer(signed.token))).not.toBeNull();
	});

	test('refuses a response made for another rpId or another origin', async () => {
		const { auth, authenticator, handle } = await registeredWithoutTotp();
		for (const wrong of [
			{ rpId: 'evil.example' },
			{ origin: 'https://evil.example.com' },
		]) {
			const { options, challenge } = await auth.passkeys.signInOptions();
			const refusal = await auth.passkeys
				.signIn(
					challenge,
					await authenticator.assert({
						challenge: challengeOf(options),
						counter: 1,
						userHandle: handle,
						...wrong,
					}),
				)
				.catch((error: unknown) => error);
			expect(refusal).toMatchObject({
				code: 'CREDENTIALS_INVALID',
				reason: 'passkey',
			});
		}
	});

	test('refuses a credential the store does not hold, and an authenticator that did not verify the user', async () => {
		const { auth, authenticator, handle } = await registeredWithoutTotp();
		const stranger = await softwareAuthenticator();
		for (const [who, extra] of [
			[stranger, {}],
			[authenticator, { userVerified: false }],
		] as const) {
			const { options, challenge } = await auth.passkeys.signInOptions();
			const refusal = await auth.passkeys
				.signIn(
					challenge,
					await who.assert({
						challenge: challengeOf(options),
						counter: 1,
						userHandle: handle,
						...extra,
					}),
				)
				.catch((error: unknown) => error);
			expect(refusal).toMatchObject({
				code: 'CREDENTIALS_INVALID',
				reason: 'passkey',
			});
		}
	});

	test('a known and an unknown credential with a garbage response get the same refusal', async () => {
		const { auth, authenticator, handle } = await registeredWithoutTotp();
		const stranger = await softwareAuthenticator();
		const garbage = (id: string) => ({
			id,
			rawId: id,
			type: 'public-key',
			response: {
				clientDataJSON: Buffer.from('not json at all').toString('base64url'),
				authenticatorData: Buffer.from('garbage').toString('base64url'),
				signature: Buffer.from('garbage').toString('base64url'),
				userHandle: handle,
			},
		});
		for (const id of [authenticator.credentialId, stranger.credentialId]) {
			const { challenge } = await auth.passkeys.signInOptions();
			const refusal = await auth.passkeys
				.signIn(challenge, garbage(id))
				.catch((error: unknown) => error);
			expect(refusal).toMatchObject({
				code: 'CREDENTIALS_INVALID',
				reason: 'passkey',
			});
		}
	});

	test('a second-factor-only instance registers nothing without a TOTP and signs nobody in', async () => {
		const { auth } = instance();
		const created = await auth.signUp({ name: 'Ada', ...credentials });
		await auth.verifyEmail.confirm(
			(await auth.verifyEmail.send(created.user)).token,
		);
		const first = await auth.signIn(credentials);
		if (first.status !== 'signedIn') throw new Error('expected a session');

		const refusal = await auth.passkeys
			.registrationOptions(first.user)
			.catch((error: unknown) => error);
		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		// @ts-expect-error not on the type without firstFactor: true
		await expect(auth.passkeys.signInOptions()).rejects.toBeInstanceOf(
			TypeError,
		);
	});
});
