import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { hasher } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const Account = z.strictObject({ email: z.email(), name: z.string() });
const ADA = {
	email: 'ada@example.test',
	name: 'Ada',
	password: 'a long password',
};
const MAX = {
	email: 'max@example.test',
	name: 'Max',
	password: 'a long password',
};

function setup() {
	const received: UserEvent[] = [];
	const auth = janus({
		users: {
			admin: { schema: Account, password: { login: 'email' } },
			member: { schema: Account, password: { login: 'email' } },
		},
		store: createMemoryStores(),
		hasher,
		clock: fixedClock(Date.UTC(2026, 8, 26)),
		events: (event) => void received.push(event),
	});
	return { auth, received };
}

describe('verifyEmail.confirm bound to a user', () => {
	it('confirms for the user the token was issued to, given as a user or an id', async () => {
		const { auth } = setup();
		const { user } = await auth.admin.signUp(ADA);
		const sent = await auth.admin.verifyEmail.send(user);

		const verified = await auth.admin.verifyEmail.confirm(sent.token, {
			user,
		});
		expect(verified.emailVerified).toBe(true);

		const again = await auth.admin.verifyEmail.send(user);
		const byId = await auth.admin.verifyEmail.confirm(again.token, {
			user: user.id,
		});
		expect(byId.id).toBe(user.id);
	});

	it('answers TOKEN_UNKNOWN for another user, spends nothing and writes nothing', async () => {
		const { auth, received } = setup();
		const { user: ada } = await auth.admin.signUp(ADA);
		const { user: squatter } = await auth.admin.signUp({
			...MAX,
			email: 'squatter@example.test',
		});
		const sent = await auth.admin.verifyEmail.send(ada);
		const eventsBefore = received.length;

		const error = await rejection(
			auth.admin.verifyEmail.confirm(sent.token, { user: squatter }),
		);
		expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		const unknown = await rejection(
			auth.admin.verifyEmail.confirm('no-such-token'),
		);
		const same = (e: unknown) =>
			e as { message: string; details?: unknown; code: string };
		expect(same(error).message).toBe(same(unknown).message);
		expect(same(error).details).toEqual(same(unknown).details);
		expect((await auth.admin.get(ada.id)).emailVerified).toBe(false);
		expect((await auth.admin.get(squatter.id)).emailVerified).toBe(false);
		expect(received.length).toBe(eventsBefore);

		const verified = await auth.admin.verifyEmail.confirm(sent.token, {
			user: ada,
		});
		expect(verified.emailVerified).toBe(true);
	});

	it('answers TOKEN_UNKNOWN for a reference naming no user', async () => {
		const { auth } = setup();
		const { user } = await auth.admin.signUp(ADA);
		const sent = await auth.admin.verifyEmail.send(user);

		const error = await rejection(
			auth.admin.verifyEmail.confirm(sent.token, { user: '' }),
		);
		expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(
			(await auth.admin.verifyEmail.confirm(sent.token)).emailVerified,
		).toBe(true);
	});

	it('at the root, refuses another user and another type without spending', async () => {
		const { auth } = setup();
		const { user: ada } = await auth.admin.signUp(ADA);
		const { user: max } = await auth.member.signUp(MAX);
		const sent = await auth.admin.verifyEmail.send(ada);

		const error = await rejection(
			auth.verifyEmail.confirm(sent.token, { user: max }),
		);
		expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });

		const verified = await auth.verifyEmail.confirm(sent.token, { user: ada });
		expect(verified.type).toBe('admin');
		expect(verified.emailVerified).toBe(true);
	});

	it('combines with firstProof', async () => {
		const { auth } = setup();
		const { user } = await auth.admin.signUp(ADA);
		const { user: other } = await auth.admin.signUp({
			...MAX,
			email: 'other@example.test',
		});
		const sent = await auth.admin.verifyEmail.send(user);

		const refused = await rejection(
			auth.admin.verifyEmail.confirm(sent.token, {
				user: other,
				firstProof: true,
			}),
		);
		expect(refused).toMatchObject({ code: 'TOKEN_UNKNOWN' });

		expect(
			(await auth.admin.signIn({ email: ADA.email, password: ADA.password }))
				.status,
		).toBe('signedIn');

		const verified = await auth.admin.verifyEmail.confirm(sent.token, {
			user,
			firstProof: true,
		});
		expect(verified.emailVerified).toBe(true);
	});

	it('refuses a user that is not a usable reference, and spends nothing', async () => {
		const { auth } = setup();
		const { user } = await auth.admin.signUp(ADA);
		const sent = await auth.admin.verifyEmail.send(user);

		for (const bad of [
			JSON.parse('null'),
			JSON.parse('{"id":42}'),
			JSON.parse('{"id":{"$ne":"x"}}'),
			JSON.parse('7'),
		]) {
			const error = await rejection(
				auth.admin.verifyEmail.confirm(sent.token, { user: bad }),
			);
			expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		}
		// A `user` key that holds nothing never falls back to an unbound confirm.
		const absent = await rejection(
			auth.admin.verifyEmail.confirm(
				sent.token,
				Object.fromEntries([['user', undefined]]),
			),
		);
		expect(absent).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(
			(await auth.admin.verifyEmail.confirm(sent.token, { user }))
				.emailVerified,
		).toBe(true);
	});

	it('still confirms unbound with a literal {}', async () => {
		const { auth } = setup();
		const { user } = await auth.admin.signUp(ADA);
		const sent = await auth.admin.verifyEmail.send(user);

		expect(
			(await auth.admin.verifyEmail.confirm(sent.token, {})).emailVerified,
		).toBe(true);
	});
});
