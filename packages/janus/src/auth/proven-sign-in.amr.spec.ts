import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, setup } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { enrolled, setup as secondFactor } from '../../test/second-factor';

const DAY = 24 * 3_600_000;

describe('signInProven with the proof it carries', () => {
	it('records the amr and the time of a proof made elsewhere, down to authenticate', async () => {
		const { auth, clock } = setup();
		const user = await auth.create({ ...ada, password });
		const provedAt = new Date(clock.now().getTime() - 60_000);

		const signedIn = await auth.signInProven(user, {
			amr: ['pwd', 'otp', 'pwd'],
			authenticatedAt: provedAt,
			deviceLabel: 'Firefox on macOS',
		});

		if (signedIn.status !== 'signedIn') throw new Error('expected a session');
		expect(signedIn.session.amr).toEqual(['pwd', 'otp']);
		expect(signedIn.session.authenticatedAt).toEqual(provedAt);
		expect(signedIn.session.device).toBe('Firefox on macOS');
		const current = await auth.authenticate(bearer(signedIn.token));
		expect(current?.session.amr).toEqual(['pwd', 'otp']);
		expect(current?.session.authenticatedAt).toEqual(provedAt);
	});

	it('keeps the old answer without options: no amr, authenticated now', async () => {
		const { auth, clock } = setup();
		const user = await auth.create(ada);

		const signedIn = await auth.signInProven(user);

		expect(signedIn.status === 'signedIn' && signedIn.session.amr).toEqual([]);
		expect(
			signedIn.status === 'signedIn' && signedIn.session.authenticatedAt,
		).toEqual(clock.now());
	});

	it('refuses an amr that is no list of RFC 8176 methods, and opens nothing', async () => {
		const { auth, store } = setup();
		const user = await auth.create(ada);
		const bad: unknown[] = [
			'pwd',
			[1],
			['password'],
			[''],
			Array.from({ length: 17 }, () => 'pwd'),
			null,
		];

		for (const amr of bad) {
			expect(
				await rejection(
					auth.signInProven(user, { amr: amr as readonly string[] }),
				),
			).toBeInstanceOf(TypeError);
		}
		expect(await store.sessions.revokeUserSessions(user.id, new Date())).toBe(
			0,
		);
	});

	it('refuses an authenticatedAt in the future, older than the session cap, or no date', async () => {
		const { auth, clock } = setup();
		const user = await auth.create(ada);
		const now = clock.now().getTime();
		const bad: unknown[] = [
			new Date(now + 1_000),
			new Date(now - 8 * DAY),
			new Date(Number.NaN),
			now,
			'2026-09-23',
		];

		for (const authenticatedAt of bad) {
			expect(
				await rejection(
					auth.signInProven(user, { authenticatedAt: authenticatedAt as Date }),
				),
			).toBeInstanceOf(TypeError);
		}
		const edge = await auth.signInProven(user, {
			authenticatedAt: new Date(now - 7 * DAY),
		});
		expect(edge.status).toBe('signedIn');
	});

	it('still refuses any other option as a wiring mistake', async () => {
		const { auth } = setup();
		const user = await auth.create(ada);

		expect(
			await rejection(
				auth.signInProven(user, { acr: 'x' } as unknown as { device: null }),
			),
		).toBeInstanceOf(TypeError);
	});

	it('skips the second factor when the proof was multi-factor, and asks for it otherwise', async () => {
		const context = secondFactor();
		const { auth } = context;
		const factor = await enrolled(context);

		const asked = await auth.signInProven(factor.user, { amr: ['pwd'] });
		expect(asked.status).toBe('secondFactor');

		const mfa = await auth.signInProven(factor.user, {
			amr: ['pwd', 'otp', 'mfa'],
		});
		expect(mfa.status).toBe('signedIn');

		const passkey = await auth.signInProven(factor.user, {
			amr: ['hwk', 'user'],
		});
		expect(passkey.status).toBe('signedIn');

		const unverified = await auth.signInProven(factor.user, {
			amr: ['hwk'],
		});
		expect(unverified.status).toBe('secondFactor');
	});
});
