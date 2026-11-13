/**
 * `@softistx/janus/conformance` — **what makes the port's contract checkable.**
 *
 * An adapter author runs this against their stores, and it fails an adapter
 * that breaks one of the port's six rules — above all the one this package is
 * built around: *an absence is `null`, a failure throws*. In an HTTP SDK that
 * rule lives in one unwrapping function; in an embedded core it lives in the
 * contract of the port, and this is where the contract is checked. That is why
 * it is a published entry point, and not a page of documentation.
 *
 * Three layers, and the lowest depends on no test runner:
 *
 * - the cases, as data — `userStoreCases`, `sessionStoreCases`,
 *   `tokenStoreCases`, `socialLinkStoreCases` and `passkeyStoreCases` (run
 *   only when the stores provide the optional slot), `outageCases`, `allCases`;
 * - `runCase`, which runs one against a harness;
 * - `describeJanusStores`, which describes them all under bun:test, vitest
 *   or jest.
 *
 * The same three for a relation store, the port `@softistx/janus/permissions`
 * reads: `relationStoreCases`, `relationOutageCases`, `allRelationCases`;
 * `runRelationCase`; `describeRelationStores`.
 *
 * And for an API key store, the opt-in port `janus({ apiKeys })` reads:
 * `apiKeyStoreCases`, `apiKeyOutageCases`, `allApiKeyCases`; `runApiKeyCase`;
 * `describeApiKeyStores`.
 *
 * And for an invitation store, the opt-in port `janus({ invitations })` reads:
 * `invitationStoreCases`, `invitationOutageCases`, `allInvitationCases`;
 * `runInvitationCase`; `describeInvitationStores`.
 *
 * It imports no test framework and no assertion library.
 */

export {
	type ApiKeyCase,
	type ApiKeyContext,
	type ApiKeyFaults,
	type ApiKeyHarness,
	type ApiKeyMethod,
	type ApiKeyNeed,
	allApiKeyCases,
	apiKeyOutageCases,
	apiKeyStoreCases,
	describeApiKeyStores,
	type OpenedApiKeys,
	referenceApiKeyHarness,
	runApiKeyCase,
} from './api-keys';
export { outageCases } from './cases/outage';
export { passkeyStoreCases } from './cases/passkeys';
export { sessionStoreCases } from './cases/sessions';
export { socialLinkStoreCases } from './cases/social-links';
export { tokenStoreCases } from './cases/tokens';
export { userStoreCases } from './cases/users';
export {
	allCases,
	describeJanusStores,
	runCase,
	SKIP_REASONS,
} from './describe';
export {
	allInvitationCases,
	describeInvitationStores,
	type InvitationCase,
	type InvitationContext,
	type InvitationFaults,
	type InvitationHarness,
	type InvitationMethod,
	invitationOutageCases,
	invitationStoreCases,
	type OpenedInvitations,
	referenceInvitationHarness,
	runInvitationCase,
} from './invitations';
export { referenceHarness } from './reference';
export {
	allRelationCases,
	describeRelationStores,
	type OpenedRelations,
	type RelationCase,
	type RelationContext,
	type RelationFaults,
	type RelationHarness,
	type RelationMethod,
	referenceRelationHarness,
	relationOutageCases,
	relationStoreCases,
	runRelationCase,
} from './relations';
export type {
	CaseContext,
	CaseNeed,
	ConformanceCase,
	ConformanceHarness,
	ConformanceRunner,
	OpenedStores,
	PortMethod,
	StoreFaults,
} from './types';
