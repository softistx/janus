import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import { MINUTE, setup, signedIn } from './api-keys.fixtures';

const lifetime = '30d';

/** A key store whose hooks the spec drives around the insert and the count. */
function hooked() {
	const memory = createMemoryApiKeys();
	const hooks: {
		beforeInsert?: (() => Promise<void>) | undefined;
		failListAt?: number;
		lists: number;
	} = { lists: 0 };
	const keys: ApiKeyStore = {
		...memory,
		async insertApiKey(record) {
			await hooks.beforeInsert?.();
			return memory.insertApiKey(record);
		},
		async listUserApiKeys(...args) {
			hooks.lists += 1;
			if (hooks.lists === hooks.failListAt) throw new StoreFailure('down');
			return memory.listUserApiKeys(...args);
		},
	};
	return { keys, hooks };
}

describe('apiKeys.create, once the key is stored', () => {
	it('revokes the key when a reset landed since the user was read', async () => {
		const { keys, hooks } = hooked();
		const context = setup({ keys });
		const { current, user } = await signedIn(context);
		const link = await context.auth.resetPassword.request(ada.email);
		hooks.beforeInsert = async () => {
			hooks.beforeInsert = undefined;
			context.clock.advance(MINUTE);
			await context.auth.resetPassword.confirm(
				link?.token ?? '',
				'brand new password',
			);
		};

		const refusal = await rejection(
			context.auth.apiKeys.create(current, { name: 'a', lifetime }),
		);

		expect(refusal).toMatchObject({ code: 'STEP_UP_REQUIRED' });
		const { items } = await context.auth.apiKeys.list(user);
		expect(items.map((key) => key.revokedAt !== null)).toEqual([true]);
	});

	it('revokes the key when counting it fails, and rethrows', async () => {
		const { keys, hooks } = hooked();
		const context = setup({ keys });
		const { current, user } = await signedIn(context);
		// The first count (before the insert) answers; the second fails.
		hooks.failListAt = 2;

		const refusal = await rejection(
			context.auth.apiKeys.create(current, { name: 'a', lifetime }),
		);

		expect(refusal).toBeInstanceOf(StoreFailure);
		const { items } = await context.auth.apiKeys.list(user);
		expect(items.map((key) => key.revokedAt !== null)).toEqual([true]);
	});
});
