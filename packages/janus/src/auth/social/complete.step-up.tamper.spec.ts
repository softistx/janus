import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';

/** The cookie a visitor could write: the real secret, other contents. */
function forged(flow: string, parts: string[]): string {
	const [secret = ''] = flow.split('.');
	return `${secret}.${Buffer.from(parts.join('\u0000')).toString('base64url')}`;
}

async function started(stepUp: { acrValues?: string[]; maxAge?: number }) {
	const harness = social({ stepUp: true });
	const start = await harness.auth.social.start({
		provider: 'google',
		stepUp: stepUp as never,
	});
	harness.google.answer('c1', {
		...adaGoogle,
		acr: 'mfa',
		authTime: harness.clock.now(),
	});
	return { ...harness, start, callback: callbackOf(start, 'c1') };
}

describe('social.complete: the step-up cannot be edited out of the cookie', () => {
	it('refuses a step-up stripped from the cookie, spending the flow', async () => {
		const { auth, google, start, callback } = await started({
			acrValues: ['mfa'],
			maxAge: 300,
		});
		const stripped = forged(start.flow, ['user', 'google', '0', '']);

		expect(
			await rejection(auth.social.complete({ callback, flow: stripped })),
		).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
		expect(google.exchanged).toHaveLength(0);
		expect(
			await rejection(auth.social.complete({ callback, flow: start.flow })),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
	});

	it('refuses a step-up weakened in the cookie', async () => {
		for (const parts of [
			['user', 'google', '0', '', 'mfa', '3000'],
			['user', 'google', '0', '', 'pwd', '300'],
			['user', 'google', '0', '', 'mfa', ''],
			['user', 'google', '0', '', '', '300'],
		]) {
			// Each edit spends its flow, so each starts its own.
			const { auth, google, start, callback } = await started({
				acrValues: ['mfa'],
				maxAge: 300,
			});
			expect(
				await rejection(
					auth.social.complete({ callback, flow: forged(start.flow, parts) }),
				),
			).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
			expect(google.exchanged).toHaveLength(0);
		}
	});

	it('refuses a step-up added to a plain flow, so one cannot be forged to look stepped up', async () => {
		const harness = social({ stepUp: true });
		const start = await harness.auth.social.start({ provider: 'google' });
		harness.google.answer('c1', { ...adaGoogle, acr: 'mfa' });

		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: forged(start.flow, ['user', 'google', '0', '', 'mfa', '']),
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
		expect(harness.google.exchanged).toHaveLength(0);
	});

	it('refuses a six-part cookie that holds no step-up as malformed, the flow not spent', async () => {
		const { auth, start, callback } = await started({ maxAge: 300 });
		expect(
			await rejection(
				auth.social.complete({
					callback,
					flow: forged(start.flow, ['user', 'google', '0', '', '', '']),
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: false });
		// Still redeemable with the honest cookie.
		expect(
			(await auth.social.complete({ callback, flow: start.flow })).status,
		).toBe('signedIn');
	});
});

describe('social.complete: the trap of a shared callback', () => {
	it('signs in a plain flow of the same provider, with stepUp null: the application must check it', async () => {
		const harness = social({ stepUp: true });
		// The visitor starts a step-up flow, then completes a plain one at the
		// same callback: both are genuine, the plain one proves nothing.
		const stepped = await harness.auth.social.start({
			provider: 'google',
			stepUp: { acrValues: ['mfa'] },
		});
		const plain = await harness.auth.social.start({ provider: 'google' });
		harness.google.answer('c1', adaGoogle);

		const result = await harness.auth.social.complete({
			callback: callbackOf(plain, 'c1'),
			flow: plain.flow,
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.stepUp).toBeNull();
		void stepped;
	});

	it("does not take one flow's cookie for another's state", async () => {
		const harness = social({ stepUp: true });
		const stepped = await harness.auth.social.start({
			provider: 'google',
			stepUp: { acrValues: ['mfa'] },
		});
		const plain = await harness.auth.social.start({ provider: 'google' });
		harness.google.answer('c1', adaGoogle);

		expect(
			await rejection(
				harness.auth.social.complete({
					callback: callbackOf(plain, 'c1'),
					flow: stepped.flow,
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: false });
	});
});
