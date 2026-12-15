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
import { AAGUID, softwareAuthenticator } from './testing';
import { simpleWebAuthnVerifier } from './verifier';

/**
 * Passkeys registered under several rpIds in one instance: the instance's rpId
 * is `example`, and `a.example` is a legacy rpId (credentials of an instance
 * merged into this one) that signs in on its own origin only. Everything runs
 * against the real verifier and a software authenticator.
 */

type Person = { readonly email: string; readonly name: string };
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
const b64 = (text: string) => Buffer.from(text).toString('base64url');
const challengeOf = (options: Readonly<Record<string, unknown>> | undefined) =>
	String(options?.['challenge']);

const INSTANCE = { rpId: 'example', origin: 'https://example' };
const LEGACY = { rpId: 'a.example', origin: 'https://a.example' };
/** The handle the old instance gave the browser: not the one derived from the account's id. */
const OLD_HANDLE = b64('u1');
const SHOP = 'https://shop.customer.test';

interface Options {
	readonly legacy?: readonly {
		readonly rpId: string;
		readonly origins: readonly [string, ...string[]];
		readonly relatedOrigins?: readonly string[];
	}[];
	readonly relatedOrigins?: readonly string[];
	readonly stores?: ReturnType<typeof createMemoryStores>;
	readonly clock?: ReturnType<typeof fixedClock>;
}

function build(options: Options = {}) {
	const clock = options.clock ?? fixedClock(Date.UTC(2026, 8, 26));
	const stores = options.stores ?? createMemoryStores();
	const events: UserEvent[] = [];
	const auth = janus({
		user,
		password: { login: 'email' },
		store: stores,
		hasher: scryptHasher({ cost: 10 }),
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
		passkeys: {
			rpId: INSTANCE.rpId,
			rpName: 'Clinic',
			origins: [INSTANCE.origin],
			...(options.relatedOrigins === undefined
				? {}
				: { relatedOrigins: options.relatedOrigins }),
			...(options.legacy === undefined ? {} : { legacyRpIds: options.legacy }),
			verifier: simpleWebAuthnVerifier(),
			firstFactor: true,
		},
		events: (event) => {
			events.push(event);
		},
	});
	const passkeys = stores.passkeys;
	if (passkeys === undefined)
		throw new Error('the memory stores hold passkeys');
	return { auth, clock, stores, passkeys, events };
}

const LEGACY_ENTRY = { rpId: LEGACY.rpId, origins: [LEGACY.origin] as const };

/** Ada's account, and one passkey imported under the legacy rpId with the old user handle. */
async function imported(options: Options = {}) {
	const context = build({ legacy: [LEGACY_ENTRY], ...options });
	const { auth, passkeys } = context;
	const created = await auth.signUp({ name: 'Ada', ...credentials });
	const authenticator = await softwareAuthenticator();
	await passkeys.insertPasskey({
		credentialId: authenticator.credentialId,
		userId: created.user.id,
		rpId: LEGACY.rpId,
		userHandle: OLD_HANDLE,
		publicKey: authenticator.publicKey,
		counter: 0,
		transports: ['internal'],
		aaguid: AAGUID,
		backupEligible: false,
		backedUp: false,
		name: 'Old laptop',
		createdAt: context.clock.now(),
		lastUsedAt: null,
	});
	return { ...context, authenticator, ada: created.user };
}

interface Attempt {
	readonly rpId?: string; // what signInOptions asks for; omitted = the instance's
	readonly origin?: string;
	readonly signRpId?: string; // the rpId the authenticator hashes
	readonly userHandle?: string | null;
	readonly counter?: number;
}

