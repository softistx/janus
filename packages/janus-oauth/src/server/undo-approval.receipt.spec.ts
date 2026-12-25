import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { createMemoryOAuthStore } from '../store/memory';
import {
	consent,
	deviceConsent,
	deviceUndoSetup,
	exchange,
	undoSetup,
} from './undo-approval.fixtures';

describe('the approval receipt', () => {
	it('names the approval by the code hash, in plain JSON', async () => {
		const env = await undoSetup();
		const { grantId, code, receipt } = await consent(env);
		expect(receipt).toEqual({
			userId: env.user.id,
			grantId,
			clientId: 'client-1',
			resource: receipt.resource,
			by: { codeHash: hashOAuthSecret(code) },
			expiresAt: new Date(env.clock.now().getTime() + 60_000).toISOString(),
			left: {
				scopes: ['read', 'write'],
				updatedAt: env.clock.now().toISOString(),
			},
			previous: null,
		});
		expect(JSON.stringify(receipt)).not.toContain(code);
	});

	it('names a device approval by the device code hash', async () => {
		const env = await deviceUndoSetup();
		await deviceConsent(env, 'read');
		const wider = await deviceConsent(env);
		expect(wider.receipt.by).toEqual({
			deviceCodeHash: hashOAuthSecret(wider.deviceCode),
		});
		expect(wider.receipt.previous).toMatchObject({ scopes: ['read'] });
		expect(JSON.stringify(wider.receipt)).not.toContain(wider.deviceCode);
	});

	it('still works after a JSON round trip', async () => {
		const env = await undoSetup();
		await consent(env, 'read');
		const wider = await consent(env, 'read write');
		const stored = JSON.parse(JSON.stringify(wider.receipt));
		expect(await env.oauth.grants.undoApproval(env.user, stored)).toBe(
			'restored',
		);
	});
});

const state = { scopes: ['read'], updatedAt: '2026-11-03T00:00:00.000Z' };

describe('a receipt that is refused before any write', () => {
	const broken: ReadonlyArray<readonly [string, object]> = [
		['wider scopes', { previous: { ...state, scopes: ['read', 'admin'] } }],
		[
			'added details',
			{ previous: { ...state, authorizationDetails: [{ type: 'payment' }] } },
		],
		[
			'another bound object',
			{ previous: { ...state, bound: { type: 'workspace', id: 'w9' } } },
		],
		['no user', { userId: undefined }],
		['no grant', { grantId: '' }],
		['a bad date', { expiresAt: 'tomorrow' }],
		['a numeric date', { expiresAt: 0 }],
		['no reference', { by: {} }],
		['a raw code', { by: { codeHash: 'not-a-hash' } }],
		[
			'two references',
			{ by: { codeHash: 'a'.repeat(64), deviceCodeHash: 'b'.repeat(64) } },
		],
		['an uppercase hash', { by: { codeHash: 'A'.repeat(64) } }],
		['a short hash', { by: { codeHash: 'a'.repeat(63) } }],
		['a date in another ISO 8601 form', { expiresAt: '2026-11-03T00:00:00Z' }],
		['a scope given twice', { left: { ...state, scopes: ['read', 'read'] } }],
		['no left state', { left: null }],
		['scopes that are no list', { left: { ...state, scopes: 'read' } }],
		['a missing previous', { previous: undefined }],
		[
			'details that are no list',
			{ left: { ...state, authorizationDetails: {} } },
		],
		[
			'details that are not JSON',
			{
				left: {
					...state,
					authorizationDetails: [{ type: 'payment', amount: Number.NaN }],
				},
			},
		],
		[
			'a half bound object',
			{ left: { ...state, bound: { type: 'workspace' } } },
		],
	];
	for (const [name, change] of broken) {
		it(`is a TypeError: ${name}`, async () => {
			const env = await undoSetup();
			const { grantId, code, receipt } = await consent(env);
			const forged = { ...receipt, ...change } as typeof receipt;
			const error = await refused(
				env.oauth.grants.undoApproval(env.user, forged),
			);
			expect(error).toBeInstanceOf(TypeError);
			// The server's own refusal, before any store call.
			expect(String(error)).toMatch(/undoApproval:|authorization detail/);
			expect((await env.store.findGrant(grantId))?.revokedAt).toBeNull();
			await exchange(env, code);
		});
	}

	it('is a TypeError for no receipt at all', async () => {
		const env = await undoSetup();
		const error = await refused(
			env.oauth.grants.undoApproval(env.user, JSON.parse('null')),
		);
		expect(error).toBeInstanceOf(TypeError);
	});
});

describe('a store without the undo capability', () => {
	it('approves as before, and refuses the undo by naming the method', async () => {
		const { withdrawApproval, restoreGrant, ...store } =
			createMemoryOAuthStore();
		const env = await undoSetup({ store });
		await store.upsertClient({
			id: 'client-1',
			name: 'Example client',
			redirectUris: ['https://client.example.test/callback'],
			source: 'registered',
			createdAt: env.clock.now(),
			expiresAt: null,
		});
		const { code, receipt } = await consent(env);
		const error = await refused(
			env.oauth.grants.undoApproval(env.user, receipt),
		);
		expect(error).toBeInstanceOf(TypeError);
		expect(String(error)).toContain('withdrawApproval');
		await exchange(env, code);
	});

	it('is refused at wiring when it has only half of it', () => {
		const { restoreGrant, ...store } = createMemoryOAuthStore();
		expect(() => setup({ store })).toThrow(TypeError);
	});
});
