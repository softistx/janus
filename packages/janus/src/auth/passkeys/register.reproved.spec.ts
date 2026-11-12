import { describe, expect, it } from 'bun:test';
import { begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

/**
 * The window `assertCanHold` leaves: it saw a proved e-mail, then an `update`
 * moved the e-mail (the user held no passkey yet), a first proof of the new
 * address ran and wiped, and only then the insert happened. The post-insert
 * re-read sees a proved e-mail, but not the one the call checked.
 */
describe('passkeys.register, when the e-mail is moved and proved again before the insert', () => {
	it('withdraws the passkey it inserted', async () => {
		const base = createMemoryStores();
		const passkeys = base.passkeys;
		if (passkeys === undefined) throw new Error('expected a passkey store');
		let moveAndProve: (() => Promise<void>) | null = null;
		const store: JanusStores = {
			...base,
			passkeys: {
				...passkeys,
				async insertPasskey(record) {
					await moveAndProve?.();
					return passkeys.insertPasskey(record);
				},
			},
		};
		const received: UserEvent[] = [];
		const context = setup({
			store,
			events: (event) => void received.push(event),
		});
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		moveAndProve = async () => {
			const stored = await store.users.findUser(user.id as never);
			if (stored === null) throw new Error('expected the user');
			await store.users.updateUser(
				stored.id,
				{
					fields: { ...stored.fields, email: 'moved@example.test' },
					logins: ['moved@example.test'],
					emailVerifiedAt: new Date(stored.updatedAt.getTime() + 1000),
					updatedAt: new Date(stored.updatedAt.getTime() + 1000),
				},
				stored.version,
			);
		};

		const refused = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect(await store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
		expect(received.map((event) => event.type)).not.toContain(
			'user.passkeyAdded',
		);
	});
});
