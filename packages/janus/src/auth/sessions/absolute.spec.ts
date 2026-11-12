import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { ada, bearer, hasher, password, person } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function capped(session: {
	lifespan: '7d' | '2d';
	renewAfter: '1d';
	absolute?: '3d' | '1d' | '1h';
}) {
	const clock = fixedClock(Date.UTC(2026, 8, 23));
	const store = createMemoryStores();
	const auth = janus({
		user: person,
		password: { login: 'email' },
		session,
		store,
		hasher,
		clock,
	});
	return { auth, clock, store };
}

describe('session.absolute', () => {
	it('refuses a session past the cap however recently it was used', async () => {
		const { auth, clock } = capped({
			lifespan: '2d',
			renewAfter: '1d',
			absolute: '3d',
		});
		const { token } = await auth.signUp({ ...ada, password });

		// Used every day: renewed, still standing before the cap.
		for (let day = 0; day < 2; day++) {
			clock.advance(DAY);
			expect(await auth.authenticate(bearer(token))).not.toBeNull();
		}
		clock.advance(DAY - HOUR);
		expect(await auth.authenticate(bearer(token))).not.toBeNull();
		clock.advance(HOUR);
		expect(await auth.authenticate(bearer(token))).toBeNull();
	});

	it('clamps a renewal to the cap and does not write a session already at it', async () => {
		const { auth, clock } = capped({
			lifespan: '2d',
			renewAfter: '1d',
			absolute: '3d',
		});
		const { token, session } = await auth.signUp({ ...ada, password });
		const cap = session.createdAt.getTime() + 3 * DAY;

		clock.advance(1.5 * DAY);
		const renewed = await auth.authenticate(bearer(token));
		expect(renewed?.renewed).toBe(true);
		expect(renewed?.session.expiresAt.getTime()).toBe(cap);

		clock.advance(HOUR);
		const again = await auth.authenticate(bearer(token));
		expect(again?.renewed).toBe(false);
		expect(again?.session.expiresAt.getTime()).toBe(cap);
	});

	it('ends a session opened with a lifespan longer than the cap at the cap', async () => {
		const { auth } = capped({
			lifespan: '7d',
			renewAfter: '1d',
			absolute: '1d',
		});
		const { session } = await auth.signUp({ ...ada, password });

		expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBe(DAY);
	});

	it('applies to a session opened before the cap was configured, for authenticate and for step-up', async () => {
		const clock = fixedClock(Date.UTC(2026, 8, 23));
		const store = createMemoryStores();
		const wire = (absolute?: '1h') =>
			janus({
				user: person,
				password: { login: 'email' },
				session: {
					lifespan: '7d',
					renewAfter: '1d',
					...(absolute ? { absolute } : {}),
				},
				store,
				hasher,
				clock,
			});
		const before = wire();
		const { user, token } = await before.signUp({ ...ada, password });

		const auth = wire('1h');
		clock.advance(55 * 60_000);
		const issued = await before.stepUp.request(user);
		clock.advance(6 * 60_000);

		expect(await auth.authenticate(bearer(token))).toBeNull();
		expect(
			await rejection(
				auth.stepUp.confirm(bearer(token), issued.challenge, issued.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		// The session is still the store's to sign out.
		expect(await auth.signOut(bearer(token))).toBe(true);
	});

	it('changes nothing without the option', async () => {
		const { auth, clock } = capped({ lifespan: '7d', renewAfter: '1d' });
		const { token, session } = await auth.signUp({ ...ada, password });

		expect(session.expiresAt.getTime() - session.createdAt.getTime()).toBe(
			7 * DAY,
		);
		for (let day = 0; day < 20; day++) {
			clock.advance(DAY);
			expect(await auth.authenticate(bearer(token))).not.toBeNull();
		}
	});

	it('refuses a cap that is no duration, naming the option', () => {
		expect(() =>
			janus({
				user: z.strictObject({ email: z.email() }),
				password: { login: 'email' },
				session: { absolute: 'soon' as '1d' },
				store: createMemoryStores(),
				hasher,
			}),
		).toThrow('session.absolute');
	});

	it('refuses a cap of zero', () => {
		expect(() =>
			janus({
				user: person,
				password: { login: 'email' },
				session: { absolute: 0 },
				store: createMemoryStores(),
				hasher,
			}),
		).toThrow('session.absolute');
	});
});
