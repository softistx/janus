import { describe, expect, it } from 'bun:test';
import { refreshOf, refused } from '../../test/flow';
import {
	active,
	consent,
	deviceConsent,
	deviceUndoSetup,
	exchange,
	paying,
	payment,
	undoSetup,
} from './undo-approval.fixtures';

const workspace = { type: 'workspace', id: 'w1' };

describe('undoing an approval that created the grant', () => {
	it('revokes the grant and its code is exchanged no more', async () => {
		const env = await undoSetup();
		const { grantId, code, receipt } = await consent(env);
		expect(await env.oauth.grants.undoApproval(env.user, receipt)).toBe(
			'revoked',
		);
		expect((await env.store.findGrant(grantId))?.revokedAt).not.toBeNull();
		expect(await refused(exchange(env, code))).toMatchObject({
			code: 'invalid_grant',
		});
	});

	it('revokes the tokens when the code was already exchanged', async () => {
		const env = await undoSetup();
		const { code, receipt } = await consent(env);
		const tokens = await exchange(env, code);
		expect(await env.oauth.grants.undoApproval(env.user, receipt)).toBe(
			'revoked',
		);
		expect(await active(env, tokens.access_token)).toBe(false);
	});

	it('answers gone for a grant the user revoked meanwhile', async () => {
		const env = await undoSetup();
		const { grantId, receipt } = await consent(env);
		await env.oauth.grants.revoke(env.user, grantId);
		env.seen.length = 0;
		expect(await env.oauth.grants.undoApproval(env.user, receipt)).toBe('gone');
		expect(env.seen).toEqual([]);
	});
});

describe('undoing an approval that widened the grant', () => {
	it('restores the earlier state, and earlier tokens still work', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read');
		const tokens = await exchange(env, first.code);
		const before = await env.store.findGrant(first.grantId);
		env.clock.advance(1_000);
		const wider = await consent(env, 'read write');
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
		expect(await env.store.findGrant(first.grantId)).toEqual(before);
		expect(await active(env, tokens.access_token)).toBe(true);
		await env.oauth.exchangeRefreshToken({
			grant_type: 'refresh_token',
			refresh_token: refreshOf(tokens),
			client_id: 'client-1',
		});
		expect(await refused(exchange(env, wider.code))).toMatchObject({
			code: 'invalid_grant',
		});
	});

	it('removes the details the approval added', async () => {
		const env = await undoSetup({ resources: paying });
		const details = (amount: number[]) => ({
			authorization_details: JSON.stringify(amount.map(payment)),
		});
		const first = await consent(env, 'read', {}, details([1]));
		const wider = await consent(env, 'read', {}, details([1, 2]));
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
		expect(
			(await env.store.findGrant(first.grantId))?.authorizationDetails,
		).toEqual([payment(1)]);
	});

	it('keeps the bound object of the earlier state', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read', { bound: workspace });
		const wider = await consent(env, 'read write', { bound: workspace });
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
		expect(await env.store.findGrant(first.grantId)).toMatchObject({
			scopes: ['read'],
			bound: workspace,
			revokedAt: null,
		});
	});

	it('revokes when the code was spent: its tokens are not told apart', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		const wider = await consent(env, 'read write');
		const tokens = await exchange(env, wider.code);
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
		expect(await active(env, tokens.access_token)).toBe(false);
	});

	it('revokes when the code is gone at or after its expiry', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		const wider = await consent(env, 'read write');
		env.clock.advance(3_600_000);
		await env.store.deleteExpiredOAuthRecords?.(env.clock.now());
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
	});

	it('restores an expired code that is still there: it was never spent', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		const wider = await consent(env, 'read write');
		env.clock.advance(3_600_000);
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
	});
});

