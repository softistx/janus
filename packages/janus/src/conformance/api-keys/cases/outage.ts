import type { ApiKeyRecord, ApiKeyStore } from '../../../auth/port/types';
import { JanusError, StoreFailure } from '../../../errors/janus-error';
import { equal, isOurs, ok, rejects } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase, ApiKeyMethod } from '../types';

const seeded = apiKey({
	id: '00000000-0000-7000-8000-000000000001',
}) as ApiKeyRecord & {
	readonly userId: string;
};
const boundTo = { type: 'workspace', id: 'w1' } as const;
/** The seed of a `bound` case: only a store with the capability is handed a bound key. */
const seededBound = { ...seeded, bound: boundTo };
const when = new Date('2026-09-01T00:00:00.000Z');

/**
 * For each method, a store that cannot answer must **reject** — never
 * `null`, `false`, `0` or an empty page. A key store that answers `null` for
 * an outage tells every holder of a valid key that it does not exist; one that
 * answers `true` or resolves a revocation it did not make leaves a stolen key
 * standing.
 */
function outage(
	method: ApiKeyMethod,
	call: (store: ApiKeyStore) => Promise<unknown>,
	after?: (store: ApiKeyStore) => Promise<void>,
	capability?: 'bound' | 'userBound' | 'expiryNotice' | 'update',
): ApiKeyCase {
	const seed =
		capability === 'bound' ||
		capability === 'userBound' ||
		capability === 'update'
			? seededBound
			: seeded;
	return {
		id: `outage.${method}`,
		group: 'outage',
		name: `apiKeys.${method} rejects when the store cannot answer — never null, false, 0 or an empty page`,
		needs: capability === undefined ? 'faults' : ['faults', capability],
		async run({ store, faults }) {
			await store.insertApiKey(seed);
			await faults?.fail(method);

			const error = await rejects(
				call(store),
				`apiKeys.${method} under an outage should reject`,
			);
			if (
				error instanceof JanusError ||
				(error as { name?: unknown })?.name === 'StoreFailure'
			) {
				isOurs(
					error,
					StoreFailure,
					'StoreFailure',
					`apiKeys.${method} under an outage`,
				);
			}
			ok(
				(error as { code?: unknown } | null)?.code !== 'NOT_FOUND',
				`apiKeys.${method} under an outage rejected with NOT_FOUND: an outage is never an absence`,
			);
			await after?.(store);
		},
	};
}

/** A case about an optional method: passes for a store that does not have it. */
function optional(apiKeyCase: ApiKeyCase): ApiKeyCase {
	const method = apiKeyCase.id.slice('outage.'.length) as ApiKeyMethod;
	return {
		...apiKeyCase,
		async run(context) {
			if (context.store[method] === undefined) return;
			await apiKeyCase.run(context);
		},
	};
}

/** A rejected write is one that did nothing. */
const unrevoked = async (store: ApiKeyStore) =>
	equal(
		(await store.findApiKey(seeded.id))?.revokedAt,
		null,
		'a rejected revocation should have changed nothing',
	);

export const apiKeyOutageCases: readonly ApiKeyCase[] = [
	outage('insertApiKey', (store) => store.insertApiKey(apiKey())),
	outage('findApiKey', (store) => store.findApiKey(seeded.id)),
	outage('listUserApiKeys', (store) =>
		store.listUserApiKeys(seeded.userId, { first: 10, after: null }),
	),
	outage('touchApiKey', (store) => store.touchApiKey(seeded.id, when, when)),
	outage(
		'revokeApiKey',
		(store) => store.revokeApiKey(seeded.id, when),
		unrevoked,
	),
	outage(
		'revokeUserApiKeys',
		(store) => store.revokeUserApiKeys(seeded.userId, when),
		unrevoked,
	),
	outage(
		'deleteUserApiKeys',
		(store) => store.deleteUserApiKeys(seeded.userId),
		async (store) =>
			equal(
				(await store.findApiKey(seeded.id))?.id,
				seeded.id,
				'a rejected deletion should have deleted nothing',
			),
	),
	optional(
		outage('deleteExpiredApiKeys', (store) =>
			(
				store.deleteExpiredApiKeys as NonNullable<
					typeof store.deleteExpiredApiKeys
				>
			)(new Date('2100-01-01T00:00:00.000Z')),
		),
	),
	outage(
		'listBoundApiKeys',
		(store) =>
			present(store.listBoundApiKeys)(boundTo, { first: 10, after: null }),
		undefined,
		'bound',
	),
	outage(
		'revokeBoundApiKeys',
		(store) => present(store.revokeBoundApiKeys)(seeded.userId, boundTo, when),
		unrevoked,
		'bound',
	),
	outage(
		'listUserBoundApiKeys',
		(store) =>
			present(store.listUserBoundApiKeys)(seeded.userId, boundTo, {
				first: 10,
				after: null,
			}),
		undefined,
		'userBound',
	),
	outage(
		'listExpiringApiKeys',
		(store) =>
			present(store.listExpiringApiKeys)({
				now: when,
				before: new Date('2100-01-01T00:00:00.000Z'),
				first: 10,
				after: null,
			}),
		undefined,
		'expiryNotice',
	),
	outage(
		'markApiKeyExpiryNotified',
		(store) => present(store.markApiKeyExpiryNotified)(seeded.id, when),
		async (store) =>
			equal(
				(await store.findApiKey(seeded.id))?.expiryNotifiedAt,
				undefined,
				'a rejected notice should have recorded nothing',
			),
		'expiryNotice',
	),
	outage(
		'updateApiKey',
		(store) => present(store.updateApiKey)(seeded.id, { name: 'renamed' }),
		async (store) =>
			equal(
				(await store.findApiKey(seeded.id))?.name,
				seeded.name,
				'a rejected update should have changed nothing',
			),
		'update',
	),
];

/** An optional method the case's `needs` proved present. */
function present<F>(method: F | undefined): F {
	return method as F;
}
