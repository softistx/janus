/**
 * The conformance suite of the API key store port — what an adapter author
 * runs against `ApiKeyStore`, as `describeRelationStores` is run against the
 * relation port.
 *
 * ```ts
 * import { describe, it } from 'bun:test';
 * import { describeApiKeyStores } from '@softistx/janus/conformance';
 *
 * describeApiKeyStores({ name: 'my adapter', harness, runner: { describe, it } });
 * ```
 */

export { apiKeyStoreCases } from './cases';
export { apiKeyOutageCases } from './cases/outage';
export {
	allApiKeyCases,
	describeApiKeyStores,
	runApiKeyCase,
} from './describe';
export { referenceApiKeyHarness } from './reference';
export type {
	ApiKeyCase,
	ApiKeyContext,
	ApiKeyFaults,
	ApiKeyHarness,
	ApiKeyMethod,
	ApiKeyNeed,
	OpenedApiKeys,
} from './types';
