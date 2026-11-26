import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import type { Duration } from '../../time/duration';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import { authenticate, keyed, owner } from './rotate.fixtures';
import { rotateOwnedKey } from './rotate-owned';
import { updateOwnedKey } from './update-owned';

const rotate = (
	context: Awaited<ReturnType<typeof keyed>>,
	input: { grace?: Duration } = {},
) =>
	context.auth.apiKeys.rotateOwned(
		context.current,
		owner,
		context.made.apiKey.id,
		{
			lifetime: '30d',
			...input,
		},
	);

/** A key store whose `updateApiKey` and `revokeApiKey` the spec makes fail. */
function failing(
	how: {
		update?: 'throw' | 'write-then-throw' | 'other-claim-then-throw';
		revokeOld?: boolean;
		readDown?: boolean;
	} = {},
) {
	const memory = createMemoryApiKeys();
	let claimTried = false;
	const keys: ApiKeyStore = {
		...memory,
		async findApiKey(id) {
			if (how.readDown === true && claimTried) {
				throw new StoreFailure('read down');
			}
			return memory.findApiKey(id);
		},
		async updateApiKey(id, patch) {
			claimTried = true;
			if (how.update === 'throw') throw new StoreFailure('update down');
			if (how.update === 'other-claim-then-throw') {
				await memory.updateApiKey?.(id, {
					...patch,
					replacedBy: 'someone-else',
				});
				throw new StoreFailure('update down');
			}
			const written = await memory.updateApiKey?.(id, patch);
			if (how.update === 'write-then-throw') {
				throw new StoreFailure('answer lost');
			}
			return written ?? null;
		},
		async revokeApiKey(id, at) {
			if (how.revokeOld === true) throw new StoreFailure('revoke down');
			return memory.revokeApiKey(id, at);
		},
	};
	return keys;
}