describe('undoing after other consents', () => {
	it('leaves a wider approval in place and withdraws its own code', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read');
		env.clock.advance(1_000);
		await consent(env, 'read write');
		expect(await env.oauth.grants.undoApproval(env.user, first.receipt)).toBe(
			'changed',
		);
		expect(await env.store.findGrant(first.grantId)).toMatchObject({
			scopes: ['read', 'write'],
			revokedAt: null,
		});
		expect(await refused(exchange(env, first.code))).toMatchObject({
			code: 'invalid_grant',
		});
	});

	it('leaves a narrower approval, which has a grant of its own', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read write');
		const narrower = await consent(env, 'read');
		expect(narrower.receipt.previous).toBeNull();
		expect(await env.oauth.grants.undoApproval(env.user, first.receipt)).toBe(
			'gone',
		);
		expect(await env.store.findGrant(narrower.grantId)).toMatchObject({
			revokedAt: null,
		});
		expect(
			await env.oauth.grants.undoApproval(env.user, narrower.receipt),
		).toBe('revoked');
	});

	it('leaves a rebound grant and revokes the rebinding when undone', async () => {
		const env = await undoSetup();
		await consent(env, 'read', { bound: workspace });
		const rebound = await consent(env, 'read', {
			bound: { type: 'workspace', id: 'w2' },
		});
		expect(rebound.receipt.previous).toBeNull();
		expect(await env.oauth.grants.undoApproval(env.user, rebound.receipt)).toBe(
			'revoked',
		);
	});

	it('undoes stacked approvals newest first', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read');
		env.clock.advance(1_000);
		const second = await consent(env, 'read write');
		const undo = env.oauth.grants.undoApproval;
		expect(await undo(env.user, second.receipt)).toBe('restored');
		expect(await undo(env.user, first.receipt)).toBe('revoked');
	});

	it('undone oldest first, the newer undo restores the older state', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read');
		env.clock.advance(1_000);
		const second = await consent(env, 'read write');
		const undo = env.oauth.grants.undoApproval;
		expect(await undo(env.user, first.receipt)).toBe('changed');
		expect(await undo(env.user, second.receipt)).toBe('restored');
		expect(await env.store.findGrant(first.grantId)).toMatchObject({
			scopes: ['read'],
		});
	});

	it('answers the same a second time, with no second event', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		const wider = await consent(env, 'read write');
		await env.oauth.grants.undoApproval(env.user, wider.receipt);
		env.seen.length = 0;
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
		expect(env.seen).toEqual([]);
	});

	it('writes nothing for another user', async () => {
		const env = await undoSetup();
		const { grantId, code, receipt } = await consent(env);
		expect(
			await env.oauth.grants.undoApproval({ id: 'someone-else' }, receipt),
		).toBe('gone');
		expect((await env.store.findGrant(grantId))?.revokedAt).toBeNull();
		await exchange(env, code);
	});
});

describe('undoing a device approval', () => {
	it('revokes a new grant and the pending poll is denied', async () => {
		const env = await deviceUndoSetup();
		const device = await deviceConsent(env);
		expect(await env.oauth.grants.undoApproval(env.user, device.receipt)).toBe(
			'revoked',
		);
		expect(await refused(device.poll())).toMatchObject({
			code: 'access_denied',
		});
	});

	it('restores a widened grant and the pending poll is denied', async () => {
		const env = await deviceUndoSetup();
		const first = await deviceConsent(env, 'read');
		const tokens = await first.poll();
		const wider = await deviceConsent(env, 'read write');
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'restored',
		);
		expect(await active(env, tokens.access_token)).toBe(true);
		expect(await refused(wider.poll())).toMatchObject({
			code: 'access_denied',
		});
	});

	it('revokes once the device has its tokens', async () => {
		const env = await deviceUndoSetup();
		await deviceConsent(env, 'read');
		const wider = await deviceConsent(env, 'read write');
		const tokens = await wider.poll();
		expect(await env.oauth.grants.undoApproval(env.user, wider.receipt)).toBe(
			'revoked',
		);
		expect(await active(env, tokens.access_token)).toBe(false);
	});
});

describe('the events of an undo', () => {
	it('names a restore', async () => {
		const env = await undoSetup();
		const first = await consent(env, 'read');
		const wider = await consent(env, 'read write');
		env.seen.length = 0;
		await env.oauth.grants.undoApproval(env.user, wider.receipt);
		expect(env.seen).toHaveLength(1);
		expect(env.seen[0]).toMatchObject({
			type: 'oauth.grant.restored',
			clientId: 'client-1',
			userId: env.user.id,
			data: {
				grantId: first.grantId,
				resource: first.receipt.resource,
				scopes: ['read'],
				reason: 'approval.undone',
			},
		});
	});

	it('names a revocation, with no code in it', async () => {
		const env = await undoSetup();
		const { grantId, code, receipt } = await consent(env);
		env.seen.length = 0;
		await env.oauth.grants.undoApproval(env.user, receipt);
		expect(env.seen).toHaveLength(1);
		expect(env.seen[0]).toMatchObject({
			type: 'oauth.grant.revoked',
			clientId: 'client-1',
			userId: env.user.id,
			data: { grantId, reason: 'approval.undone' },
		});
		expect(JSON.stringify(env.seen)).not.toContain(code);
	});
});
