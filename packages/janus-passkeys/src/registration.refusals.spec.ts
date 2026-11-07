import { describe, expect, test } from 'bun:test';
import type { PasskeyRefusalReason } from '@softistx/janus';
import { type Ceremony, softwareAuthenticator } from '../test/authenticator';
import { type Cbor, encode } from '../test/cbor';
import {
	challenge,
	otherChallenge,
	registered,
	rp,
	verifier,
} from '../test/fixtures';

const refused: [string, Partial<Ceremony>, PasskeyRefusalReason][] = [
	['challenge', { challenge: otherChallenge }, 'challenge'],
	['origin', { origin: 'https://evil.example.net' }, 'origin'],
	['rpId', { rpId: 'evil.example.net' }, 'rpId'],
	['type', { type: 'webauthn.get' }, 'malformed'],
	['absent user presence', { userPresent: false }, 'malformed'],
	['attestation format', { attestation: 'x-unknown' }, 'unsupported'],
];

describe('verifyRegistration refusals', () => {
	for (const [name, overrides, reason] of refused) {
		test(`a wrong ${name} is ${reason}`, async () => {
			const { result } = await registered(overrides);
			expect(result).toEqual({ ok: false, reason });
		});
	}

	test('an unverified user is refused when the policy requires one', async () => {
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

	test('what is not a registration is malformed, without throwing', async () => {
		const credential = { id: 'a', rawId: 'a', type: 'public-key' };
		const clientDataJSON = Buffer.from('{}').toString('base64url');
		for (const response of [
			null,
			'x',
			42,
			{},
			{ ...credential, response: {} },
			{
				...credential,
				response: { clientDataJSON: 'AAAA', attestationObject: 'AA' },
			},
			{ ...credential, response: { clientDataJSON, attestationObject: 7 } },
			{
				...credential,
				response: { clientDataJSON, attestationObject: 'AA', transports: [1] },
			},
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

	test('a credential id that is not base64url is malformed', async () => {
		const authenticator = await softwareAuthenticator();
		const response = (await authenticator.register({ challenge })) as {
			id: string;
		};
		expect(
			await verifier.verifyRegistration({
				rp,
				response: { ...response, id: 'not base64url!' },
				expectedChallenge: challenge,
			}),
		).toEqual({ ok: false, reason: 'malformed' });
	});

	test('a garbage attestation object is malformed, never a throw', async () => {
		const authenticator = await softwareAuthenticator();
		const good = (await authenticator.register({ challenge })) as {
			response: Record<string, string>;
		};
		const garbage = [
			'AA',
			'_____w',
			'oWNmbXRkbm9uZQ',
			'not base64url!',
			Buffer.from(encode(new Map([['fmt', 'none']]))).toString('base64url'),
			Buffer.from(
				encode(
					new Map<Cbor, Cbor>([
						['fmt', 'none'],
						['attStmt', new Map<Cbor, Cbor>()],
						['authData', new Uint8Array(10)],
					]),
				),
			).toString('base64url'),
		];
		for (const attestationObject of garbage) {
			const response = {
				...good,
				response: { ...good.response, attestationObject },
			};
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
