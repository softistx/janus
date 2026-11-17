import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceUri,
	upsertDeviceClient,
} from '../../../test/device';
import { ada } from '../../../test/flow';
import { detailsSetup, payment, wire } from '../authorization-details.fixtures';

/** A server whose resource declares `payment`, with the device grant on and a device client that opted in to it. */
async function deviceDetails() {
	const env = await detailsSetup({
		deviceAuthorization: { verificationUri: deviceUri },
	});
	await upsertDeviceClient(env.store, env.clock, {
		authorizationDetailsTypes: ['payment'],
	});
	const user = await env.auth.create(ada);
	return { ...env, user };
}

const asked = (...details: readonly object[]) =>
	deviceParams({ authorization_details: wire(...details) });

describe('the device store read-back (decision D13)', () => {
	it('refuses a store that drops the details of a device authorization', async () => {
		const env = await deviceDetails();
		const insert = env.store.insertDeviceAuthorization?.bind(env.store);
		if (insert === undefined) throw new Error('the memory store has no device');
		env.store.insertDeviceAuthorization = (record) => {
			const { authorizationDetails: _dropped, ...rest } = record;
			return insert(rest);
		};
		await expect(env.oauth.authorizeDevice(asked(payment))).rejects.toThrow(
			/^authorizeDevice: the store .* did not keep the authorizationDetails of a device authorization/,
		);
	});

	it('refuses a store that drops the details of the decision', async () => {
		const env = await deviceDetails();
		const asking = await env.oauth.authorizeDevice(asked(payment));
		const decide = env.store.decideDeviceAuthorization?.bind(env.store);
		if (decide === undefined) throw new Error('the memory store has no device');
		env.store.decideDeviceAuthorization = (hash, decision, now) => {
			const { authorizationDetails: _dropped, ...rest } = decision as {
				authorizationDetails?: unknown;
			};
			return decide(hash, rest as typeof decision, now);
		};
		await expect(
			env.oauth.approveDevice(env.user, asking.user_code, {}),
		).rejects.toThrow(
			/^approveDevice: the store .* did not keep the authorizationDetails of a device authorization/,
		);
	});
});
