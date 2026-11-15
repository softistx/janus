/**
 * `@softistx/janus-oauth/conformance` — **what makes the store port's contract
 * checkable.**
 *
 * The author of a store adapter runs this against their `OAuthStore`, and it
 * fails one that breaks a rule of the port — above all *an absence is `null`,
 * `false`, `0` or `[]`, a failure throws*, *a code is spent once* and *a
 * refresh token is rotated once*. The same three layers as
 * `@softistx/janus/conformance`, and the lowest depends on no test runner:
 *
 * - the cases, as data — `oauthStoreCases`, `oauthStoreOutageCases`,
 *   `allOAuthStoreCases`;
 * - `runOAuthStoreCase`, which runs one against a harness;
 * - `describeOAuthStores`, which describes them all under bun:test, vitest
 *   or jest.
 *
 * The signing-key port has the same three layers: `signingKeyCases`,
 * `signingKeyOutageCases`, `allSigningKeyStoreCases`, `runSigningKeyStoreCase`,
 * `describeSigningKeyStores` and `referenceSigningKeyStoreHarness`.
 *
 * The DPoP replay cache has the same layers: `dpopReplayCases`,
 * `dpopReplayOutageCases`, `allDPoPReplayCases`, `runDPoPReplayCase`,
 * `describeDPoPReplayCaches` and `referenceDPoPReplayHarness`.
 *
 * It imports no test framework and no assertion library.
 */

export { oauthStoreOutageCases } from './cases/outage';
export {
	allOAuthStoreCases,
	describeOAuthStores,
	oauthStoreCases,
	runOAuthStoreCase,
	SKIP_REASONS,
} from './describe';
export {
	allDPoPReplayCases,
	describeDPoPReplayCaches,
	dpopReplayCases,
	dpopReplayOutageCases,
	runDPoPReplayCase,
} from './dpop/describe';
export { referenceDPoPReplayHarness } from './dpop/reference';
export type {
	DPoPReplayCase,
	DPoPReplayContext,
	DPoPReplayFaults,
	DPoPReplayHarness,
	OpenedDPoPReplayCache,
} from './dpop/types';
export {
	allSigningKeyStoreCases,
	describeSigningKeyStores,
	runSigningKeyStoreCase,
	signingKeyCases,
	signingKeyOutageCases,
} from './keys/describe';
export { referenceSigningKeyStoreHarness } from './keys/reference';
export type {
	OpenedSigningKeyStore,
	SigningKeyStoreCase,
	SigningKeyStoreContext,
	SigningKeyStoreFaults,
	SigningKeyStoreHarness,
	SigningKeyStoreMethod,
} from './keys/types';
export { referenceOAuthStoreHarness } from './reference';
export type {
	OAuthOptionalStoreMethod,
	OAuthStoreCase,
	OAuthStoreContext,
	OAuthStoreFaults,
	OAuthStoreHarness,
	OAuthStoreMethod,
	OAuthStoreNeed,
	OpenedOAuthStore,
} from './types';
