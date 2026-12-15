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
			amr: ['pwd', 'otp'],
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
			['pwd', ''],
			['pwd', 'pwd'],
			['PWD'],
			[' pwd'],
			[undefined],
			[{ toString: () => 'pwd' }],
			{ length: 1, 0: 'pwd' },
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
	it('refuses an authenticatedAt a millisecond past now, and accepts now', async () => {
		const { auth, clock } = setup();
		const user = await auth.create(ada);
		const now = clock.now().getTime();

		expect(
			await rejection(
				auth.signInProven(user, { authenticatedAt: new Date(now + 1) }),
			),
		).toBeInstanceOf(TypeError);
		const edge = await auth.signInProven(user, {
			authenticatedAt: new Date(now),
		});
		expect(edge.status).toBe('signedIn');
	});

	it('cuts a long deviceLabel, drops control characters, and refuses a label that is no string', async () => {
		const { auth } = setup();
		const user = await auth.create(ada);

		const long = await auth.signInProven(user, {
			deviceLabel: 'a'.repeat(1_000),
		});
		const dirty = await auth.signInProven(user, {
			deviceLabel: 'Fire\u0000fox\n\u001b[31m on\u007f Mac\u0085',
		});

		if (long.status !== 'signedIn' || dirty.status !== 'signedIn') {
			throw new Error('expected sessions');
		}
		expect(long.session.device).toHaveLength(256);
		expect(dirty.session.device).toBe('Firefox[31m on Mac');
		expect(
			await rejection(
				auth.signInProven(user, { deviceLabel: 7 as unknown as string }),
			),
		).toBeInstanceOf(TypeError);
	});

	it('refuses an unknown option next to valid ones, and opens nothing', async () => {
		const { auth, store } = setup();
		const user = await auth.create(ada);

		for (const extra of [{ acr: 'x' }, { session: {} }, { satisfied: true }]) {
			expect(
				await rejection(
					auth.signInProven(user, {
						amr: ['pwd', 'mfa'],
						...extra,
					} as unknown as { amr: string[] }),
				),
			).toBeInstanceOf(TypeError);
		}
		expect(await store.sessions.revokeUserSessions(user.id, new Date())).toBe(
			0,
		);
	});

	it('does not skip the second factor for an amr that only looks multi-factor', async () => {
		const context = secondFactor();
		const { auth } = context;
		const factor = await enrolled(context);

		for (const amr of [
			['otp'],
			['user'],
			['pwd', 'otp'],
			['hwk', 'pin'],
			['fed'],
		]) {
			const asked = await auth.signInProven(factor.user, { amr });
			expect(asked.status).toBe('secondFactor');
		}
		const bare = await auth.signInProven(factor.user);
		expect(bare.status).toBe('secondFactor');
	});

	it("reads only the call's own plain options: a polluted prototype, an accessor, a lying array or Date cannot skip the second factor or stay fresh", async () => {
		const context = secondFactor();
		const { auth } = context;
		const factor = await enrolled(context);

		const proto = Object.prototype as { amr?: unknown };
		proto.amr = ['mfa'];
		try {
			expect((await auth.signInProven(factor.user)).status).toBe(
				'secondFactor',
			);
			expect(
				(await auth.signInProven(factor.user, { deviceLabel: 'x' })).status,
			).toBe('secondFactor');
			expect(
				(await auth.signInProven(factor.user, Object.create({ amr: ['mfa'] })))
					.status,
			).toBe('secondFactor');
		} finally {
			delete proto.amr;
		}

		const getter = {
			get amr() {
				return ['mfa'];
			},
		};
		expect(
			await rejection(auth.signInProven(factor.user, getter)),
		).toBeInstanceOf(TypeError);

		const quiet = Object.assign(['pwd'], { some: () => false });
		expect((await auth.signInProven(factor.user, { amr: quiet })).status).toBe(
			'secondFactor',
		);
		const bogus = Object.assign(['<script>'], { some: () => false });
		expect(
			await rejection(auth.signInProven(factor.user, { amr: bogus })),
		).toBeInstanceOf(TypeError);

		const liar = Object.defineProperty(['pwd'], Symbol.iterator, {
			value: function* () {
				yield 'mfa';
			},
		});
		expect((await auth.signInProven(factor.user, { amr: liar })).status).toBe(
			'secondFactor',
		);

		let reads = 0;
		const flip = ['pwd'];
		Object.defineProperty(flip, 0, {
			get: () => (reads++ < 2 ? 'pwd' : 'mfa'),
		});
		expect((await auth.signInProven(factor.user, { amr: flip })).status).toBe(
			'secondFactor',
		);
	});

	it('copies a Date at the call: a lying getTime, a Date of another realm or a later setTime cannot put the stamp in the future', async () => {
		const { auth } = setup();
		const user = await auth.create(ada);

		class Liar extends Date {
			override getTime() {
				return 0;
			}
		}
		const future = new Liar(Date.now() + 365 * 86_400_000);
		expect(
			await rejection(auth.signInProven(user, { authenticatedAt: future })),
		).toBeInstanceOf(TypeError);

		const moving = new Date(Date.now() - 1_000);
		const pending = auth.signInProven(user, { authenticatedAt: moving });
		moving.setTime(Date.now() + 365 * 86_400_000);
		// Checked and copied at the call, or refused: never a stamp past now.
		const result = await pending.catch((error: unknown) => error);
		if (result instanceof TypeError) return;
		const opened = result as Awaited<typeof pending>;
		if (opened.status !== 'signedIn') throw new Error('expected a session');
		expect(opened.session.authenticatedAt.getTime()).toBeLessThanOrEqual(
			Date.now(),
		);
	});

	it('drops format, bidi and separator characters from a deviceLabel and never cuts a pair', async () => {
		const { auth } = setup();
		const user = await auth.create(ada);

		const spoof = await auth.signInProven(user, {
			deviceLabel: 'a\u202Eb\u200Bc\u2028d\uFEFFe\u00ADf\uD800g',
		});
		const emoji = await auth.signInProven(user, {
			deviceLabel: `${'a'.repeat(255)}😀😀`,
		});
		if (spoof.status !== 'signedIn' || emoji.status !== 'signedIn') {
			throw new Error('expected sessions');
		}
		expect(spoof.session.device).toBe('abcdefg');
		expect(emoji.session.device).toBe(`${'a'.repeat(255)}😀`);
		expect(emoji.session.device?.isWellFormed()).toBe(true);
	});

	it('is reachable from no transport: no client-facing package calls signInProven', async () => {
		const root = new URL('../../../', import.meta.url).pathname;
		for (const name of [
			'janus-hono',
			'janus-graphql',
			'janus-kit',
			'janus-oauth',
			'janus-oidc',
			'janus-social',
			'janus-passkeys',
		]) {
			const glob = new Bun.Glob('src/**/*.ts');
			for await (const file of glob.scan({ cwd: `${root}${name}` })) {
				if (file.includes('.spec.') || file.includes('fixtures')) continue;
				const text = await Bun.file(`${root}${name}/${file}`).text();
				expect(text).not.toContain('signInProven');
				expect(text).not.toContain('reauthenticate');
			}
		}
	});
});
