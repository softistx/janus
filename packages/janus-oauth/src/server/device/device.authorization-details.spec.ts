import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	deviceUri,
	pollParams,
	upsertDeviceClient,
} from '../../../test/device';
import { ada, refused, resource } from '../../../test/flow';
import {
	account,
	detailsSetup,
	payment,
	refund,
	wire,
} from '../authorization-details.fixtures';
import { hashUserCode } from './user-code';

/** A server whose resource declares `payment` and `account`, with the device grant on and a device client that opted in to both. */
async function deviceDetails(withTypes = true) {
	const env = await detailsSetup({
		deviceAuthorization: { verificationUri: deviceUri },
	});
	await upsertDeviceClient(env.store, env.clock, {
		...(withTypes ? { authorizationDetailsTypes: ['payment', 'account'] } : {}),
	});
	const user = await env.auth.create(ada);
	return { ...env, user };
}

const asked = (...details: readonly object[]) =>
	deviceParams({ authorization_details: wire(...details) });

describe('the device flow with authorization details (RFC 9396)', () => {
	it('reads them at the device endpoint, stores them and shows them to the verification page', async () => {
		const { oauth, store } = await deviceDetails();
		const auth = await oauth.authorizeDevice(asked(payment, account));
		const view = await oauth.deviceRequest(auth.user_code);
		expect(view?.authorizationDetails).toEqual([payment, account]);
		const record = await store.findDeviceAuthorization?.(
			hashUserCode(auth.user_code),
		);
		expect(record?.authorizationDetails).toEqual([payment, account]);
	});

	it('shows none as [] for a request that asked for none', async () => {
		const { oauth } = await deviceDetails();
		const auth = await oauth.authorizeDevice(deviceParams());
		expect(
			(await oauth.deviceRequest(auth.user_code))?.authorizationDetails,
		).toEqual([]);
	});

	it('allows all of them by default and the token carries them', async () => {
		const { oauth, user, store, clock } = await deviceDetails();
		const auth = await oauth.authorizeDevice(asked(payment, account));
		const { grantId } = await oauth.approveDevice(user, auth.user_code, {});
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			payment,
			account,
		]);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(pollParams(auth.device_code));
		expect(tokens.authorization_details).toEqual([payment, account]);
		expect(
			await oauth.introspect({ token: tokens.access_token }),
		).toMatchObject({ authorization_details: [payment, account] });
	});

	it('allows a consented subset: the token carries only that', async () => {
		const { oauth, user, store, clock } = await deviceDetails();
		const auth = await oauth.authorizeDevice(asked(payment, refund, account));
		const { grantId } = await oauth.approveDevice(user, auth.user_code, {
			authorizationDetails: [account, refund],
		});
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			refund,
			account,
		]);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(pollParams(auth.device_code));
		expect(tokens.authorization_details).toEqual([refund, account]);
	});

	it('refuses more than was asked, and leaves the code pending', async () => {
		const { oauth, user } = await deviceDetails();
		const auth = await oauth.authorizeDevice(asked(payment));
		expect(
			await refused(
				oauth.approveDevice(user, auth.user_code, {
					authorizationDetails: [payment, account],
				}),
			),
		).toMatchObject({ code: 'invalid_authorization_details' });
		expect(await oauth.deviceRequest(auth.user_code)).not.toBeNull();
	});

	it('refuses an empty consent when the request asked for details only', async () => {
		const { oauth, user } = await deviceDetails();
		const auth = await oauth.authorizeDevice(
			deviceParams({ scope: undefined, authorization_details: wire(payment) }),
		);
		expect(
			await refused(
				oauth.approveDevice(user, auth.user_code, { authorizationDetails: [] }),
			),
		).toMatchObject({ code: 'invalid_scope' });
	});

	it('serves a request for details alone, with no scope', async () => {
		const { oauth, user, clock } = await deviceDetails();
		const auth = await oauth.authorizeDevice(
			deviceParams({ scope: undefined, authorization_details: wire(payment) }),
		);
		await oauth.approveDevice(user, auth.user_code, {});
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(pollParams(auth.device_code));
		expect(tokens.authorization_details).toEqual([payment]);
	});

	it('takes up to 8 KiB and refuses more, naming the size and never the value', async () => {
		const { oauth } = await deviceDetails();
		const huge = { ...payment, note: 'x'.repeat(9000) };
		expect(await refused(oauth.authorizeDevice(asked(huge)))).toMatchObject({
			code: 'invalid_authorization_details',
			message: 'authorization_details is longer than 8192 bytes',
		});
		const big = { ...payment, note: 'x'.repeat(5000) };
		// Past the 4 KiB of /authorize: it fails the strict schema, not the length.
		expect(await refused(oauth.authorizeDevice(asked(big)))).toMatchObject({
			message: expect.stringContaining('does not match its type'),
		});
	});

	it('refuses an unknown type and a client that never opted in to it', async () => {
		const { oauth } = await deviceDetails();
		expect(
			await refused(oauth.authorizeDevice(asked({ type: 'transfer' }))),
		).toMatchObject({ code: 'invalid_authorization_details' });
		const plain = await deviceDetails(false);
		expect(
			await refused(plain.oauth.authorizeDevice(asked(payment))),
		).toMatchObject({ code: 'invalid_authorization_details' });
	});

	it('a re-approval for other details replaces the standing ones and revokes its tokens', async () => {
		const { oauth, user, store, clock } = await deviceDetails();
		const first = await oauth.authorizeDevice(asked(payment, account));
		const { grantId } = await oauth.approveDevice(user, first.user_code, {});
		clock.advance(6_000);
		const old = await oauth.exchangeDeviceCode(pollParams(first.device_code));
		const second = await oauth.authorizeDevice(asked(payment));
		await oauth.approveDevice(user, second.user_code, {});
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			payment,
		]);
		expect((await oauth.introspect({ token: old.access_token }))?.active).toBe(
			false,
		);
	});

	it('refuses a store that drops the details of a device authorization', async () => {
		const env = await deviceDetails();
		const insert = env.store.insertDeviceAuthorization?.bind(env.store);
		if (insert === undefined) throw new Error('the memory store has no device');
		env.store.insertDeviceAuthorization = (record) => {
			const { authorizationDetails: _dropped, ...rest } = record;
			return insert(rest);
		};
		await expect(env.oauth.authorizeDevice(asked(payment))).rejects.toThrow(
			/did not keep the authorizationDetails of a device authorization/,
		);
	});
});

