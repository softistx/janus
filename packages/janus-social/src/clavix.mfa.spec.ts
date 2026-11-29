import { describe, expect, test } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialError,
	type SocialProvider,
} from '@softistx/janus';
import { totpCode } from '@softistx/janus/testing';
import { z } from 'zod';
import { approved, FLOW, rejection } from '../test/oidc-server';
import { clavixRig } from './clavix.fixtures';
import type { ClavixProviderOptions } from './options';

const rig = clavixRig();

/** `janus()` with the provider, and a sign-in that runs the whole flow against the Clavix server. */
function app(provider: SocialProvider) {
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		store: createMemoryStores(),
		clock,
		secondFactor: {
			issuer: 'Clinic',
			keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
		},
		social: {
			providers: { clavix: provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	const through = async (claims: Record<string, unknown> = {}) => {
		rig.fake.calls.length = 0;
		const start = await auth.social.start({ provider: 'clavix' });
		const pushed = rig.callsTo('/par')[0]?.form;
		rig.idp.claims = { ...claims, nonce: pushed?.get('nonce') };
		return auth.social.complete({
			callback: new URLSearchParams({
				code: 'good-code',
				state: pushed?.get('state') ?? '',
			}),
			flow: start.flow,
		});
	};
	/** A user who signed in once and has an active authenticator app. */
	const withSecondFactor = async () => {
		const first = await through();
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const { secret } = await auth.secondFactor.enroll(first.user);
		await auth.secondFactor.activate(first.user, totpCode(secret, clock.now()));
	};
	return { through, withSecondFactor };
}

const MFA = { acr: 'urn:clavix:acr:mfa', amr: ['pwd', 'mfa'] };
const FIRST = { acr: 'urn:clavix:acr:1fa', amr: ['pwd'] };

const answered = async (
	more: Partial<ClavixProviderOptions>,
	claims: Record<string, unknown>,
) => {
	const { through, withSecondFactor } = app(rig.provider(more));
	await withSecondFactor();
	return through(claims);
};

describe('clavixProvider: trustProviderMfa, end to end with the core', () => {
	test('on, with an mfa the issuer signed: a user with an active authenticator signs in with no challenge', async () => {
		const result = await answered({ trustProviderMfa: true }, MFA);
		expect(result.status).toBe('signedIn');
		if (result.status !== 'signedIn') return;
		expect(result.session.amr).toEqual(expect.arrayContaining(['fed', 'mfa']));
	});

	test('on, a phr passkey proof signs in too', async () => {
		const result = await answered({ trustProviderMfa: true }, { acr: 'phr' });
		expect(result.status).toBe('signedIn');
	});

	test('off (the default): the same mfa still meets the challenge', async () => {
		for (const more of [{}, { trustProviderMfa: false }]) {
			const result = await answered(more, MFA);
			expect(result.status as string).toBe('secondFactor');
			expect('token' in result).toBe(false);
		}
	});

	test('on, a first factor only is challenged', async () => {
		for (const claims of [FIRST, { amr: ['otp'] }, {}]) {
			const result = await answered({ trustProviderMfa: true }, claims);
			expect(result.status as string).toBe('secondFactor');
		}
	});

	test('on, a user with no second factor just signs in', async () => {
		const { through } = app(rig.provider({ trustProviderMfa: true }));
		expect((await through(MFA)).status).toBe('signedIn');
	});
});

describe('clavixProvider: what trustProviderMfa trusts', () => {
	test('off: the provider maps nothing and does not opt in', () => {
		for (const more of [{}, { trustProviderMfa: false }]) {
			const built = rig.provider(more);
			expect(built.federatedAmr).toBeUndefined();
			expect(built.satisfiesSecondFactor).toBeUndefined();
		}
	});

	test('on: it maps Clavix acr and amr and opts in', () => {
		const built = rig.provider({ trustProviderMfa: true });
		expect(built.satisfiesSecondFactor).toBe(true);
		expect(built.federatedAmr).toEqual({
			acr: {
				'urn:clavix:acr:mfa': ['mfa'],
				phr: ['mfa', 'hwk', 'user'],
			},
			amr: { mfa: ['mfa'] },
		});
	});

	test('on: an ID token signed by a key the issuer does not publish is refused', async () => {
		rig.idp.signer = 'stranger';
		rig.idp.claims = MFA;
		const error = await rejection(rig.signIn({ trustProviderMfa: true }));
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	});

	test('on: a signed ID token passes and reports its acr and amr', async () => {
		rig.idp.claims = MFA;
		const identity = await rig
			.provider({ trustProviderMfa: true })
			.exchange({ callback: approved(), ...FLOW });
		expect(identity).toMatchObject({ acr: MFA.acr, amr: MFA.amr });
	});

	test('on: the keys are fetched once the token answered', async () => {
		await rig.signIn({ trustProviderMfa: true });
		expect(rig.callsTo('/jwks')).toHaveLength(1);
	});

	test('off: no keys are fetched', async () => {
		await rig.signIn();
		expect(rig.callsTo('/jwks')).toHaveLength(0);
	});

	test('reports the ID token acr on the identity', async () => {
		rig.idp.claims = { acr: 'urn:clavix:acr:mfa', auth_time: 1_700_000_000 };
		expect((await rig.signIn()).acr).toBe('urn:clavix:acr:mfa');
	});
});
