import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import type { StoreContext } from './context';
import { deviceStore } from './device';

const at = new Date(1_000);
const open = {
	_id: 'hash',
	userCodeHash: 'user',
	clientId: 'client-1',
	resource: 'https://api.example.test',
	scopes: [],
	intervalMs: 5_000,
	lastPolledAt: null,
	status: 'pending',
	createdAt: at,
	expiresAt: new Date(10 * 60_000),
	consumedAt: null,
};

describe('pollDeviceAuthorization', () => {
	it('fails with a StoreFailure when it keeps losing to concurrent polls', async () => {
		// Every conditional write misses, yet the read-back sees an open record.
		const devices = {
			findOneAndUpdate: async () => null,
			findOne: async () => open,
		};
		const store = deviceStore({
			collections: { devices },
			partition: null,
		} as unknown as StoreContext);
		const failure = await store
			.pollDeviceAuthorization('hash', at, {
				clientId: 'client-1',
				resource: null,
			})
			.catch((error: unknown) => error);
		expect(failure).toBeInstanceOf(StoreFailure);
		expect((failure as StoreFailure).cause).toBeInstanceOf(Error);
	});
});