describe('apiKeys.rotateOwned', () => {
	describe('when the store fails', () => {
		it('revokes the new key and rethrows when the claim of the old key fails, leaving the old key standing', async () => {
			const context = await keyed({ keys: failing({ update: 'throw' }) });
			expect(await rejection(rotate(context, { grace: '1h' }))).toBeInstanceOf(
				StoreFailure,
			);
			const keys = (await context.auth.apiKeys.listOwned(owner)).items;
			expect(keys).toHaveLength(2);
			expect(
				keys.filter((key) => key.revokedAt === null).map((k) => k.id),
			).toEqual([context.made.apiKey.id]);
			expect(await authenticate(context, context.made.token)).not.toBeNull();
		});

		it('rethrows the claim error, and revokes the new key, when the old key cannot be read back', async () => {
			const context = await keyed({
				keys: failing({ update: 'throw', readDown: true }),
			});
			const error = await rejection(rotate(context, { grace: '1h' }));
			expect(error).toBeInstanceOf(StoreFailure);
			expect((error as Error).message).toContain('update down');
			const keys = (await context.auth.apiKeys.listOwned(owner)).items;
			expect(keys.filter((key) => key.revokedAt === null)).toHaveLength(1);
		});

		it('rethrows the claim error, and revokes the new key, when the old key shows another replacement', async () => {
			const context = await keyed({
				keys: failing({ update: 'other-claim-then-throw' }),
			});
			const error = await rejection(rotate(context, { grace: '1h' }));
			expect((error as Error).message).toContain('update down');
			const keys = (await context.auth.apiKeys.listOwned(owner)).items;
			expect(keys.filter((key) => key.revokedAt !== null)).toHaveLength(1);
		});

		it('leaves the old key replaced by a revoked key when the claim landed and the read-back failed too', async () => {
			const context = await keyed({
				keys: failing({ update: 'write-then-throw', readDown: true }),
			});
			await rejection(rotate(context, { grace: '1h' }));
			const keys = (await context.auth.apiKeys.listOwned(owner)).items;
			const old = keys.find((key) => key.id === context.made.apiKey.id);
			const fresh = keys.find((key) => key.id !== context.made.apiKey.id);
			expect(old?.replacedBy).toBe(fresh?.id);
			expect(fresh?.revokedAt).not.toBeNull();
		});

		it('warns, and leaves the new key standing with no token returned, when the revoke of the new key fails too', async () => {
			const context = await keyed({
				keys: failing({ update: 'throw', revokeOld: true }),
			});
			const warnings: { message: string; code: string | undefined }[] = [];
			const emit = process.emitWarning;
			process.emitWarning = ((message: string, options?: { code?: string }) => {
				warnings.push({ message: String(message), code: options?.code });
			}) as typeof process.emitWarning;
			let error: unknown;
			try {
				error = await rejection(rotate(context, { grace: '1h' }));
			} finally {
				process.emitWarning = emit;
			}
			expect(error).toBeInstanceOf(StoreFailure);
			expect((error as Error).message).toContain('update down');
			expect(warnings.map((w) => w.code)).toEqual([
				'JANUS_API_KEY_REVOKE_FAILED',
			]);
			expect(warnings[0]?.message).toContain(
				'a service key could not be revoked',
			);
			const keys = (await context.auth.apiKeys.listOwned(owner)).items;
			expect(keys.filter((key) => key.revokedAt === null)).toHaveLength(2);
		});

		it('keeps the new key when the claim landed but its answer was lost', async () => {
			const context = await keyed({
				keys: failing({ update: 'write-then-throw' }),
			});
			const rotated = await rotate(context, { grace: '1h' });
			expect(rotated.previous).toMatchObject({
				id: context.made.apiKey.id,
				replacedBy: rotated.apiKey.id,
				revokedAt: null,
			});
			expect(await authenticate(context, rotated.token)).not.toBeNull();
			expect(await authenticate(context, context.made.token)).not.toBeNull();
		});

		it('warns, and still answers, when the old key cannot be marked revoked with no grace', async () => {
			const context = await keyed({ keys: failing({ revokeOld: true }) });
			const warnings: { message: string; code: string | undefined }[] = [];
			const emit = process.emitWarning;
			process.emitWarning = ((message: string, options?: { code?: string }) => {
				warnings.push({ message: String(message), code: options?.code });
			}) as typeof process.emitWarning;
			let rotated: Awaited<ReturnType<typeof rotate>>;
			try {
				rotated = await rotate(context);
			} finally {
				process.emitWarning = emit;
			}
			expect(warnings.map((w) => w.code)).toEqual([
				'JANUS_API_KEY_REVOKE_FAILED',
			]);
			// Lapsed by the claim, only unmarked.
			expect(rotated.previous.revokedAt).toBeNull();
			expect(await authenticate(context, context.made.token)).toBeNull();
			expect(await authenticate(context, rotated.token)).not.toBeNull();
		});
	});
});

describe('apiKeys.rotateOwned', () => {
	describe('when they are not wired for it (and for apiKeys.updateOwned)', () => {
		it('throw a TypeError for a store without updateApiKey', async () => {
			const { updateApiKey: _removed, ...rest } = createMemoryApiKeys();
			const keys: ApiKeyStore = rest;
			const context = await keyed({ keys });
			for (const run of [
				() =>
					context.auth.apiKeys.updateOwned(
						context.current,
						owner,
						context.made.apiKey.id,
						{ name: 'x' },
					),
				() => rotate(context),
			]) {
				expect(await rejection(run())).toMatchObject({
					name: 'TypeError',
					message: expect.stringContaining('updateApiKey'),
				});
			}
		});

		it('throw a TypeError without an apiKeys.service block', async () => {
			// The guard comes first and is out of reach of `auth.apiKeys`, which has
			// no such methods without the block: call the flows with no service.
			const none = { service: null } as never;
			const unused = {} as never;
			expect(
				await rejection(
					updateOwnedKey(unused, none, unused, unused, owner, 'x', {
						name: 'x',
					}),
				),
			).toMatchObject({
				name: 'TypeError',
				message: expect.stringContaining('apiKeys.updateOwned'),
			});
			expect(
				await rejection(
					rotateOwnedKey(unused, none, unused, unused, owner, 'x', {
						lifetime: '30d',
					}),
				),
			).toMatchObject({
				name: 'TypeError',
				message: expect.stringContaining('apiKeys.rotateOwned'),
			});
		});
	});
});
