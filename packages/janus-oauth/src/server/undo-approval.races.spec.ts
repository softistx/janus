/** An undo interrupted at each step, and one racing another write. */

import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import { query, refused } from '../../test/flow';
import {
	active,
	consent,
	exchange,
	type UndoEnv,
	undoSetup,
} from './undo-approval.fixtures';

type Method =
	| 'withdrawApproval'
	| 'restoreGrant'
	| 'revokeGrant'
	| 'findGrant'
	| 'insertAccessToken';

/** Runs `hook` once, before the next call of `method`. */
function before(env: UndoEnv, method: Method, hook: () => unknown): void {
	const real = env.store[method] as (...args: never[]) => Promise<never>;
	const patched = async (...args: never[]) => {
		Object.assign(env.store, { [method]: real });
		await hook();
		return real(...args);
	};
	Object.assign(env.store, { [method]: patched });
}

const outage = () => {
	throw new StoreFailure('the store is unreachable', {
		cause: new Error('down'),
	});
};

async function widened() {
	const env = await undoSetup();
	const first = await consent(env, 'read');
	const tokens = await exchange(env, first.code);
	env.clock.advance(1_000);
	const wider = await consent(env, 'read write');
	return { env, first, tokens, wider };
}

const scopesOf = async (env: UndoEnv, grantId: string) =>
	(await env.store.findGrant(grantId))?.scopes;

describe('an undo that fails at a step', () => {
	for (const method of ['withdrawApproval', 'restoreGrant'] as const) {
		it(`throws StoreFailure at ${method}, and a retry restores`, async () => {
			const { env, wider } = await widened();
			before(env, method, outage);
			const error = await refused(
				env.oauth.grants.undoApproval(env.user, wider.receipt),
			);
			expect(error).toBeInstanceOf(StoreFailure);
			expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
				'restored',
			);
			expect(await scopesOf(env, wider.grantId)).toEqual(['read']);
		});
	}

	it('retried after the code expired, revokes a grant it had not restored', async () => {
		const { env, wider } = await widened();
		before(env, 'restoreGrant', outage);
		await refused(env.oauth.grants.undoApproval(env.user, wider.receipt));
		env.clock.advance(3_600_000);
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
	});

	it('sweeps the tokens on a retry when the revocation stopped before it', async () => {
		const env = await undoSetup();
		const { code, receipt } = await consent(env);
		const tokens = await exchange(env, code);
		before(env, 'revokeGrant', outage);
		await refused(env.oauth.grants.undoApproval(env.user, receipt));
		let swept = 0;
		before(env, 'revokeGrant', () => {
			swept += 1;
		});
		expect(await env.oauth.grants.undoApproval(env.user, receipt)).toBe('gone');
		expect(swept).toBe(1);
		expect(await active(env, tokens.access_token)).toBe(false);
	});

	it('tells of the revocation even when the sweep fails', async () => {
		const env = await undoSetup();
		const { receipt, grantId } = await consent(env);
		before(env, 'revokeGrant', outage);
		await refused(env.oauth.grants.undoApproval(env.user, receipt));
		expect(env.seen.at(-1)).toMatchObject({
			type: 'oauth.grant.revoked',
			data: { grantId },
		});
	});

	it('counts the code as lapsed at the instant it expires', async () => {
		const { env, wider } = await widened();
		before(env, 'restoreGrant', outage);
		await refused(env.oauth.grants.undoApproval(env.user, wider.receipt));
		const expiresAt = Date.parse(wider.receipt.expiresAt);
		env.clock.advance(expiresAt - env.clock.now().getTime());
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
	});

	it('answers gone for a grant of another user, and leaves it standing', async () => {
		const { env, wider } = await widened();
		const other = await env.auth.create({
			email: 'grace@example.test',
			name: 'Grace Hopper',
		});
		const { requestId } = await env.oauth.authorize(query());
		const theirs = await env.oauth.approve(other, requestId, {});
		const forged = { ...wider.receipt, grantId: theirs.grantId };
		expect(await env.oauth.grants.undoApproval(env.user, forged)).toBe('gone');
		expect((await env.store.findGrant(theirs.grantId))?.revokedAt).toBeNull();
	});

	it('answers no outcome when the grant cannot be read back', async () => {
		const { env, wider } = await widened();
		await env.oauth.grants.undoApproval(env.user, wider.receipt);
		before(env, 'findGrant', outage);
		const error = await refused(
			env.oauth.grants.undoApproval(env.user, wider.receipt),
		);
		expect(error).toBeInstanceOf(StoreFailure);
	});
});

describe('an undo racing another write', () => {
	it('answers changed when the grant is approved again before the write', async () => {
		const { env, wider } = await widened();
		before(env, 'restoreGrant', async () => {
			env.clock.advance(1_000);
			await consent(env, 'read write');
		});
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'changed',
		);
		expect(await scopesOf(env, wider.grantId)).toEqual(['read', 'write']);
	});

	it('answers gone when the user revokes before the write', async () => {
		const { env, wider } = await widened();
		before(env, 'restoreGrant', () =>
			env.oauth.grants.revoke(env.user, wider.grantId),
		);
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'gone',
		);
		expect(
			(await env.store.findGrant(wider.grantId))?.revokedAt,
		).not.toBeNull();
	});

	it('refuses the tokens of a code exchanged while it runs', async () => {
		const env = await undoSetup();
		const { code, receipt } = await consent(env);
		before(env, 'insertAccessToken', () =>
			env.oauth.grants.undoApproval(env.user, receipt),
		);
		expect(await refused(exchange(env, code))).toMatchObject({
			code: 'invalid_grant',
		});
	});
});
