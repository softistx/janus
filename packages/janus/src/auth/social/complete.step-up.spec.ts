import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	password,
	social,
} from '../../../test/social';
import { codeAt, fromBase32, stepAt } from '../totp';

type Harness = ReturnType<typeof social>;
type StepUp = NonNullable<
	Parameters<Harness['auth']['social']['start']>[0]['stepUp']
>;

/** Starts a flow asking `stepUp`, has the provider answer `evidence`, and completes it. */
async function through(
	harness: Harness,
	stepUp: StepUp | undefined,
	evidence: { acr?: string; authTime?: Date },
	options: { returnTo?: string } = {},
) {
	const start = await harness.auth.social.start({
		provider: 'google',
		...(stepUp === undefined ? {} : { stepUp }),
		...options,
	});
	harness.google.answer('c1', { ...adaGoogle, ...evidence });
	return harness.auth.social.complete({
		callback: callbackOf(start, 'c1'),
		flow: start.flow,
	});
}

const ago = (harness: Harness, seconds: number) =>
	new Date(harness.clock.now().getTime() - seconds * 1000);

describe('social.complete: a step-up that holds', () => {
	it('echoes what was asked and what the provider reported', async () => {
		const harness = social({ stepUp: true });
		const authTime = ago(harness, 120);

		const result = await through(
			harness,
			{ acrValues: ['phr', 'mfa'], maxAge: 300 },
			{ acr: 'mfa', authTime },
		);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.stepUp).toEqual({
			acrValues: ['phr', 'mfa'],
			maxAge: 300,
			acr: 'mfa',
			authTime,
		});
	});

	it('answers stepUp null for a plain flow, evidence or not', async () => {
		const harness = social({ stepUp: true });
		const result = await through(harness, undefined, {
			acr: 'mfa',
			authTime: ago(harness, 5),
		});
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.stepUp).toBeNull();
	});

	it('keeps a part nobody asked for null, whatever the provider reported', async () => {
		const harness = social({ stepUp: true });
		const result = await through(
			harness,
			{ acrValues: ['mfa'] },
			{ acr: 'mfa', authTime: ago(harness, 5) },
		);
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.stepUp?.maxAge).toBeNull();
		expect(result.stepUp?.authTime).not.toBeNull();
	});
});

describe('social.complete: acr_values', () => {
	it('refuses a missing acr, fail closed', async () => {
		const harness = social({ stepUp: true });
		expect(
			await rejection(through(harness, { acrValues: ['mfa'] }, {})),
		).toMatchObject({
			code: 'SOCIAL_STEP_UP_UNMET',
			reason: 'acr',
			provider: 'google',
			flowSpent: true,
		});
	});

	it('refuses an acr that was not asked for, without naming either', async () => {
		const harness = social({ stepUp: true });
		const error = await rejection(
			through(harness, { acrValues: ['phr'] }, { acr: 'pwd-secret' }),
		);
		expect(error).toMatchObject({
			code: 'SOCIAL_STEP_UP_UNMET',
			reason: 'acr',
		});
		expect(String((error as Error).message)).not.toContain('phr');
		expect(String((error as Error).message)).not.toContain('pwd-secret');
	});

	it('compares byte for byte', async () => {
		const harness = social({ stepUp: true });
		expect(
			await rejection(through(harness, { acrValues: ['mfa'] }, { acr: 'MFA' })),
		).toMatchObject({ code: 'SOCIAL_STEP_UP_UNMET' });
	});
});

describe('social.complete: max_age, with the core clock and 60 s of tolerance', () => {
	const maxAge = 300;
	const edge = (harness: Harness, extraMs: number) =>
		new Date(harness.clock.now().getTime() - (maxAge + 60) * 1000 - extraMs);

	it('accepts an authTime exactly maxAge + 60 s old, refuses a millisecond older', async () => {
		const harness = social({ stepUp: true });
		const ok = await through(
			harness,
			{ maxAge },
			{ authTime: edge(harness, 0) },
		);
		expect(ok.status).toBe('signedIn');
		expect(
			await rejection(
				through(harness, { maxAge }, { authTime: edge(harness, 1) }),
			),
		).toMatchObject({ code: 'SOCIAL_STEP_UP_UNMET', reason: 'authTime' });
	});

	it('accepts an authTime 60 s ahead, refuses a millisecond more', async () => {
		const harness = social({ stepUp: true });
		const ahead = (ms: number) => new Date(harness.clock.now().getTime() + ms);
		expect(
			(await through(harness, { maxAge }, { authTime: ahead(60_000) })).status,
		).toBe('signedIn');
		expect(
			await rejection(
				through(harness, { maxAge }, { authTime: ahead(60_001) }),
			),
		).toMatchObject({ reason: 'authTime' });
	});

	it('maxAge 0 means within about a minute', async () => {
		const harness = social({ stepUp: true });
		expect(
			(await through(harness, { maxAge: 0 }, { authTime: ago(harness, 60) }))
				.status,
		).toBe('signedIn');
		expect(
			await rejection(
				through(harness, { maxAge: 0 }, { authTime: ago(harness, 61) }),
			),
		).toMatchObject({ reason: 'authTime' });
	});

	it('refuses a missing authTime, fail closed', async () => {
		const harness = social({ stepUp: true });
		expect(
			await rejection(through(harness, { maxAge }, { acr: 'mfa' })),
		).toMatchObject({ code: 'SOCIAL_STEP_UP_UNMET', reason: 'authTime' });
	});

	it('reads the core clock, not the provider: time passing between start and callback counts', async () => {
		const harness = social({ stepUp: true });
		const authTime = ago(harness, 10);
		const start = await harness.auth.social.start({
			provider: 'google',
			stepUp: { maxAge: 0 },
		});
		harness.clock.advance(5 * 60_000);
		harness.google.answer('c1', { ...adaGoogle, authTime });
		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'SOCIAL_STEP_UP_UNMET', reason: 'authTime' });
	});
});

