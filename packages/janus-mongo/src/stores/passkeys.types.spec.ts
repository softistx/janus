import { describe, expect, it } from 'bun:test';
import type { PasskeyStore } from '@softistx/janus';
import type { createMongoStores } from './index';

/** Takes the slot as a parameter, so no assignment narrows its type. */
function needsPasskeyStore(store: PasskeyStore): PasskeyStore {
	return store;
}

describe('createMongoStores() type', () => {
	it('has the passkeys slot, not optional', () => {
		const use = (stores: ReturnType<typeof createMongoStores>) =>
			// Fails to typecheck when the slot is optional (`PasskeyStore | undefined`).
			needsPasskeyStore(stores.passkeys);
		expect(use).toBeInstanceOf(Function);
	});
});
