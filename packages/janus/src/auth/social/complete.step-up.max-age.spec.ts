import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { ago, type Harness, through } from './complete.step-up.fixtures';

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
