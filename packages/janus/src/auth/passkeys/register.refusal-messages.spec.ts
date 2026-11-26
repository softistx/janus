import { describe, expect, it } from 'bun:test';
import { unprove } from '../../../test/auth';
import { answer, begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import {
	changing,
	OLD_PHONE,
	signedIn,
	withFactor,
} from '../phone/change-phone.fixtures';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

/** A store that runs `after` once a passkey is inserted: the window the re-read closes. */
function afterInsert(base: JanusStores, after: () => Promise<void>) {
	const passkeys = base.passkeys;
	if (passkeys === undefined) throw new Error('expected a passkey store');
	const store: JanusStores = {
		...base,
		passkeys: {
			...passkeys,
			async insertPasskey(record) {
				const held = await passkeys.insertPasskey(record);
				await after();
				return held;
			},
		},
	};
	return store;
}

describe('passkeys.register, the exact refusal of a proof lost during the insert', () => {
	it('says the e-mail stopped being verified, with no remedy to name', async () => {
		const base = createMemoryStores();
		let lose: () => Promise<void> = async () => {};
		const store = afterInsert(base, () => lose());
		const context = setup({ store });
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		lose = () => unprove(store, user.id);

		const refused = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect((refused as Error).message).toBe(
			'passkeys.register: the e-mail stopped being verified while the passkey was registered — nothing was kept',
		);
	});

	it('says the phone number stopped being verified and points to changePhone', async () => {
		const base = createMemoryStores();
		let lose: () => Promise<void> = async () => {};
		const store = afterInsert(base, () => lose());
		const app = changing(store);
		const { user, request } = await signedIn(app, {
			phone: OLD_PHONE,
			proved: true,
		});
		await withFactor(app, user);
		const { challenge } =
			await app.auth.patient.passkeys.registrationOptions(user);
		lose = async () => {
			const record = await store.users.findUser(user.id as never);
			if (record === null) throw new Error('expected the user');
			await store.users.updateUser(
				record.id,
				{ phoneVerifiedAt: null, updatedAt: record.updatedAt },
				record.version,
			);
		};

		const current = await app.auth.authenticate(request);
		if (current === null || current.user.type !== 'patient')
			throw new Error('expected a session');
		const refused = await rejection(
			app.auth.patient.passkeys.register(
				current as Parameters<typeof app.auth.patient.passkeys.register>[0],
				{
					challenge,
					response: answer(challenge, 'cred-1'),
					name: 'Laptop',
				},
			),
		);

		expect(refused).toMatchObject({ code: 'PHONE_CHANGE_NEEDS_PROOF' });
		expect((refused as Error).message).toBe(
			'patient.passkeys.register: the phone number stopped being verified while the passkey was registered — nothing was kept; prove it with changePhone, then register again',
		);
	});
});
