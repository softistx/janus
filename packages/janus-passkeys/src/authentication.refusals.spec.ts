import { describe, expect, test } from 'bun:test';
import type { PasskeyRefusalReason } from '@softistx/janus';
import type { Ceremony } from '../test/authenticator';
import {
	challenge,
	credentialOf,
	otherChallenge,
	rp,
	tamper,
	verifier,
} from '../test/fixtures';

const refused: [string, Partial<Ceremony>, PasskeyRefusalReason][] = [
	['challenge', { challenge: otherChallenge }, 'challenge'],
	['origin', { origin: 'https://evil.example.net' }, 'origin'],
	['rpId', { rpId: 'evil.example.net' }, 'rpId'],
	['type', { type: 'webauthn.create' }, 'malformed'],
	['absent user presence', { userPresent: false }, 'malformed'],
];

describe('verifyAuthentication refusals', () => {
	for (const [name, overrides, reason] of refused) {
		test(`a wrong ${name} is ${reason}`, async () => {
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

	test('an unverified user is refused when the policy requires one', async () => {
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
	});

	test("another credential's key is a signature refusal", async () => {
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

	test('a tampered signature is a signature refusal', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = (await authenticator.assert({ challenge })) as {
			response: { signature: string };
		};
		const tampered = {
			...response,
			response: {
				...response.response,
				signature: tamper(response.response.signature),
			},
		};
		expect(
			await verifier.verifyAuthentication({
				rp,
				response: tampered,
				expectedChallenge: challenge,
				credential,
			}),
		).toEqual({ ok: false, reason: 'signature' });
	});

	test('a stored public key that does not decode is a refusal, never a throw', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = await authenticator.assert({ challenge });
		for (const publicKey of ['!!not base64url!!', 'AAAA', '']) {
			const result = await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential: { ...credential, publicKey },
			});
			expect(result.ok).toBe(false);
		}
	});

	test('a garbage response for a known credential is a refusal, never a throw', async () => {
		const { credential } = await credentialOf(0);
		const id = credential.credentialId;
		const result = await verifier.verifyAuthentication({
			rp,
			response: {
				id,
				rawId: id,
				type: 'public-key',
				response: {
					clientDataJSON: Buffer.from('nope').toString('base64url'),
					authenticatorData: Buffer.from('nope').toString('base64url'),
					signature: Buffer.from('nope').toString('base64url'),
				},
			},
			expectedChallenge: challenge,
			credential,
		});
		expect(result.ok).toBe(false);
	});

	test('a response for another credential id is malformed', async () => {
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

	test('what is not an assertion is malformed, without throwing', async () => {
		const { credential } = await credentialOf(0);
		const id = credential.credentialId;
		const clientDataJSON = Buffer.from('{}').toString('base64url');
		for (const response of [
			null,
			[],
			{},
			{
				id,
				rawId: id,
				type: 'public-key',
				response: {
					clientDataJSON: 'AAAA',
					authenticatorData: 'AA',
					signature: 'AA',
				},
			},
			{
				id,
				rawId: id,
				type: 'public-key',
				response: { clientDataJSON, authenticatorData: 'AA', signature: 1 },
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

	test('a response whose authenticator data is truncated is malformed', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = (await authenticator.assert({ challenge })) as {
			response: Record<string, string>;
		};
		const truncated = {
			...response,
			response: { ...response.response, authenticatorData: 'AAAA' },
		};
		expect(
			await verifier.verifyAuthentication({
				rp,
				response: truncated,
				expectedChallenge: challenge,
				credential,
			}),
		).toEqual({ ok: false, reason: 'malformed' });
	});
});

describe('verifyAuthentication garbage', () => {
	test('garbage authenticator data, signature or user handle is refused, never a throw', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const good = (await authenticator.assert({ challenge })) as {
			response: Record<string, unknown>;
		};
		const variants: [string, unknown, 'malformed' | 'signature'][] = [
			['authenticatorData', 'AA', 'malformed'],
			['authenticatorData', 'not base64url!', 'malformed'],
			['authenticatorData', 12, 'malformed'],
			['signature', 'AA', 'signature'],
			['signature', '_____w', 'signature'],
			['signature', 'MAYCAQACAQA', 'signature'], // DER, r = s = 0
			['signature', 'MIGGAgEBAgEB', 'signature'], // DER whose length overruns
			// DER whose r is 33 non-zero bytes, one more than P-256 allows
			[
				'signature',
				Buffer.from([
					0x30,
					0x2c,
					0x02,
					0x21,
					...new Array(33).fill(1),
					0x02,
					0x01,
					0x01,
				]).toString('base64url'),
				'signature',
			],
			['signature', 'not base64url!', 'malformed'],
			['userHandle', 12, 'malformed'],
		];
		for (const [field, value, reason] of variants) {
			const response = {
				...good,
				response: { ...good.response, [field]: value },
			};
			expect(
				await verifier.verifyAuthentication({
					rp,
					response,
					expectedChallenge: challenge,
					credential,
				}),
			).toEqual({ ok: false, reason });
		}
	});
});
