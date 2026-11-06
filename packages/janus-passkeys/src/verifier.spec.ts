import { describe, expect, test } from 'bun:test';
import type {
	PasskeyAssertion,
	PasskeyRefusalReason,
	PasskeyRegistration,
	PasskeyRelyingParty,
} from '@softistx/janus';
import {
	AAGUID,
	type Ceremony,
	ORIGIN,
	RP_ID,
	softwareAuthenticator,
} from '../test/authenticator';
import { simpleWebAuthnVerifier } from './verifier';

const verifier = simpleWebAuthnVerifier();
const challenge = Buffer.from('a-challenge-the-core-made-32-bytes').toString(
	'base64url',
);
const rp: PasskeyRelyingParty = {
	rpId: RP_ID,
	rpName: 'Example',
	origins: [ORIGIN],
	userVerification: 'preferred',
};

async function registered(overrides: Partial<Ceremony> = {}) {
	const authenticator = await softwareAuthenticator();
	const response = await authenticator.register({ challenge, ...overrides });
	const result = await verifier.verifyRegistration({
		rp,
		response,
		expectedChallenge: challenge,
	});
	return { authenticator, result };
}

describe('options', () => {
	test('registration options carry the core challenge, the user, the exclusions and attestation none', async () => {
		const handle = Buffer.from('user-handle-1').toString('base64url');
		const options = await verifier.registrationOptions({
			rp,
			user: { handle, name: 'ada@example.com', displayName: 'Ada' },
			challenge,
			exclude: [{ credentialId: 'abc', transports: ['usb'] }],
		});
		expect(options).toMatchObject({
			challenge,
			rp: { id: RP_ID, name: 'Example' },
			user: { id: handle, name: 'ada@example.com', displayName: 'Ada' },
			attestation: 'none',
			excludeCredentials: [{ id: 'abc', transports: ['usb'] }],
			authenticatorSelection: { userVerification: 'preferred' },
		});
	});

	test('authentication options carry the core challenge and the allowed credentials', async () => {
		const options = await verifier.authenticationOptions({
			rp: { ...rp, userVerification: 'required' },
			challenge,
			allow: [{ credentialId: 'abc', transports: [] }],
		});
		expect(options).toMatchObject({
			challenge,
			rpId: RP_ID,
			userVerification: 'required',
			allowCredentials: [{ id: 'abc' }],
		});
	});
});

describe('verifyRegistration', () => {
	test('a registration round-trips into the fields of a PasskeyRecord', async () => {
		const { authenticator, result } = await registered({
			backupEligible: true,
			backedUp: true,
		});
		expect(result).toEqual({
			ok: true,
			credentialId: authenticator.credentialId,
			publicKey: authenticator.publicKey,
			counter: 0,
			transports: ['internal', 'hybrid'],
			aaguid: AAGUID,
			backupEligible: true,
			backedUp: true,
		} satisfies PasskeyRegistration);
	});

	test('a single-device credential is not backup eligible', async () => {
		const { result } = await registered();
		expect(result).toMatchObject({
			ok: true,
			backupEligible: false,
			backedUp: false,
		});
	});

	const refused: [string, Partial<Ceremony>, PasskeyRefusalReason][] = [
		[
			'challenge',
			{ challenge: Buffer.from('another').toString('base64url') },
			'challenge',
		],
		['origin', { origin: 'https://evil.example.net' }, 'origin'],
		['rpId', { rpId: 'evil.example.net' }, 'rpId'],
		['type', { type: 'webauthn.get' }, 'malformed'],
		['absent user presence', { userPresent: false }, 'malformed'],
		[
			'an attestation format other than none',
			{ attestation: 'x-unknown' },
			'unsupported',
		],
	];
	for (const [name, overrides, reason] of refused) {
		test(`refuses a wrong ${name} as ${reason}`, async () => {
			const { result } = await registered(overrides);
			expect(result).toEqual({ ok: false, reason });
		});
	}

	test('refuses an unverified user when the policy requires one', async () => {
		const authenticator = await softwareAuthenticator();
		const response = await authenticator.register({
			challenge,
			userVerified: false,
		});
		expect(
			await verifier.verifyRegistration({
				rp: { ...rp, userVerification: 'required' },
				response,
				expectedChallenge: challenge,
			}),
		).toEqual({ ok: false, reason: 'userVerification' });
	});

	test('refuses what is not a registration as malformed, without throwing', async () => {
		for (const response of [
			null,
			'x',
			42,
			{},
			{
				id: 'a',
				rawId: 'a',
				type: 'public-key',
				response: { clientDataJSON: 'e30', attestationObject: 'AA' },
			},
			{ id: 'a', rawId: 'a', type: 'public-key', response: {} },
		]) {
			expect(
				await verifier.verifyRegistration({
					rp,
					response,
					expectedChallenge: challenge,
				}),
			).toEqual({ ok: false, reason: 'malformed' });
		}
	});
});