async function signIn(
	context: Awaited<ReturnType<typeof imported>>,
	attempt: Attempt = {},
	auth = context.auth,
) {
	const issued = await auth.passkeys.signInOptions(
		attempt.rpId === undefined ? undefined : { rpId: attempt.rpId },
	);
	const wanted = attempt.rpId ?? INSTANCE.rpId;
	const response = await context.authenticator.assert({
		challenge: challengeOf(issued.options),
		counter: attempt.counter ?? 1,
		rpId: attempt.signRpId ?? wanted,
		origin:
			attempt.origin ??
			(wanted === LEGACY.rpId ? LEGACY.origin : INSTANCE.origin),
		...(attempt.userHandle === null
			? {}
			: { userHandle: attempt.userHandle ?? OLD_HANDLE }),
	});
	return auth.passkeys
		.signIn(issued.challenge, response)
		.catch((error: unknown) => error);
}

const refused = { code: 'CREDENTIALS_INVALID', reason: 'passkey' };

describe('legacy rpIds: a credential kept under its own relying party', () => {
	test('the acceptance example: a.example / u1 imported onto acc1 signs in on https://a.example, and is refused on https://b.example', async () => {
		const context = await imported();
		const ok = await signIn(context, { rpId: LEGACY.rpId });
		expect(ok).not.toBeInstanceOf(Error);
		const signed = ok as Awaited<
			ReturnType<typeof context.auth.passkeys.signIn>
		>;
		expect(signed.user.id).toBe(context.ada.id);
		expect(
			await context.auth.authenticate(bearer(signed.token)),
		).not.toBeNull();

		const other = await signIn(context, {
			rpId: LEGACY.rpId,
			origin: 'https://b.example',
			counter: 2,
		});
		expect(other).toMatchObject(refused);
	});

	test.each([
		['another subdomain', 'https://b.example'],
		['the parent origin', 'https://example'],
		['the instance origin', INSTANCE.origin],
		['http', 'http://a.example'],
		['a lookalike host (suffix)', 'https://a.example.evil.test'],
		['a lookalike host (prefix)', 'https://evil-a.example'],
		['a port variant', 'https://a.example:8443'],
		['a sub-subdomain', 'https://x.a.example'],
	])('refuses a legacy credential on %s', async (_name, origin) => {
		const context = await imported();
		expect(await signIn(context, { rpId: LEGACY.rpId, origin })).toMatchObject(
			refused,
		);
	});

	test('refuses an assertion whose rpIdHash is not the record’s rpId', async () => {
		const context = await imported();
		for (const signRpId of [
			INSTANCE.rpId,
			'b.example',
			'a.example.evil.test',
		]) {
			expect(
				await signIn(context, { rpId: LEGACY.rpId, signRpId }),
			).toMatchObject(refused);
		}
	});

	test('refuses a user handle that differs from the stored one, or none at all', async () => {
		const context = await imported();
		for (const userHandle of [
			b64('u2'),
			Buffer.from(context.ada.id).toString('base64url'), // the account’s own, not the imported one
			null,
		]) {
			expect(
				await signIn(context, { rpId: LEGACY.rpId, userHandle }),
			).toMatchObject(refused);
		}
		expect(await signIn(context, { rpId: LEGACY.rpId })).not.toBeInstanceOf(
			Error,
		);
	});

	test('sunset: once no entry lists the rpId, its credentials are refused, nothing else changes', async () => {
		const context = await imported();
		// A challenge issued while the entry still existed.
		const issued = await context.auth.passkeys.signInOptions({
			rpId: LEGACY.rpId,
		});
		const response = await context.authenticator.assert({
			challenge: challengeOf(issued.options),
			counter: 1,
			rpId: LEGACY.rpId,
			origin: LEGACY.origin,
			userHandle: OLD_HANDLE,
		});
		const after = build({
			stores: context.stores,
			clock: context.clock,
			legacy: [],
		});
		// The challenge names an rpId nobody lists any more: it is no challenge at all.
		expect(
			await after.auth.passkeys
				.signIn(issued.challenge, response)
				.catch((error: unknown) => error),
		).toBeInstanceOf(TokenError);

		expect(
			await after.auth.passkeys
				.signInOptions({ rpId: LEGACY.rpId })
				.catch((error: unknown) => error),
		).toMatchObject({ code: 'PASSKEY_INVALID', reason: 'rpId' });
		// The record is still there, and the entry restored brings it back.
		const restored = build({
			stores: context.stores,
			clock: context.clock,
			legacy: [LEGACY_ENTRY],
		});
		expect(
			await signIn(context, { rpId: LEGACY.rpId }, restored.auth),
		).not.toBeInstanceOf(Error);
	});

	test('no registration under a legacy rpId: options carry the instance rpId, and a response for a.example is refused', async () => {
		const context = await imported();
		const { auth, ada } = context;
		await auth.verifyEmail.confirm((await auth.verifyEmail.send(ada)).token);
		const first = await auth.signIn(credentials);
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const current = await auth.authenticate(bearer(first.token));
		if (current === null) throw new Error('expected a session');
		const options = await auth.passkeys.registrationOptions(ada);
		expect(JSON.stringify(options.options)).toContain(
			`"id":"${INSTANCE.rpId}"`,
		);
		const fresh = await softwareAuthenticator();
		const refusal = await auth.passkeys
			.register(current, {
				challenge: options.challenge,
				response: await fresh.register({
					challenge: options.options['challenge'] as string,
					rpId: LEGACY.rpId,
					origin: LEGACY.origin,
				}),
				name: 'Sneaky',
			})
			.catch((error: unknown) => error);
		expect(refusal).toBeInstanceOf(Error);
		expect((await auth.passkeys.list(ada)).map((p) => p.name)).toEqual([
			'Old laptop',
		]);
	});

	test('a record without rpId behaves exactly as before', async () => {
		const context = await imported();
		const { auth, passkeys, ada } = context;
		const plain = await softwareAuthenticator();
		await passkeys.insertPasskey({
			credentialId: plain.credentialId,
			userId: ada.id,
			publicKey: plain.publicKey,
			counter: 0,
			transports: [],
			aaguid: AAGUID,
			backupEligible: false,
			backedUp: false,
			name: 'Plain',
			createdAt: context.clock.now(),
			lastUsedAt: null,
		});
		const handle = Buffer.from(ada.id).toString('base64url');
		const attempt = async (origin: string, userHandle: string) => {
			const issued = await auth.passkeys.signInOptions();
			return auth.passkeys
				.signIn(
					issued.challenge,
					await plain.assert({
						challenge: challengeOf(issued.options),
						counter: 1,
						rpId: INSTANCE.rpId,
						origin,
						userHandle,
					}),
				)
				.catch((error: unknown) => error);
		};
		expect(await attempt(LEGACY.origin, handle)).toMatchObject(refused);
		expect(await attempt(INSTANCE.origin, b64('u1'))).toMatchObject(refused);
		expect(await attempt(INSTANCE.origin, handle)).not.toBeInstanceOf(Error);
	});

	test('no downgrade or cross-use: a challenge is for one rpId, and a record answers only its own', async () => {
		const context = await imported();
		const { authenticator } = context;
		// The legacy credential on an instance challenge, signed for either rpId.
		for (const signRpId of [INSTANCE.rpId, LEGACY.rpId]) {
			expect(
				await signIn(context, {
					signRpId,
					origin: signRpId === LEGACY.rpId ? LEGACY.origin : INSTANCE.origin,
				}),
			).toMatchObject(refused);
		}
		// The instance credential on a legacy challenge.
		const plain = await softwareAuthenticator();
		await context.passkeys.insertPasskey({
			credentialId: plain.credentialId,
			userId: context.ada.id,
			publicKey: plain.publicKey,
			counter: 0,
			transports: [],
			aaguid: AAGUID,
			backupEligible: false,
			backedUp: false,
			name: 'Plain',
			createdAt: context.clock.now(),
			lastUsedAt: null,
		});
		const issued = await context.auth.passkeys.signInOptions({
			rpId: LEGACY.rpId,
		});
		const response = await plain.assert({
			challenge: challengeOf(issued.options),
			counter: 1,
			rpId: LEGACY.rpId,
			origin: LEGACY.origin,
			userHandle: Buffer.from(context.ada.id).toString('base64url'),
		});
		expect(
			await context.auth.passkeys
				.signIn(issued.challenge, response)
				.catch((error: unknown) => error),
		).toMatchObject(refused);
		expect(authenticator.credentialId).not.toBe(plain.credentialId);
	});

	test('counters and clone detection apply per record', async () => {
		const context = await imported();
		expect(
			await signIn(context, { rpId: LEGACY.rpId, counter: 5 }),
		).not.toBeInstanceOf(Error);
		expect(
			await context.passkeys.findPasskey(context.authenticator.credentialId),
		).toMatchObject({ counter: 5, rpId: LEGACY.rpId, userHandle: OLD_HANDLE });
		expect(
			await signIn(context, { rpId: LEGACY.rpId, counter: 3 }),
		).toMatchObject(refused);
		const suspected = context.events.filter(
			(event) => event.type === 'user.passkeyCloneSuspected',
		);
		expect(suspected).toHaveLength(1);
		expect(suspected[0]?.passkey?.credentialId).toBe(
			context.authenticator.credentialId,
		);
		expect(
			await signIn(context, { rpId: LEGACY.rpId, counter: 6 }),
		).not.toBeInstanceOf(Error);
	});

	test('relatedOrigins stay scoped: an entry’s widen only that entry, the instance’s never reach a legacy credential', async () => {
		// The legacy entry's own related origin.
		const own = await imported({
			legacy: [{ ...LEGACY_ENTRY, relatedOrigins: [SHOP] }],
		});
		expect(
			await signIn(own, { rpId: LEGACY.rpId, origin: SHOP }),
		).not.toBeInstanceOf(Error);
		// ... but not for an instance credential (its origins are the configured ones).
		const plain = await softwareAuthenticator();
		await own.passkeys.insertPasskey({
			credentialId: plain.credentialId,
			userId: own.ada.id,
			publicKey: plain.publicKey,
			counter: 0,
			transports: [],
			aaguid: AAGUID,
			backupEligible: false,
			backedUp: false,
			name: 'Plain',
			createdAt: own.clock.now(),
			lastUsedAt: null,
		});
		const issued = await own.auth.passkeys.signInOptions();
		expect(
			await own.auth.passkeys
				.signIn(
					issued.challenge,
					await plain.assert({
						challenge: challengeOf(issued.options),
						counter: 1,
						rpId: INSTANCE.rpId,
						origin: SHOP,
						userHandle: Buffer.from(own.ada.id).toString('base64url'),
					}),
				)
				.catch((error: unknown) => error),
		).toMatchObject(refused);

		// The instance's related origin does not reach the legacy credential.
		const instanceOnly = await imported({ relatedOrigins: [SHOP] });
		expect(
			await signIn(instanceOnly, { rpId: LEGACY.rpId, origin: SHOP }),
		).toMatchObject(refused);
	});

	test('signInOptions refuses an rpId that is neither the instance’s nor a configured legacy one, before issuing anything', async () => {
		const { auth } = await imported();
		for (const rpId of [
			'b.example',
			'a.example.evil.test',
			'evil-a.example',
			'A.EXAMPLE',
			'',
			'a.example ',
		]) {
			expect(
				await auth.passkeys.signInOptions({ rpId }).catch((e: unknown) => e),
			).toMatchObject({ code: 'PASSKEY_INVALID', reason: 'rpId' });
		}
		for (const bad of [{ rpId: 1 }, { rpId: null }, 'a.example', 7]) {
			expect(
				await auth.passkeys
					.signInOptions(bad as never)
					.catch((e: unknown) => e),
			).toMatchObject({ code: 'PASSKEY_INVALID' });
		}
		const own = await auth.passkeys.signInOptions({ rpId: INSTANCE.rpId });
		expect(JSON.stringify(own.options)).toContain(INSTANCE.rpId);
		const legacy = await auth.passkeys.signInOptions({ rpId: LEGACY.rpId });
		expect(legacy.options['rpId']).toBe(LEGACY.rpId);
		expect((await auth.passkeys.signInOptions()).options['rpId']).toBe(
			INSTANCE.rpId,
		);
	});

	test('a legacy credential is not offered or accepted as a second factor or a step-up', async () => {
		const context = await imported();
		const { auth, authenticator, clock, ada } = context;
		await auth.verifyEmail.confirm((await auth.verifyEmail.send(ada)).token);
		const { secret } = await auth.secondFactor.enroll(ada);
		await auth.secondFactor.activate(ada, totpCode(secret, clock.now()));

		const result = await auth.signIn(credentials);
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const allowed = JSON.stringify(
			result.passkeyOptions?.['allowCredentials'] ?? [],
		);
		expect(allowed).not.toContain(authenticator.credentialId);
		const refusal = await auth.secondFactor
			.confirmPasskey(
				result.challenge,
				await authenticator.assert({
					challenge: challengeOf(result.passkeyOptions),
					counter: 1,
					rpId: LEGACY.rpId,
					origin: LEGACY.origin,
					userHandle: OLD_HANDLE,
				}),
			)
			.catch((error: unknown) => error);
		expect(refusal).toBeInstanceOf(TokenError);
		// The legacy key signing for the instance's rpId and origin is no better:
		// the record names another relying party.
		const again = await auth.signIn(credentials);
		if (again.status !== 'secondFactor')
			throw new Error('expected a challenge');
		const instanceHash = await auth.secondFactor
			.confirmPasskey(
				again.challenge,
				await authenticator.assert({
					challenge: challengeOf(again.passkeyOptions),
					counter: 1,
					rpId: INSTANCE.rpId,
					origin: INSTANCE.origin,
					userHandle: OLD_HANDLE,
				}),
			)
			.catch((error: unknown) => error);
		expect(instanceHash).toBeInstanceOf(TokenError);
	});

	test('list shows the rpId of an imported passkey and none for the others', async () => {
		const context = await imported();
		const plain = await softwareAuthenticator();
		await context.passkeys.insertPasskey({
			credentialId: plain.credentialId,
			userId: context.ada.id,
			publicKey: plain.publicKey,
			counter: 0,
			transports: [],
			aaguid: AAGUID,
			backupEligible: false,
			backedUp: false,
			name: 'Plain',
			createdAt: context.clock.now(),
			lastUsedAt: null,
		});
		const listed = await context.auth.passkeys.list(context.ada);
		const byName = new Map(listed.map((p) => [p.name, p]));
		expect(byName.get('Old laptop')?.rpId).toBe(LEGACY.rpId);
		expect(byName.get('Plain') && 'rpId' in (byName.get('Plain') ?? {})).toBe(
			false,
		);
		expect(JSON.stringify(listed)).not.toContain(OLD_HANDLE);
	});
});

