import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, setup } from '../../../test/auth';

const HOUR = 3_600_000;

describe('signing out', () => {
	it('signs out only the sessions issued before a cut-off', async () => {
		const { auth, clock } = setup();
		const here = await auth.signUp({ ...ada, password });
		const there = await auth.signIn({ email: ada.email, password });
		clock.advance(HOUR);
		const changedAt = new Date(clock.now());
		clock.advance(5 * 60_000);
		const fresh = await auth.signIn({ email: ada.email, password });

		expect(
			await auth.signOutEverywhere(here.user, {
				except: here.session.id,
				issuedBefore: changedAt,
			}),
		).toBe(1);
		expect(await auth.authenticate(bearer(here.token))).not.toBeNull();
		expect(await auth.authenticate(bearer(there.token))).toBeNull();
		expect(await auth.authenticate(bearer(fresh.token))).not.toBeNull();
	});

	it('refuses an issuedBefore that is no valid Date instead of guessing', async () => {
		const { auth } = setup();
		const here = await auth.signUp({ ...ada, password });

		for (const bad of [
			new Date(Number.NaN),
			Date.now(),
			'2026-01-01T00:00:00Z',
		]) {
			await expect(
				// @ts-expect-error the cut-off is a Date, checked again at run time
				auth.signOutEverywhere(here.user, { issuedBefore: bad }),
			).rejects.toThrow('signOutEverywhere: issuedBefore is not a valid Date');
		}
		expect(await auth.authenticate(bearer(here.token))).not.toBeNull();
	});
});
