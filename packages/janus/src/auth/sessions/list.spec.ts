import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, setup } from '../../../test/auth';
import type { SessionRecord } from '../port/types';
import { hashSecret } from '../secrets';

const DAY = 86_400_000;
const bob = { email: 'bob@example.test', name: 'Bob' };

describe('sessions.list', () => {
	it("lists a user's standing sessions with device and last use", async () => {
		const { auth, clock } = setup();
		const here = await auth.signUp({ ...ada, password });
		const there = await auth.signIn(
			{ email: ada.email, password },
			{ deviceLabel: 'Firefox on Linux' },
		);
		if (there.status !== 'signedIn') throw new Error('expected a session');

		const listed = await auth.sessions.list(here.user);

		expect(listed.map((s) => s.id).sort()).toEqual(
			[here.session.id, there.session.id].sort(),
		);
		const mine = listed.find((s) => s.id === there.session.id);
		expect(mine).toMatchObject({
			device: 'Firefox on Linux',
			createdAt: new Date(clock.now()),
			lastUsedAt: new Date(clock.now()),
		});
		expect(
			listed.find((s) => s.id === here.session.id)?.device,
		).toBeUndefined();
		expect(JSON.stringify(listed)).not.toContain('tokenHash');
	});

	it('leaves out revoked and lapsed sessions, and other users', async () => {
		const { auth, clock } = setup();
		const first = await auth.signUp({ ...ada, password });
		await auth.signUp({ ...bob, password });
		const second = await auth.signIn({ email: ada.email, password });
		if (second.status !== 'signedIn') throw new Error('expected a session');
		await auth.sessions.revoke(first.user, second.session.id);
		expect((await auth.sessions.list(first.user)).map((s) => s.id)).toEqual([
			first.session.id,
		]);

		clock.advance(8 * DAY);
		expect(await auth.sessions.list(first.user)).toEqual([]);
	});

	it('updates lastUsedAt when authenticate extends the session', async () => {
		const { auth, clock } = setup();
		const here = await auth.signUp({ ...ada, password });
		clock.advance(2 * DAY);
		await auth.authenticate(bearer(here.token));

		const [listed] = await auth.sessions.list(here.user);
		expect(listed?.lastUsedAt).toEqual(new Date(clock.now()));
	});

	it('answers an empty list for an unknown user', async () => {
		const { auth } = setup();
		expect(await auth.sessions.list({ id: 'nobody' })).toEqual([]);
	});
});

describe('sessions.revoke', () => {
	it("revokes one session of the user, and not the user's others", async () => {
		const { auth } = setup();
		const here = await auth.signUp({ ...ada, password });
		const there = await auth.signIn({ email: ada.email, password });
		if (there.status !== 'signedIn') throw new Error('expected a session');

		expect(await auth.sessions.revoke(here.user, there.session.id)).toBe(true);
		expect(await auth.authenticate(bearer(there.token))).toBeNull();
		expect(await auth.authenticate(bearer(here.token))).not.toBeNull();
	});

	it("answers false for a session that is not the user's, and revokes nothing", async () => {
		const { auth } = setup();
		const a = await auth.signUp({ ...ada, password });
		const b = await auth.signUp({ ...bob, password });

		expect(await auth.sessions.revoke(a.user, b.session.id)).toBe(false);
		expect(await auth.authenticate(bearer(b.token))).not.toBeNull();
		expect(await auth.sessions.revoke(a.user, 'not-an-id')).toBe(false);
	});

	it('answers false for a session already revoked', async () => {
		const { auth } = setup();
		const here = await auth.signUp({ ...ada, password });
		expect(await auth.sessions.revoke(here.user, here.session.id)).toBe(true);
		expect(await auth.sessions.revoke(here.user, here.session.id)).toBe(false);
	});

	it('refuses a deviceLabel that is no string', async () => {
		const { auth } = setup();
		await auth.signUp({ ...ada, password });
		await expect(
			// @ts-expect-error the label is a string, checked again at run time
			auth.signIn({ email: ada.email, password }, { deviceLabel: 42 }),
		).rejects.toThrow('deviceLabel');
	});
});

describe('records without the new fields', () => {
	it('still list, without device or lastUsedAt', async () => {
		const { auth, store } = setup();
		const here = await auth.signUp({ ...ada, password });
		const found = await store.sessions.findSessionByTokenHash(
			hashSecret(here.token),
		);
		if (found === null) throw new Error('expected the session');
		const old: SessionRecord = {
			id: found.id,
			tokenHash: found.tokenHash,
			userId: found.userId,
			authenticatedAt: found.authenticatedAt,
			expiresAt: found.expiresAt,
			revokedAt: null,
			createdAt: found.createdAt,
		};
		await store.sessions.deleteUserSessions(here.user.id);
		await store.sessions.insertSession(old);

		const [listed] = await auth.sessions.list(here.user);
		expect(listed?.id).toBe(old.id);
		expect(listed?.device).toBeUndefined();
		expect(listed?.lastUsedAt).toBeUndefined();
	});
});