async function credentialOf(counter: number) {
	const authenticator = await softwareAuthenticator();
	return {
		authenticator,
		credential: {
			credentialId: authenticator.credentialId,
			publicKey: authenticator.publicKey,
			counter,
			transports: ['internal'],
		},
	};
}

describe('verifyAuthentication', () => {
	test('an assertion round-trips: the new counter, the backup flag, user verification', async () => {
		const { authenticator, credential } = await credentialOf(4);
		const response = await authenticator.assert({
			challenge,
			counter: 5,
			backedUp: true,
			backupEligible: true,
		});
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toEqual({
			ok: true,
			credentialId: authenticator.credentialId,
			counter: 5,
			backedUp: true,
			userVerified: true,
		} satisfies PasskeyAssertion);
	});

	test('counter 0 on both sides is accepted', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = await authenticator.assert({ challenge, counter: 0 });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toMatchObject({ ok: true, counter: 0 });
	});

	test('a new counter of 0 against a stored counter is accepted', async () => {
		const { authenticator, credential } = await credentialOf(9);
		const response = await authenticator.assert({ challenge, counter: 0 });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toMatchObject({ ok: true, counter: 0 });
	});

	test('a stored counter of 0 accepts any new counter', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = await authenticator.assert({ challenge, counter: 7 });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toMatchObject({ ok: true, counter: 7 });
	});

	for (const [stored, received] of [
		[9, 3],
		[9, 9],
	] as const) {
		test(`stored ${stored}, received ${received}: counterRegression`, async () => {
			const { authenticator, credential } = await credentialOf(stored);
			const response = await authenticator.assert({
				challenge,
				counter: received,
			});
			expect(
				await verifier.verifyAuthentication({
					rp,
					response,
					expectedChallenge: challenge,
					credential,
				}),
			).toEqual({ ok: false, reason: 'counterRegression' });
		});
	}

	const refused: [string, Partial<Ceremony>, PasskeyRefusalReason][] = [
		[
			'challenge',
			{ challenge: Buffer.from('another').toString('base64url') },
			'challenge',
		],
		['origin', { origin: 'https://evil.example.net' }, 'origin'],
		['rpId', { rpId: 'evil.example.net' }, 'rpId'],
		['type', { type: 'webauthn.create' }, 'malformed'],
		['absent user presence', { userPresent: false }, 'malformed'],
	];
	for (const [name, overrides, reason] of refused) {
		test(`refuses a wrong ${name} as ${reason}`, async () => {
			const { authenticator, credential } = await credentialOf(0);
			const response = await authenticator.assert({ challenge, ...overrides });
			expect(
				await verifier.verifyAuthentication({
					rp,
					response,
					expectedChallenge: challenge,
					credential,
				}),
			).toEqual({ ok: false, reason });
		});
	}

	test('refuses an unverified user when the policy requires one', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = await authenticator.assert({
			challenge,
			userVerified: false,
		});
		expect(
			await verifier.verifyAuthentication({
				rp: { ...rp, userVerification: 'required' },
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toEqual({ ok: false, reason: 'userVerification' });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toMatchObject({ ok: true, userVerified: false });
	});

	test("refuses another credential's key as signature", async () => {
		const { authenticator } = await credentialOf(0);
		const other = await credentialOf(0);
		const response = await authenticator.assert({ challenge });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential: {
					...other.credential,
					credentialId: authenticator.credentialId,
				},
			}),
		).toEqual({ ok: false, reason: 'signature' });
	});

	test('refuses a response for another credential id as malformed', async () => {
		const { authenticator } = await credentialOf(0);
		const other = await credentialOf(0);
		const response = await authenticator.assert({ challenge });
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential: other.credential,
			}),
		).toEqual({ ok: false, reason: 'malformed' });
	});

	test('refuses what is not an assertion as malformed, without throwing', async () => {
		const { credential } = await credentialOf(0);
		for (const response of [
			null,
			[],
			{},
			{
				id: credential.credentialId,
				rawId: credential.credentialId,
				type: 'public-key',
				response: {
					clientDataJSON: 'e30',
					authenticatorData: 'AA',
					signature: '!!',
				},
			},
		]) {
			expect(
				await verifier.verifyAuthentication({
					rp,
					response,
					expectedChallenge: challenge,
					credential,
				}),
			).toEqual({ ok: false, reason: 'malformed' });
		}
	});
});