describe('a device approval over a standing grant that holds authorization details', () => {
	it('keeps the standing details and spares the tokens when the request asked for none', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const now = clock.now();
		await store.upsertGrant({
			id: 'grant-with-details',
			userId: user.id,
			clientId: 'device-1',
			resource,
			scopes: ['read', 'write'],
			authorizationDetails: [payment],
			createdAt: now,
			updatedAt: now,
			revokedAt: null,
		});
		const first = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, first.user_code);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(first.device_code),
		);

		const again = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, again.user_code);

		expect(grantId).toBe('grant-with-details');
		const grant = await store.findGrant(grantId);
		expect(grant?.authorizationDetails).toEqual([payment]);
		expect(grant?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(true);
	});

	it('takes { scopes: [] } alone as no scope: the token carries the details only', async () => {
		const { oauth, user, clock } = await deviceDetails();
		const auth = await oauth.authorizeDevice(
			deviceParams({ scope: undefined, authorization_details: wire(payment) }),
		);
		await oauth.approveDevice(user, auth.user_code, { scopes: [] });
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(pollParams(auth.device_code));
		expect(tokens.authorization_details).toEqual([payment]);
	});

	it('keeps the standing details when the request asked for none and the approval passes []', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const now = clock.now();
		await store.upsertGrant({
			id: 'grant-with-details',
			userId: user.id,
			clientId: 'device-1',
			resource,
			scopes: ['read', 'write'],
			authorizationDetails: [payment],
			createdAt: now,
			updatedAt: now,
			revokedAt: null,
		});
		const again = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, again.user_code, {
			authorizationDetails: [],
		});
		const grant = await store.findGrant(grantId);
		expect(grant?.authorizationDetails).toEqual([payment]);
		expect(grant?.revokedAt).toBeNull();
	});
});
