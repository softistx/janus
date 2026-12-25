/** A consent written over a state that changed since it was read, and what a later undo must not give back. */

import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	pollParams,
	upsertDeviceClient,
} from '../../test/device';
import { refused } from '../../test/flow';
import type { OAuthStore } from '../store/types';
import {
	active,
	consent,
	deviceConsent,
	deviceUndoSetup,
	exchange,
	paying,
	payment,
	type UndoEnv,
	undoSetup,
} from './undo-approval.fixtures';

/** Runs `hook` once, just before the next grant write, whichever store method makes it. */
function beforeWrite(store: OAuthStore, hook: () => unknown): void {
	const upsert = store.upsertGrant;
	const restore = store.restoreGrant;
	if (restore === undefined) throw new Error('the store has no restoreGrant');
	const unpatch = () =>
		Object.assign(store, { upsertGrant: upsert, restoreGrant: restore });
	const patched: Partial<OAuthStore> = {
		upsertGrant: async (record) => {
			unpatch();
			await hook();
			return upsert(record);
		},
		restoreGrant: async (left, previous, at) => {
			unpatch();
			await hook();
			return restore(left, previous, at);
		},
	};
	Object.assign(store, patched);
}

const scopesOf = async (env: { store: OAuthStore }, grantId: string) =>
	(await env.store.findGrant(grantId))?.scopes;

const detailed = { authorization_details: JSON.stringify([payment(10)]) };

/** A grant of `read`, then an approval that widens it to `read write`. */
async function widened(env: UndoEnv) {
	const first = await consent(env, 'read');
	env.clock.advance(1_000);
	const wider = await consent(env, 'read write');
	env.clock.advance(1_000);
	return { first, wider };
}

describe('a consent whose standing grant changed before its write', () => {
	it('never gives back the scopes an undo took meanwhile', async () => {
		const env = await undoSetup();
		const { wider } = await widened(env);
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, wider.receipt),
		);
		const late = await consent(env, 'read write');
		expect(await env.oauth.grants.undoApproval(env.user, late.receipt)).toBe(
			'restored',
		);
		expect(await scopesOf(env, late.grantId)).toEqual(['read']);
	});

	it('never writes back a detail an undo took meanwhile', async () => {
		const env = await undoSetup({ resources: paying });
		await consent(env, 'read');
		env.clock.advance(1_000);
		const added = await consent(env, 'read', {}, detailed);
		env.clock.advance(1_000);
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, added.receipt),
		);
		const late = await consent(env, 'read');
		const grant = await env.store.findGrant(late.grantId);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
	});

	it('records no previous state when it cannot write conditionally', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		env.clock.advance(1_000);
		const real = env.store.restoreGrant;
		let tries = 0;
		env.store.restoreGrant = async () => {
			tries += 1;
			return false;
		};
		const wider = await consent(env, 'read write');
		Object.assign(env.store, { restoreGrant: real });
		expect(tries).toBe(3);
		expect(wider.receipt.previous).toBeNull();
		expect(await scopesOf(env, wider.grantId)).toEqual(['read', 'write']);
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
	});
});

describe('a device approval whose standing grant changed before its write', () => {
	async function raced() {
		const env = await deviceUndoSetup();
		await deviceConsent(env, 'read');
		env.clock.advance(1_000);
		const wider = await deviceConsent(env, 'read write');
		env.clock.advance(1_000);
		const started = await env.oauth.authorizeDevice(
			deviceParams({ scope: 'read write' }),
		);
		const poll = () => {
			env.clock.advance(6_000);
			return env.oauth.exchangeDeviceCode(pollParams(started.device_code));
		};
		const approve = () => env.oauth.approveDevice(env.user, started.user_code);
		return { env, wider, poll, approve };
	}

	it('is refused as raced, and its device gets nothing', async () => {
		const { env, wider, poll, approve } = await raced();
		beforeWrite(env.store, () =>
			env.oauth.grants.undoApproval(env.user, wider.receipt),
		);
		expect(await refused(approve())).toMatchObject({
			code: 'invalid_request',
		});
		expect(await scopesOf(env, wider.grantId)).toEqual(['read']);
		expect(await refused(poll())).toMatchObject({ code: 'access_denied' });
	});

	it('revokes the grant when the device was served before the refusal', async () => {
		const { env, wider, poll, approve } = await raced();
		let served = '';
		beforeWrite(env.store, async () => {
			served = (await poll()).access_token;
			await env.oauth.grants.undoApproval(env.user, wider.receipt);
		});
		expect(await refused(approve())).toMatchObject({
			code: 'invalid_request',
		});
		expect(served).not.toBe('');
		expect(await active(env, served)).toBe(false);
		expect(
			(await env.store.findGrant(wider.grantId))?.revokedAt,
		).not.toBeNull();
		expect(env.seen).toContainEqual(
			expect.objectContaining({
				type: 'oauth.grant.revoked',
				data: { grantId: wider.grantId, reason: 'approval.raced' },
			}),
		);
	});
});

