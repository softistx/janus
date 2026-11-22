import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { ada, hasher, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { changing, NEW_EMAIL, verifiedAda } from './change-email.fixtures';

const MAX = { email: 'max@example.test', name: 'Max' };

describe('changeEmail.confirm bound to a user', () => {
	it('confirms for the user the token was issued to, given as a user or an id', async () => {
		const context = changing();
		const { auth } = context;
		const user = await verifiedAda(context);
		const sent = await auth.changeEmail.send(user, NEW_EMAIL);

		const changed = await auth.changeEmail.confirm(sent.token, { user });
		expect(changed.email).toBe(NEW_EMAIL);

		const again = await auth.changeEmail.send(user, 'again@example.test');
		const byId = await auth.changeEmail.confirm(again.token, { user: user.id });
		expect(byId.email).toBe('again@example.test');
	});

	it('answers TOKEN_UNKNOWN for another user, spends nothing and writes nothing', async () => {
		const context = changing();
		const { auth, received } = context;
		const owner = await verifiedAda(context);
		const { user: squatter } = await auth.signUp({
			...MAX,
			password,
		});
		const sent = await auth.changeEmail.send(owner, NEW_EMAIL);
		const eventsBefore = received.length;

		const error = await rejection(
			auth.changeEmail.confirm(sent.token, { user: squatter }),
		);
		expect(error).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		const unknown = await rejection(auth.changeEmail.confirm('no-such-token'));
		const same = (e: unknown) =>
			e as { message: string; details?: unknown; code: string };
		expect(same(error).message).toBe(same(unknown).message);
		expect(same(error).details).toEqual(same(unknown).details);
		expect((await auth.get(owner.id)).email).toBe(ada.email);
		expect((await auth.get(squatter.id)).email).toBe(MAX.email);
		expect(received.length).toBe(eventsBefore);

		// Not spent: the rightful owner still confirms.
		const changed = await auth.changeEmail.confirm(sent.token, { user: owner });
		expect(changed.email).toBe(NEW_EMAIL);
	});

	it('answers TOKEN_UNKNOWN for a reference naming no user, never confirming unbound', async () => {
		const context = changing();
		const { auth } = context;
		const user = await verifiedAda(context);
		const sent = await auth.changeEmail.send(user, NEW_EMAIL);

		for (const bad of [
			'',
			JSON.parse('null'),
			JSON.parse('{"id":42}'),
			JSON.parse('{"id":{"$ne":"x"}}'),
		]) {
			expect(
				await rejection(auth.changeEmail.confirm(sent.token, { user: bad })),
			).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		}
		const absent = await rejection(
			auth.changeEmail.confirm(
				sent.token,
				Object.fromEntries([['user', undefined]]),
			),
		);
		expect(absent).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect((await auth.changeEmail.confirm(sent.token, { user })).email).toBe(
			NEW_EMAIL,
		);
	});

	it('still confirms unbound with a literal {} or no options', async () => {
		const context = changing();
		const { auth } = context;
		const user = await verifiedAda(context);
		const sent = await auth.changeEmail.send(user, NEW_EMAIL);
		expect((await auth.changeEmail.confirm(sent.token, {})).email).toBe(
			NEW_EMAIL,
		);
	});

	it('at the root, refuses another user without spending', async () => {
		const Account = z.strictObject({ email: z.email(), name: z.string() });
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
		const { user: adaUser } = await auth.admin.signUp({ ...ada, password });
		const { user: max } = await auth.member.signUp({ ...MAX, password });
		const sent = await auth.admin.changeEmail.send(adaUser, NEW_EMAIL);

		expect(
			await rejection(auth.changeEmail.confirm(sent.token, { user: max })),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });

		const changed = await auth.changeEmail.confirm(sent.token, {
			user: adaUser,
		});
		expect(changed.type).toBe('admin');
		expect(changed.email).toBe(NEW_EMAIL);
	});
});
