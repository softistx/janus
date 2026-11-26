import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { createMemoryStores } from '../port/memory';
import {
	changing,
	MINUTE,
	NEW_PHONE,
	OLD_PHONE,
	other,
	signedIn,
} from './change-phone.fixtures';

async function asked(options: { phone?: string; proved?: boolean } = {}) {
	const app = changing();
	const ada = await signedIn(app, options);
	const issued = await app.auth.patient.changePhone.request(
		ada.user,
		options.phone === undefined ? NEW_PHONE : NEW_PHONE,
	);
	return { app, ...ada, issued };
}

describe('changePhone.confirm', () => {
	it('proves a first number: written, verified, nothing else touched', async () => {
		const { app, user, request, issued } = await asked();

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({
			id: user.id,
			phone: NEW_PHONE,
			phoneVerified: true,
			hasPassword: true,
			emailVerified: true,
		});
		// The session that proved it stays.
		expect((await app.auth.authenticate(request))?.user.id).toBe(user.id);
	});

	it('moves a proved number to the new one, proved', async () => {
		const { app, user, request, issued } = await asked({
			phone: OLD_PHONE,
			proved: true,
		});

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({ phone: NEW_PHONE, phoneVerified: true });
		expect(await app.auth.patient.get(user.id)).toMatchObject({
			phone: NEW_PHONE,
			phoneVerified: true,
		});
	});

	it('spends the pending sign-in codes when the number moved', async () => {
		const { app, request, issued } = await asked({
			phone: OLD_PHONE,
			proved: true,
		});
		const code = await app.auth.patient.phoneCode.request(OLD_PHONE);
		if (code === null) throw new Error('expected a code');

		await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(
			await rejection(
				app.auth.patient.phoneCode.confirm(code.challenge, code.code),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('counts a wrong code: attemptsLeft, and the fifth spends the challenge', async () => {
		const { app, request, issued, user } = await asked();
		const wrong = other(issued.code);

		const left: unknown[] = [];
		for (let i = 0; i < 5; i++) {
			const refused = (await rejection(
				app.auth.patient.changePhone.confirm(request, issued.challenge, wrong),
			)) as { code?: string; attemptsLeft?: number };
			expect(refused.code).toBe('CODE_INVALID');
			left.push(refused.attemptsLeft);
		}
		expect(left).toEqual([4, 3, 2, 1, 0]);
		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
		expect((await app.auth.patient.get(user.id)).phone).toBeUndefined();
	});

	it('works once', async () => {
		const { app, request, issued } = await asked();
		await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses an unknown challenge, and an expired one', async () => {
		const { app, request, issued } = await asked();
		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(request, 'nonsense', issued.code),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });

		app.clock.advance(10 * MINUTE);
		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_EXPIRED' });
	});

	it('needs the user’s own standing session: none, another user’s, a signed-out one', async () => {
		const { app, request, issued, user } = await asked();
		await app.auth.patient.create({
			email: 'grace@example.test',
			password,
		});
		const grace = await app.auth.patient.signIn({
			email: 'grace@example.test',
			password,
		});
		if (grace.status !== 'signedIn') throw new Error('expected a session');

		for (const without of [{}, bearer(grace.token)]) {
			expect(
				await rejection(
					app.auth.patient.changePhone.confirm(
						without as Parameters<
							typeof app.auth.patient.changePhone.confirm
						>[0],
						issued.challenge,
						issued.code,
					),
				),
			).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		}
		// Each refusal counted an attempt; the right session and code still work.
		expect(
			(
				await app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				)
			).id,
		).toBe(user.id);
	});

	it('refuses a signed-out session', async () => {
		const { app, request, issued } = await asked();
		await app.auth.signOut(request);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('LOGIN_TAKEN when another user holds the number: nothing written, challenge spent', async () => {
		const { app, request, issued, user } = await asked();
		await app.auth.patient.create({
			email: 'grace@example.test',
			phone: NEW_PHONE,
		});

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'LOGIN_TAKEN' });
		expect((await app.auth.patient.get(user.id)).phone).toBeUndefined();
		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('only stamps a number that was set but never proved', async () => {
		const app = changing();
		const { user, request } = await signedIn(app, { phone: OLD_PHONE });
		const issued = await app.auth.patient.changePhone.request(user, OLD_PHONE);
		const before = await app.store.users.findUser(user.id);

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({ phone: OLD_PHONE, phoneVerified: true });
		const after = await app.store.users.findUser(user.id);
		expect(after?.version).toBe((before?.version ?? 0) + 1);
	});

	it('refuses an inactive user', async () => {
		const { app, user, request, issued } = await asked();
		await app.auth.patient.setActive(user, false);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'USER_INACTIVE' });
		expect((await app.auth.patient.get(user.id)).phone).toBeUndefined();
	});

	it('writes nothing for a number proved since the request: the user as it is, no event', async () => {
		const app = changing();
		const { user, request } = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		// The same number arrives, and is proved, by other means meanwhile.
		await app.auth.patient.update(user, { phone: NEW_PHONE });
		const moved = await app.store.users.findUser(user.id);
		if (moved === null) throw new Error('no user');
		await app.store.users.updateUser(
			moved.id,
			{ phoneVerifiedAt: app.clock.now(), updatedAt: app.clock.now() },
			moved.version,
		);
		const before = await app.store.users.findUser(user.id);
		const sent = app.events.length;

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({ phone: NEW_PHONE, phoneVerified: true });
		expect((await app.store.users.findUser(user.id))?.version).toBe(
			before?.version ?? -1,
		);
		expect(app.events).toHaveLength(sent);
	});

	it('refuses a user who went inactive during the write: nothing written, challenge spent', async () => {
		const store = createMemoryStores();
		const app = changing({
			...store,
			tokens: {
				...store.tokens,
				// The user is deactivated right after the challenge is spent.
				consumeToken: async (...args) => {
					const token = await store.tokens.consumeToken(...args);
					const record = await store.users.findUser(token?.userId ?? '');
					if (record !== null) {
						await store.users.updateUser(
							record.id,
							{ active: false, updatedAt: new Date() },
							record.version,
						);
					}
					return token;
				},
			},
		});
		const { user, request } = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		expect(
			await rejection(
				app.auth.patient.changePhone.confirm(
					request,
					issued.challenge,
					issued.code,
				),
			),
		).toMatchObject({ code: 'USER_INACTIVE' });
		expect((await store.users.findUser(user.id))?.fields).not.toHaveProperty(
			'phone',
			NEW_PHONE,
		);
		expect(app.types()).not.toContain('user.phoneChanged');
	});
});
