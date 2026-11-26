import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { passkeyRecord } from '../../conformance/fixtures';
import { changing, NEW_PHONE, signedIn } from './change-phone.fixtures';

describe('the refusals that used to dead-end now name changePhone', () => {
	it('update setting a phone on a user who holds a passkey', async () => {
		const app = changing();
		const { user } = await signedIn(app);
		await app.store.passkeys?.insertPasskey(passkeyRecord({ userId: user.id }));

		expect(
			await rejection(app.auth.patient.update(user, { phone: NEW_PHONE })),
		).toMatchObject({
			code: 'PHONE_CHANGE_NEEDS_PROOF',
			message: expect.stringContaining('changePhone'),
		});
	});

	it('changePhone itself proves it for that user', async () => {
		const app = changing();
		const { user, request } = await signedIn(app);
		await app.store.passkeys?.insertPasskey(passkeyRecord({ userId: user.id }));
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({ phone: NEW_PHONE, phoneVerified: true });
	});
});
