import { describe, expect, test } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialProvider,
} from '@softistx/janus';
import { totpCode } from '@softistx/janus/testing';
import { z } from 'zod';
import { approved, FLOW } from '../test/oidc-server';
import { clavixRig, socialCode } from './clavix.fixtures';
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

const nowSeconds = () => Math.floor(Date.now() / 1000);
/** An mfa proof of this moment: `auth_time` is read when the claims are spread. */
const MFA = {
	acr: 'urn:clavix:acr:mfa',
	amr: ['pwd', 'mfa'],
	get ['auth_time'](): number {
		return nowSeconds();
	},
};
const FIRST = { acr: 'urn:clavix:acr:1fa', amr: ['pwd'] };

/** A result's status as the plain string it is, whatever union the core's type narrows it to. */
const statusOf = (result: { status: string }): string => result.status;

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
		const result = await answered(
			{ trustProviderMfa: true },
			{
				acr: 'phr',
				auth_time: nowSeconds(),
			},
		);
		expect(result.status).toBe('signedIn');
	});

	test('off (the default): the same mfa still meets the challenge', async () => {
		for (const more of [{}, { trustProviderMfa: false }]) {
			const result = await answered(more, MFA);
			expect(statusOf(result)).toBe('secondFactor');
			expect('token' in result).toBe(false);
		}
	});

	test('on, a first factor only is challenged', async () => {
		for (const claims of [FIRST, { amr: ['otp'] }, {}]) {
			const result = await answered({ trustProviderMfa: true }, claims);
			expect(statusOf(result)).toBe('secondFactor');
		}
	});

	test('on, a fresh mfa skips the step, a stale or undated one is challenged', async () => {
		const options = { trustProviderMfa: true, mfaMaxAge: 600 };
		const fresh = { ...MFA, auth_time: nowSeconds() - 300 };
		expect((await answered(options, fresh)).status).toBe('signedIn');
		for (const claims of [
			{ ...MFA, auth_time: nowSeconds() - 3600 },
			{ ...MFA, auth_time: nowSeconds() + 3600 },
			{ acr: MFA.acr, amr: MFA.amr },
		]) {
			expect(statusOf(await answered(options, claims))).toBe('secondFactor');
		}
	});

	test('on, a stale mfa still signs in; it only earns no mfa', async () => {
		rig.idp.claims = { ...MFA, auth_time: nowSeconds() - 90_000 };
		const identity = await rig.signIn({ trustProviderMfa: true });
		expect(identity.email).toBe('ada@example.test');
		expect(identity.amr).toBeUndefined();
		expect(identity.acr).toBeUndefined();
	});

	test('on, a user with no second factor just signs in', async () => {
		const { through } = app(rig.provider({ trustProviderMfa: true }));
		expect((await through(MFA)).status).toBe('signedIn');
	});
});

describe('clavixProvider: mfaMaxAge', () => {
	const maxAge = async (more: Partial<ClavixProviderOptions>) => {
		rig.fake.calls.length = 0;
		await rig.provider(more).authorizationUrl(FLOW);
		return rig.callsTo('/par')[0]?.form.get('max_age');
	};

	test('on, max_age is sent: 12 hours by default, else mfaMaxAge', async () => {
		expect(await maxAge({ trustProviderMfa: true })).toBe('43200');
		expect(await maxAge({ trustProviderMfa: true, mfaMaxAge: 900 })).toBe(
			'900',
		);
	});

	test('the smaller of mfaMaxAge and a flow stepUp.maxAge is sent', async () => {
		const sent = async (stepUpMaxAge: number) => {
			rig.fake.calls.length = 0;
			await rig.provider({ trustProviderMfa: true }).authorizationUrl({
				...FLOW,
				stepUp: { acrValues: null, maxAge: stepUpMaxAge },
			});
			return rig.callsTo('/par')[0]?.form.get('max_age');
		};
		expect(await sent(86_400)).toBe('43200');
		expect(await sent(300)).toBe('300');
	});

	test('off, no max_age is sent', async () => {
		expect(await maxAge({})).toBeNull();
	});

	test.each([0, -1, 1.5, Number.NaN, '600'])(
		'refuses mfaMaxAge %p',
		(value) => {
			expect(() => rig.build({ mfaMaxAge: value })).toThrow(
				'clavixProvider: "mfaMaxAge" must be a positive integer',
			);
		},
	);
});

describe('clavixProvider: the ID token checks of trustProviderMfa', () => {
	const claim = async (claims: Record<string, unknown>) => {
		rig.idp.claims = claims;
		return socialCode(rig.signIn({ trustProviderMfa: true }));
	};

	test('on: an azp that is not this client, or an iat in the future, is refused', async () => {
		expect(await claim({ azp: 'another-client' })).toBe('PROVIDER_ERROR');
		expect(await claim({ iat: nowSeconds() + 3600 })).toBe('PROVIDER_ERROR');
	});

	test('on: an RS256 ID token is refused before any key is fetched', async () => {
		rig.idp.signAs = 'RS256';
		expect(await socialCode(rig.signIn({ trustProviderMfa: true }))).toBe(
			'PROVIDER_ERROR',
		);
		expect(rig.callsTo('/jwks')).toHaveLength(0);
	});

	test('on: an azp that is this client passes', async () => {
		rig.idp.claims = { azp: 'clavix-client' };
		expect((await rig.signIn({ trustProviderMfa: true })).email).toBe(
			'ada@example.test',
		);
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
		expect(await socialCode(rig.signIn({ trustProviderMfa: true }))).toBe(
			'PROVIDER_ERROR',
		);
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
