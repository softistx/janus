import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { passkeyRecord } from '../../conformance/fixtures';
import {
	changing,
	NEW_PHONE,
	OLD_PHONE,
	signedIn,
	withFactor,
} from './change-phone.fixtures';

describe('changePhone beside a second factor and passkeys', () => {
	it('proves the new number and keeps the factor, the passkey and the session', async () => {
		const app = changing();
		const { user, request } = await signedIn(app, {
			phone: OLD_PHONE,
			proved: true,
		});
		await withFactor(app, user);
		await app.store.passkeys?.insertPasskey(passkeyRecord({ userId: user.id }));
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(confirmed).toMatchObject({
			phone: NEW_PHONE,
			phoneVerified: true,
			hasSecondFactor: true,
		});
		const [passkey] = await app.auth.patient.passkeys.list(user);
		expect(passkey).toBeDefined();
		expect((await app.auth.authenticate(request))?.user.id).toBe(user.id);
	});

	it('where update refuses the same move, pointing to changePhone', async () => {
		const app = changing();
		const { user } = await signedIn(app, { phone: OLD_PHONE, proved: true });
		await withFactor(app, user);

		expect(
			await rejection(app.auth.patient.update(user, { phone: NEW_PHONE })),
		).toMatchObject({
			code: 'PHONE_CHANGE_NEEDS_PROOF',
			message: expect.stringContaining('changePhone'),
		});
	});
});
