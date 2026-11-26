import { describe, expect, it } from 'bun:test';
import { rejection } from '../../test/rejection';
import {
	changing,
	NEW_PHONE,
	OLD_PHONE,
	other,
	signedIn,
} from './phone/change-phone.fixtures';

const phoneEvents = (types: () => string[]) =>
	types().filter((type) => type === 'user.phoneChanged');

describe('user.phoneChanged', () => {
	it('is sent by changePhone.confirm, with the number it replaced', async () => {
		const app = changing();
		const { user, request } = await signedIn(app, {
			phone: OLD_PHONE,
			proved: true,
		});
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);
		app.clock.advance(1_000);

		const confirmed = await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		const event = app.events.at(-1);
		expect(event).toEqual({
			id: expect.any(String),
			type: 'user.phoneChanged',
			occurredAt: confirmed.updatedAt,
			userId: user.id,
			userType: 'patient',
			formerPhone: OLD_PHONE,
		});
		expect(Object.isFrozen(event)).toBe(true);
		// The former number only: the new one is read from the user.
		expect(JSON.stringify(app.events)).not.toContain(NEW_PHONE);
	});

	it('names the former number null when the user had none', async () => {
		const app = changing();
		const { user, request } = await signedIn(app);
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		await app.auth.patient.changePhone.confirm(
			request,
			issued.challenge,
			issued.code,
		);

		expect(app.events.at(-1)).toMatchObject({
			type: 'user.phoneChanged',
			formerPhone: null,
		});
	});

	it('is sent by an update that changed the number, and not for one left alone', async () => {
		const app = changing();
		const { user } = await signedIn(app, { phone: OLD_PHONE });

		await app.auth.patient.update(user, { phone: NEW_PHONE });
		await app.auth.patient.update(user, { phone: NEW_PHONE });

		expect(phoneEvents(app.types)).toHaveLength(1);
		expect(app.events.at(-1)).toMatchObject({
			type: 'user.phoneChanged',
			formerPhone: OLD_PHONE,
		});
	});

	it('is not sent when the confirm is refused', async () => {
		const app = changing();
		const { user, request } = await signedIn(app, { phone: OLD_PHONE });
		const issued = await app.auth.patient.changePhone.request(user, NEW_PHONE);

		await rejection(
			app.auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				other(issued.code),
			),
		);

		expect(phoneEvents(app.types)).toEqual([]);
	});

	it('is not sent for a type with no phone', async () => {
		const app = changing();
		const guest = await app.auth.guest.create({ email: 'g@example.test' });

		await app.auth.guest.update(guest, { email: 'h@example.test' });

		expect(phoneEvents(app.types)).toEqual([]);
	});
});