describe('legacyRpIds configuration', () => {
	const wire = (legacy: unknown) => () => build({ legacy: legacy as never });

	test('accepts a well-formed list and none', () => {
		expect(wire([LEGACY_ENTRY])).not.toThrow();
		expect(wire(undefined)).not.toThrow();
		expect(wire([])).not.toThrow();
	});

	test.each([
		[
			'the instance’s own rpId',
			[{ rpId: 'example', origins: ['https://example'] }],
		],
		['a duplicate', [LEGACY_ENTRY, LEGACY_ENTRY]],
		[
			'an rpId with a scheme',
			[{ rpId: 'https://a.example', origins: ['https://a.example'] }],
		],
		[
			'an uppercase rpId',
			[{ rpId: 'A.example', origins: ['https://a.example'] }],
		],
		[
			'an origin off its rpId',
			[{ rpId: 'a.example', origins: ['https://b.example'] }],
		],
		[
			'the instance origin as its origin',
			[{ rpId: 'a.example', origins: ['https://example'] }],
		],
		['no origin', [{ rpId: 'a.example', origins: [] }]],
		[
			'http on a real host',
			[{ rpId: 'a.example', origins: ['http://a.example'] }],
		],
		['a non-array', 'a.example'],
		['a non-object entry', ['a.example']],
	])('refuses %s at wiring', (_name, legacy) => {
		expect(wire(legacy)).toThrow(TypeError);
	});
});