describe('an undo whose code was spent, on a grant back at the previous state', () => {
	/** An exchanged approval, over which the previous state was written again. */
	async function rewound() {
		const env = await undoSetup();
		const { wider } = await widened(env);
		const tokens = await exchange(env, wider.code);
		const grant = await env.store.findGrant(wider.grantId);
		const previous = wider.receipt.previous;
		if (grant === null || previous === null) throw new Error('no state');
		await env.store.upsertGrant({
			...grant,
			scopes: [...previous.scopes],
			updatedAt: new Date(previous.updatedAt),
		});
		return { env, wider, tokens };
	}

	it('revokes, so the tokens of the undone approval die', async () => {
		const { env, wider, tokens } = await rewound();
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
		expect(await active(env, tokens.access_token)).toBe(false);
		expect(env.seen.at(-1)).toMatchObject({
			type: 'oauth.grant.revoked',
			data: { grantId: wider.grantId, reason: 'approval.undone' },
		});
	});

	it('tells of the revocation even when the sweep fails', async () => {
		const { env, wider } = await rewound();
		env.store.revokeGrant = async () => {
			throw new Error('down');
		};
		await refused(env.oauth.grants.undoApproval(env.user, wider.receipt));
		expect(env.seen.at(-1)).toMatchObject({ type: 'oauth.grant.revoked' });
	});

	it('keeps no token of a consent raced by the one that read before it', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		env.clock.advance(1_000);
		let early: Awaited<ReturnType<typeof consent>> | undefined;
		let tokens = '';
		beforeWrite(env.store, async () => {
			early = await consent(env, 'read write');
			tokens = (await exchange(env, early.code)).access_token;
			env.clock.advance(1_000);
		});
		const late = await consent(env, 'read write');
		expect(await env.oauth.grants.undoApproval(env.user, late.receipt)).toBe(
			'restored',
		);
		if (early === undefined) throw new Error('the hook did not run');
		expect(await env.oauth.grants.undoApproval(env.user, early.receipt)).toBe(
			'revoked',
		);
		expect(await active(env, tokens)).toBe(false);
	});
});

describe('a consent after a revocation', () => {
	for (const how of ['undone', 'revoked by the user'] as const) {
		it(`brings back no detail of a grant ${how}`, async () => {
			const env = await undoSetup({ resources: paying });
			const made = await consent(env, 'read', {}, detailed);
			if (how === 'undone') {
				await env.oauth.grants.undoApproval(env.user, made.receipt);
			} else {
				await env.oauth.grants.revoke(env.user, made.grantId);
			}
			env.clock.advance(1_000);
			const next = await consent(env, 'read');
			const grant = await env.store.findGrant(next.grantId);
			expect(grant?.authorizationDetails ?? []).toEqual([]);
		});
	}

	it('brings back none over the device flow either', async () => {
		const env = await deviceSetup({ resources: paying });
		await upsertDeviceClient(env.store, env.clock, {
			authorizationDetailsTypes: ['payment'],
		});
		const approve = async (extra: Record<string, string>) => {
			const started = await env.oauth.authorizeDevice(
				deviceParams({ scope: 'read', ...extra }),
			);
			return env.oauth.approveDevice(env.user, started.user_code);
		};
		const made = await approve(detailed);
		await env.oauth.grants.revoke(env.user, made.grantId);
		env.clock.advance(1_000);
		const next = await approve({});
		const grant = await env.store.findGrant(next.grantId);
		expect(grant?.authorizationDetails ?? []).toEqual([]);
	});
});
