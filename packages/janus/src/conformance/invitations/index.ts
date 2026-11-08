/**
 * The conformance suite of the invitation store port — what an adapter author
 * runs against `InvitationStore`, as `describeApiKeyStores` is run against the
 * API key port.
 *
 * ```ts
 * import { describe, it } from 'bun:test';
 * import { describeInvitationStores } from '@softistx/janus/conformance';
 *
 * describeInvitationStores({ name: 'my adapter', harness, runner: { describe, it } });
 * ```
 */

export { invitationStoreCases } from './cases';
export { invitationOutageCases } from './cases/outage';
export {
	allInvitationCases,
	describeInvitationStores,
	runInvitationCase,
} from './describe';
export { referenceInvitationHarness } from './reference';
export type {
	InvitationCase,
	InvitationContext,
	InvitationFaults,
	InvitationHarness,
	InvitationMethod,
	OpenedInvitations,
} from './types';
