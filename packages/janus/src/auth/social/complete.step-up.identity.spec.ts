import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';

async function answering(evidence: Record<string, unknown>) {
	const harness = social({ stepUp: true });
	const start = await harness.auth.social.start({ provider: 'google' });
	harness.google.answer('c1', { ...adaGoogle, ...evidence } as never);
	return harness.auth.social.complete({
		callback: callbackOf(start, 'c1'),
		flow: start.flow,
	});
}

describe('social.complete: the evidence a provider reports is checked', () => {
	it('keeps a plain flow working with or without evidence', async () => {
		expect((await answering({})).status).toBe('signedIn');
		expect((await answering({ acr: 'mfa', authTime: new Date() })).status).toBe(
			'signedIn',
		);
	});

	it('refuses an acr that is not a short string, as PROVIDER_ERROR refused', async () => {
		for (const acr of [5, null, 'x'.repeat(257), 'nul\0']) {
			expect(await rejection(answering({ acr }))).toMatchObject({
				code: 'PROVIDER_ERROR',
				reason: 'refused',
				flowSpent: true,
			});
		}
	});

	it('refuses an authTime that is not a valid Date', async () => {
		for (const authTime of [
			1_700_000_000,
			'2026-11-04',
			new Date(Number.NaN),
			null,
		]) {
			expect(await rejection(answering({ authTime }))).toMatchObject({
				code: 'PROVIDER_ERROR',
				reason: 'refused',
			});
		}
	});

	it('accepts an acr of 256 characters', async () => {
		expect((await answering({ acr: 'x'.repeat(256) })).status).toBe('signedIn');
	});
});
