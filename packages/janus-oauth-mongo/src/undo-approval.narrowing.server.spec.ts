import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../test/server';
import { beforeWrite, detailed, setup } from '../test/undo-server';

/**
 * The server over MongoDB: a narrower consent that inherits details, racing an
 * undo or a revocation that takes them away.
 */
let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

/** A grant of `read write`, then an approval that adds a detail to it. */
async function added(name: string) {
	const env = await setup(server, name);
	await env.consent('read write');
	env.tick();
	const made = await env.consent('read write', detailed);
	env.tick();
	const detailsOf = async (id: string) =>
		(await env.store.findGrant(id))?.authorizationDetails ?? [];
	return { env, made, detailsOf };
}

/** The same over the device flow, with a narrower request waiting. */
async function addedByDevice(name: string) {
	const env = await setup(server, name);
	await (await env.device('read write')).approve();
	env.tick();
	const made = await (await env.device('read write', detailed)).approve();
	env.tick();
	const narrower = await env.device('read');
	return { env, made, narrower };
}

describe('a narrower consent whose standing grant changed before it closed it', () => {
	it('brings back no detail an undo took meanwhile', async () => {
		const { env, made, detailsOf } = await added('narrowingUndone');
		let outcome = '';
		beforeWrite(env.store, async () => {
			outcome = await env.oauth.grants.undoApproval(env.user, made.receipt);
		});
		const narrower = await env.consent('read');

		expect(outcome).toBe('restored');
		expect(await detailsOf(narrower.grantId)).toEqual([]);
	}, 60_000);

	it('brings back no detail of a grant the user revoked meanwhile', async () => {
		const { env, made, detailsOf } = await added('narrowingRevoked');
		beforeWrite(env.store, () =>
			env.oauth.grants.revoke(env.user, made.grantId),
		);
		const narrower = await env.consent('read');

		expect(await detailsOf(narrower.grantId)).toEqual([]);
	}, 60_000);

	it('leaves the old tokens dead when the sweep fails, and a retry sweeps', async () => {
		const { env, made } = await added('narrowingSweepDown');
		const tokens = await env.exchange(made.code);
		const sweep = env.store.revokeGrant;
		env.store.revokeGrant = async () => {
			throw new Error('down');
		};
		const failed = await env.consent('read').catch((error: unknown) => error);
		Object.assign(env.store, { revokeGrant: sweep });

		expect(failed).toBeInstanceOf(Error);
		expect(await env.active(tokens.access_token)).toBe(false);
		const again = await env.consent('read');
		expect(again.grantId).not.toBe(made.grantId);
		expect(await env.active(tokens.access_token)).toBe(false);
	}, 60_000);

	it('is refused over the device flow when the grant was undone', async () => {
		const { env, made, narrower } = await addedByDevice('narrowingDevice');
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, made.receipt),
		);

		expect(
			await narrower.approve().catch((error: unknown) => error),
		).toMatchObject({ code: 'invalid_request' });
		const grant = await env.store.findGrant(made.grantId);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
		expect(grant?.revokedAt).toBeNull();
		expect(
			await narrower.poll().catch((error: unknown) => error),
		).toMatchObject({ code: 'access_denied' });
	}, 60_000);
});

describe('a consent that lost every conditional write', () => {
	it('inherits no detail and closes the earlier tokens', async () => {
		const { env, made, detailsOf } = await added('narrowingLostWrites');
		const tokens = await env.exchange(made.code);
		env.store.restoreGrant = async () => false;
		const late = await env.consent('read write');

		expect(await detailsOf(late.grantId)).toEqual([]);
		expect(await env.active(tokens.access_token)).toBe(false);
	}, 60_000);
});
