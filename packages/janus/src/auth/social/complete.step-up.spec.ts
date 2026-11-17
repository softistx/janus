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

import { ago, through } from './complete.step-up.fixtures';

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
