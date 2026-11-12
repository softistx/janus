import { describe, expect, it } from 'bun:test';
import { unprove } from '../../../test/auth';
import { begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

describe('passkeys.register, when the e-mail stops being proved', () => {
	it('refuses a registration whose options were asked while it was proved, and stores nothing', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		await unprove(context.store, user.id);

		const refused = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect(await context.store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});

	it('deletes the passkey it inserted when the e-mail is unproved meanwhile', async () => {
		const base = createMemoryStores();
		const passkeys = base.passkeys;
		if (passkeys === undefined) throw new Error('expected a passkey store');
		let unproveOnInsert: (() => Promise<void>) | null = null;
		const store: JanusStores = {
			...base,
			passkeys: {
				...passkeys,
				async insertPasskey(record) {
					const held = await passkeys.insertPasskey(record);
					await unproveOnInsert?.();
					return held;
				},
			},
		};
		const context = setup({ store });
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		unproveOnInsert = () => unprove(store, user.id);

		const refused = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect(await store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});
});
