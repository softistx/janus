import { JanusError, StoreFailure } from '@softistx/janus';
import type { SigningKeyStore, SigningKeyStoreMethod } from '../../keys';
import { isOurs, rejects } from '../assert';
import { at } from '../fixtures';
import { keyOf } from './fixtures';
import type { SigningKeyStoreCase } from './types';

/** A store that cannot answer must reject — never `[]`, `false` or a quiet no-op. */
function outage(
	method: SigningKeyStoreMethod,
	call: (store: SigningKeyStore) => Promise<unknown>,
): SigningKeyStoreCase {
	return {
		id: `outage.${method}`,
		group: 'outage',
		name: `${method} rejects when the store cannot answer — never [], false or absent`,
		needs: 'faults',
		async run({ store, faults }) {
			await store.insertKey(keyOf('cur', 'current'));
			await store.insertKey(keyOf('nxt', 'next'));
			await faults?.fail(method);

			const error = await rejects(
				call(store),
				`${method} under an outage should reject`,
			);
			if (
				error instanceof JanusError ||
				(error as { name?: unknown })?.name === 'StoreFailure'
			) {
				isOurs(
					error,
					StoreFailure,
					'StoreFailure',
					`${method} under an outage`,
				);
			}
		},
	};
}

export const signingKeyOutageCases: readonly SigningKeyStoreCase[] = [
	outage('findKeys', (s) => s.findKeys(at(0))),
	outage('findCurrentKey', (s) => s.findCurrentKey(at(0))),
	outage('findPublicKeys', (s) => s.findPublicKeys(at(0))),
	outage('insertKey', (s) => s.insertKey(keyOf('other', 'next'))),
	outage('promote', (s) => s.promote('nxt', at(0), at(3_600_000))),
	outage('retire', (s) => s.retire('cur', at(0), at(3_600_000))),
];
