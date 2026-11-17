import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { decodeStepUp, parseStepUp } from './step-up-request';

const start = (
	auth: ReturnType<typeof social>['auth'],
	stepUp: unknown,
	provider = 'google',
) =>
	// biome-ignore lint/suspicious/noExplicitAny: the point is to pass what the types refuse
	auth.social.start({ provider, stepUp } as any);

describe('social.start with a step-up', () => {
	it('hands the provider the validated request, a copy, on both calls', async () => {
		const { auth, google } = social({ stepUp: true });
		const acrValues = ['mfa', 'phr'];

		const flow = await auth.social.start({
			provider: 'google',
			stepUp: { acrValues, maxAge: 300 },
		});
		acrValues.push('later');
		google.answer('c1', {
			...adaGoogle,
			acr: 'mfa',
			authTime: new Date(Date.UTC(2026, 10, 4)),
		});
		await auth.social.complete({
			callback: callbackOf(flow, 'c1'),
			flow: flow.flow,
		});

		const expected = { acrValues: ['mfa', 'phr'], maxAge: 300 };
		expect(google.asked[0]?.stepUp).toEqual(expected);
		expect(google.exchanged[0]?.stepUp).toEqual(expected);
	});

	it('hands null to a plain flow, even for a provider that supports it', async () => {
		const { auth, google } = social({ stepUp: true });
		await auth.social.start({ provider: 'google' });
		expect(google.asked[0]?.stepUp).toBeNull();
	});

	it('takes each part alone', async () => {
		const { auth, google } = social({ stepUp: true });
		await auth.social.start({ provider: 'google', stepUp: { maxAge: 0 } });
		await auth.social.start({
			provider: 'google',
			stepUp: { acrValues: ['mfa'] },
		});
		expect(google.asked.map((a) => a.stepUp)).toEqual([
			{ acrValues: null, maxAge: 0 },
			{ acrValues: ['mfa'], maxAge: null },
		]);
	});

	it('refuses a provider that does not support it, before the provider is called', async () => {
		const { auth, google } = social();

		const error = await rejection(
			auth.social.start({ provider: 'google', stepUp: { maxAge: 300 } }),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect(String(error)).toContain('supportsStepUp');
		expect(google.asked).toHaveLength(0);
	});

	it('refuses a malformed request with a TypeError, naming no value', async () => {
		const { auth, google } = social({ stepUp: true });
		for (const bad of [
			{},
			null,
			'mfa',
			[],
			{ acrValues: 'mfa' },
			{ acrValues: [] },
			{ acrValues: [1] },
			{ acrValues: [''] },
			{ acrValues: ['has space'] },
			{ acrValues: ['tab\t'] },
			{ acrValues: ['nul\0'] },
			{ acrValues: ['é'] },
			{ acrValues: ['x'.repeat(129)] },
			{ acrValues: Array.from({ length: 11 }, (_, i) => `a${i}`) },
			{ maxAge: '5m' },
			{ maxAge: -1 },
			{ maxAge: 1.5 },
			{ maxAge: Number.NaN },
			{ maxAge: 2_592_001 },
			{ maxAge: 300, scope: 'x' },
		]) {
			const error = await rejection(start(auth, bad));
			expect(error).toBeInstanceOf(TypeError);
			expect(String(error)).toContain('social.start: stepUp:');
			expect(String(error)).not.toContain('has space');
			expect(String(error)).not.toContain('nul');
		}
		expect(google.asked).toHaveLength(0);
	});

	it('refuses a flow too long for its cookie, before the provider and any token', async () => {
		const { auth, google } = social({ stepUp: true });
		const acrValues = Array.from({ length: 10 }, (_, i) => `${i}`.repeat(128));
		const returnTo = `/${'a'.repeat(2047)}`;

		const error = await rejection(
			auth.social.start({
				provider: 'google',
				returnTo,
				stepUp: { acrValues },
			}),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect(String(error)).toContain(
			'returnTo and stepUp together are too long for the flow cookie',
		);
		expect(String(error)).not.toContain('0000');
		expect(google.asked).toHaveLength(0);
	});

	it('returns the request and its decoded cookie form frozen', () => {
		const parsed = parseStepUp({ acrValues: ['mfa'], maxAge: 5 }, 'x');
		expect(Object.isFrozen(parsed)).toBe(true);
		expect(Object.isFrozen(parsed?.acrValues)).toBe(true);
		const decoded = decodeStepUp('mfa phr', '5');
		expect(Object.isFrozen(decoded)).toBe(true);
		expect(Object.isFrozen(decoded?.acrValues)).toBe(true);
	});

	it('accepts the limits: ten values of 128 characters, 0 and 30 days', async () => {
		const { auth } = social({ stepUp: true });
		const values = Array.from({ length: 10 }, (_, i) => `${i}`.repeat(128));
		await start(auth, { acrValues: values, maxAge: 2_592_000 });
		await start(auth, { maxAge: 0 });
	});

	it('is the same for social.link', async () => {
		const harness = social({ stepUp: true });
		const { user, token } = await harness.auth.signUp({
			email: 'ada@example.test',
			name: 'Ada',
			password: 'correct horse',
		});
		const current = await harness.auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('expected a session');

		await harness.auth.social.link(current, {
			provider: 'github',
			stepUp: { maxAge: 60 },
		});
		expect(harness.github.asked[0]?.stepUp).toEqual({
			acrValues: null,
			maxAge: 60,
		});
		expect(
			await rejection(
				harness.auth.social.link(current, {
					provider: 'github',
					// @ts-expect-error not a number
					stepUp: { maxAge: '5m' },
				}),
			),
		).toBeInstanceOf(TypeError);
		void user;
	});
});