describe('social.complete: what a refusal leaves behind', () => {
	it('carries returnTo, spends the flow, and signs in and creates nobody', async () => {
		const harness = social({ stepUp: true });
		const start = await harness.auth.social.start({
			provider: 'google',
			returnTo: '/billing',
			stepUp: { acrValues: ['mfa'] },
		});
		harness.google.answer('c1', adaGoogle);
		const callback = callbackOf(start, 'c1');

		expect(
			await rejection(
				harness.auth.social.complete({ callback, flow: start.flow }),
			),
		).toMatchObject({
			code: 'SOCIAL_STEP_UP_UNMET',
			returnTo: '/billing',
			flowSpent: true,
		});
		expect(harness.received).toHaveLength(0);
		expect(
			await rejection(
				harness.auth.social.complete({ callback, flow: start.flow }),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
	});

	it('refuses, before the provider is called, a flow whose provider stopped supporting it', async () => {
		const harness = social({ stepUp: true });
		const start = await harness.auth.social.start({
			provider: 'google',
			stepUp: { maxAge: 300 },
		});
		harness.google.answer('c1', adaGoogle);
		(harness.google.provider as { supportsStepUp?: boolean }).supportsStepUp =
			false;

		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({
			code: 'SOCIAL_STEP_UP_UNMET',
			provider: 'google',
			flowSpent: true,
		});
		expect(harness.google.exchanged).toHaveLength(0);
	});
});

describe('social.complete: the proof follows the flow to every ending', () => {
	it('is echoed on secondFactor, where it is not asked again', async () => {
		const harness = social({ stepUp: true, secondFactor: true });
		const { user } = await harness.auth.signUp({ ...ada, password });
		await harness.auth.verifyEmail.proveFirst(user);
		const enrolment = await harness.auth.secondFactor.enroll(user);
		await harness.auth.secondFactor.activate(
			user,
			codeAt(fromBase32(enrolment.secret), stepAt(harness.clock.now())),
		);

		const result = await through(
			harness,
			{ acrValues: ['mfa'] },
			{ acr: 'mfa' },
		);

		expect(result.status).toBe('secondFactor');
		expect(result).toMatchObject({
			stepUp: { acrValues: ['mfa'], maxAge: null, acr: 'mfa', authTime: null },
		});
	});

	it('is echoed on linked, and a refusal links nothing', async () => {
		const harness = social({ stepUp: true });
		const { user, token } = await harness.auth.signUp({ ...ada, password });
		const current = await harness.auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('expected a session');
		const identity = { accountId: 'gh-1', email: null, emailVerified: false };

		const refused = await harness.auth.social.link(current, {
			provider: 'github',
			stepUp: { acrValues: ['mfa'] },
		});
		harness.github.answer('c1', identity);
		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(refused, 'c1'),
					flow: refused.flow,
					current,
				}),
			),
		).toMatchObject({ code: 'SOCIAL_STEP_UP_UNMET' });
		expect(await harness.auth.social.list(user)).toHaveLength(0);

		const start = await harness.auth.social.link(current, {
			provider: 'github',
			stepUp: { acrValues: ['mfa'] },
		});
		harness.github.answer('c2', { ...identity, acr: 'mfa' });
		const linked = await harness.auth.social.complete({
			callback: callbackOf(start, 'c2'),
			flow: start.flow,
			current,
		});
		expect(linked).toMatchObject({
			status: 'linked',
			stepUp: { acrValues: ['mfa'], acr: 'mfa' },
		});
	});
});
