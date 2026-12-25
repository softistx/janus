/** A narrower consent that inherits details, racing what took them away, and the events it leaves. */

import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	pollParams,
	upsertDeviceClient,
} from '../../test/device';
import { refused } from '../../test/flow';
import type { OAuthEvent } from './events';
import {
	active,
	beforeWrite,
	consent,
	exchange,
	paying,
	payment,
	undoSetup,
} from './undo-approval.fixtures';

const detailed = { authorization_details: JSON.stringify([payment(10)]) };

const revocations = (seen: readonly OAuthEvent[]) =>
	seen.filter((event) => event.type === 'oauth.grant.revoked');

/** A grant of `read write`, then an approval that adds a detail to it. */
async function added() {
	const env = await undoSetup({ resources: paying });
	await consent(env, 'read write');
	env.clock.advance(1_000);
	const made = await consent(env, 'read write', {}, detailed);
	env.clock.advance(1_000);
	const grantOf = async (id: string) => env.store.findGrant(id);
	return { env, made, grantOf };
}

/** The same over the device flow, with a narrower request waiting. */
async function addedByDevice() {
	const seen: OAuthEvent[] = [];
	const env = await deviceSetup({
		resources: paying,
		events: (event) => void seen.push(event),
	});
	await upsertDeviceClient(env.store, env.clock, {
		authorizationDetailsTypes: ['payment'],
	});
	const start = async (extra: Record<string, string>) => {
		const started = await env.oauth.authorizeDevice(deviceParams(extra));
		const approve = () => env.oauth.approveDevice(env.user, started.user_code);
		const poll = () => {
			env.clock.advance(6_000);
			return env.oauth.exchangeDeviceCode(pollParams(started.device_code));
		};
		return { approve, poll };
	};
	await (await start({})).approve();
	env.clock.advance(1_000);
	const made = await (await start(detailed)).approve();
	env.clock.advance(1_000);
	const narrower = await start({ scope: 'read' });
	return { env, seen, made, narrower, start };
}

describe('a narrower consent whose standing grant changed before it closed it', () => {
	it('brings back no detail an undo took meanwhile', async () => {
		const { env, made, grantOf } = await added();
		let outcome = '';
		beforeWrite(env.store, async () => {
			outcome = await env.oauth.grants.undoApproval(env.user, made.receipt);
		});
		const narrower = await consent(env, 'read');
		expect(outcome).toBe('restored');
		const grant = await grantOf(narrower.grantId);
		expect(grant?.scopes).toEqual(['read']);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
		expect(revocations(env.seen)).toEqual([]);
	});

	it('brings back no detail of a grant the user revoked meanwhile', async () => {
		const { env, made, grantOf } = await added();
		beforeWrite(env.store, () =>
			env.oauth.grants.revoke(env.user, made.grantId),
		);
		const narrower = await consent(env, 'read');
		const grant = await grantOf(narrower.grantId);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
		expect(revocations(env.seen)).toHaveLength(1);
	});

	it('leaves the old tokens dead when the sweep fails, and a retry sweeps', async () => {
		const { env, made, grantOf } = await added();
		const tokens = await exchange(env, made.code);
		const sweep = env.store.revokeGrant;
		env.store.revokeGrant = async () => {
			throw new Error('down');
		};
		await refused(consent(env, 'read'));
		Object.assign(env.store, { revokeGrant: sweep });
		expect(await active(env, tokens.access_token)).toBe(false);
		const again = await consent(env, 'read');
		expect(again.grantId).not.toBe(made.grantId);
		expect((await grantOf(again.grantId))?.scopes).toEqual(['read']);
		expect(await active(env, tokens.access_token)).toBe(false);
	});

	for (const how of ['undone', 'revoked by the user'] as const) {
		it(`is refused over the device flow when the grant was ${how}`, async () => {
			const { env, seen, made, narrower } = await addedByDevice();
			beforeWrite(env.store, () =>
				how === 'undone'
					? env.oauth.grants.undoApproval(env.user, made.receipt)
					: env.oauth.grants.revoke(env.user, made.grantId),
			);
			expect(await refused(narrower.approve())).toMatchObject({
				code: 'invalid_request',
			});
			const grant = await env.store.findGrant(made.grantId);
			if (how === 'undone') {
				expect(grant?.authorizationDetails ?? []).toEqual([]);
				expect(grant?.revokedAt).toBeNull();
			} else {
				expect(grant?.revokedAt).not.toBeNull();
			}
			expect(await refused(narrower.poll())).toMatchObject({
				code: 'access_denied',
			});
			expect(revocations(seen)).toHaveLength(how === 'undone' ? 0 : 1);
		});
	}
});

describe('a consent that lost every conditional write', () => {
	for (const [name, scope] of [
		['of the same scopes', 'read write'],
		['narrower', 'read'],
	] as const) {
		it(`inherits no detail and closes the earlier tokens, ${name}`, async () => {
			const { env, made, grantOf } = await added();
			const tokens = await exchange(env, made.code);
			let tries = 0;
			env.store.restoreGrant = async () => {
				tries += 1;
				return false;
			};
			const late = await consent(env, scope);
			expect(tries).toBe(3);
			expect((await grantOf(late.grantId))?.authorizationDetails ?? []).toEqual(
				[],
			);
			expect(await active(env, tokens.access_token)).toBe(false);
			expect(late.receipt.previous).toBeNull();
		});
	}

	it('keeps the details when the store cannot write conditionally', async () => {
		const { env, grantOf } = await added();
		Object.assign(env.store, {
			restoreGrant: undefined,
			withdrawApproval: undefined,
		});
		const late = await consent(env, 'read write');
		expect((await grantOf(late.grantId))?.authorizationDetails).toEqual([
			payment(10),
		]);
	});
});

describe('a device approval refused after the user revoked the grant', () => {
	it('tells of the revocation once, though its device was served', async () => {
		const { env, seen, made, start } = await addedByDevice();
		const late = await start({});
		beforeWrite(env.store, async () => {
			await late.poll();
			await env.oauth.grants.revoke(env.user, made.grantId);
		});
		expect(await refused(late.approve())).toMatchObject({
			code: 'invalid_request',
		});
		expect(revocations(seen)).toMatchObject([{ data: { reason: 'user' } }]);
	});
});
