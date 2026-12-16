import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	deviceUri,
	pollParams,
} from '../../../test/device';
import { refused, setup } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import type { OAuthError } from '../errors';
import { hashUserCode } from './user-code';

const code = (error: unknown) => (error as OAuthError).code;
describe('device grant: approval order', () => {
	it('a deny that wins the race makes approveDevice throw and leaves the standing grant alone', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const first = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, first.user_code);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(first.device_code),
		);

		const second = await oauth.authorizeDevice(deviceParams());
		const decide = store.decideDeviceAuthorization?.bind(store);
		if (decide === undefined)
			throw new Error('the memory store lacks the capability');
		store.decideDeviceAuthorization = async (...args) => {
			await decide(
				hashUserCode(second.user_code),
				{ status: 'denied' },
				clock.now(),
			);
			return decide(...args);
		};
		expect(
			code(await refused(oauth.approveDevice(user, second.user_code))),
		).toBe('invalid_request');

		expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(true);
	});

	it('a narrowing approval that loses to a deny writes nothing: the standing grant and its tokens are untouched', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const first = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, first.user_code);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(first.device_code),
		);

		const second = await oauth.authorizeDevice(deviceParams({ scope: 'read' }));
		const decide = store.decideDeviceAuthorization?.bind(store);
		if (decide === undefined)
			throw new Error('the memory store lacks the capability');
		store.decideDeviceAuthorization = async (...args) => {
			await decide(
				hashUserCode(second.user_code),
				{ status: 'denied' },
				clock.now(),
			);
			return decide(...args);
		};
		expect(
			code(await refused(oauth.approveDevice(user, second.user_code))),
		).toBe('invalid_request');
		expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(true);
	});

	it('answers invalid_request, not a dangling grant id, when the grant was created under another id', async () => {
		const { oauth, user, store } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		const upsert = store.upsertGrant.bind(store);
		store.upsertGrant = async (grant) =>
			upsert({ ...grant, id: `${grant.id}-other` });
		expect(
			code(await refused(oauth.approveDevice(user, asked.user_code))),
		).toBe('invalid_request');
	});

	it('a narrower re-consent still replaces the standing grant', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const first = await oauth.authorizeDevice(deviceParams());
		const old = await oauth.approveDevice(user, first.user_code);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(first.device_code),
		);

		const second = await oauth.authorizeDevice(deviceParams({ scope: 'read' }));
		const next = await oauth.approveDevice(user, second.user_code);
		expect(next.grantId).not.toBe(old.grantId);
		expect((await store.findGrant(old.grantId))?.revokedAt).not.toBeNull();
		expect((await store.findGrant(next.grantId))?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(false);
		clock.advance(6_000);
		expect(
			(await oauth.exchangeDeviceCode(pollParams(second.device_code))).scope,
		).toBe('read');
	});

	it('a revoke spends a held approval: its poll is access_denied and the re-approval keeps its tokens', async () => {
		const { oauth, user, clock, store } = await deviceSetup();
		const held = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, held.user_code);
		await store.revokeGrant(grantId, clock.now());

		const again = await oauth.authorizeDevice(deviceParams());
		const reapproved = await oauth.approveDevice(user, again.user_code);
		expect(reapproved.grantId).not.toBe(grantId);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(again.device_code),
		);
		clock.advance(6_000);
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(held.device_code))),
			),
		).toBe('access_denied');
		// The spent code revokes nothing: the new grant and its tokens stand.
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
		expect((await store.findGrant(reapproved.grantId))?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(true);
	});
});

describe('device grant: expiry and draws', () => {
	it('an approved record that lapsed before the poll answers expired_token and mints nothing', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, asked.user_code);
		clock.advance(6_000);
		const poll = store.pollDeviceAuthorization?.bind(store);
		if (poll === undefined)
			throw new Error('the memory store lacks the capability');
		store.pollDeviceAuthorization = async (...args) => {
			const answer = await poll(...args);
			if (answer.status !== 'approved') return answer;
			return {
				...answer,
				authorization: { ...answer.authorization, expiresAt: clock.now() },
			};
		};
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
			),
		).toBe('expired_token');
	});

	it('mints a new device code on each draw after a user-code collision', async () => {
		const { oauth, store } = await deviceSetup();
		const seen: string[] = [];
		const insert = store.insertDeviceAuthorization?.bind(store);
		if (insert === undefined)
			throw new Error('the memory store lacks the capability');
		let refusals = 2;
		store.insertDeviceAuthorization = async (record) => {
			seen.push(record.deviceCodeHash);
			if (refusals > 0) {
				refusals -= 1;
				return false;
			}
			return insert(record);
		};
		const asked = await oauth.authorizeDevice(deviceParams());
		expect(seen).toHaveLength(3);
		expect(new Set(seen).size).toBe(3);
		expect(seen.at(-1)).toBe(hashOAuthSecret(asked.device_code));
	});
});

describe('device grant: lifetimes wiring', () => {
	for (const key of ['devicePollInterval', 'deviceCode'] as const) {
		for (const value of [0, '0s'] as const) {
			it(`lifetimes.${key} of ${JSON.stringify(value)} is a TypeError`, () => {
				expect(() =>
					setup({
						deviceAuthorization: { verificationUri: deviceUri },
						lifetimes: { [key]: value },
					}),
				).toThrow(new RegExp(`lifetimes\\.${key}: a duration`));
			});
		}
	}
});
