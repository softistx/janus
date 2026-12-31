import { describe, it } from 'bun:test';
import type { ConformanceRunner } from '@softistx/janus/conformance';
import type {
	OAuthOptionalStoreMethod,
	OAuthStoreMethod,
} from '@softistx/janus-oauth/conformance';

/**
 * What the Mongo conformance specs share: the command each port method sends,
 * which a `failCommand` fail point makes mongod itself refuse, and the runner.
 * **The faults are the server's**, not a wrapper around the adapter: code 91,
 * `ShutdownInProgress`, is a network-class error the driver retries once and
 * then surfaces, which is what a primary going away looks like.
 */
export const COMMAND_OF: Record<
	OAuthStoreMethod | OAuthOptionalStoreMethod,
	readonly string[]
> = {
	upsertClient: ['update'],
	findClient: ['find'],
	deleteClient: ['delete'],
	insertAuthorizationRequest: ['insert'],
	findAuthorizationRequest: ['find'],
	consumeAuthorizationRequest: ['findAndModify'],
	insertOAuthCode: ['insert'],
	consumeOAuthCode: ['findAndModify'],
	upsertGrant: ['findAndModify'],
	withdrawApproval: ['delete'],
	restoreGrant: ['update'],
	findGrant: ['find'],
	findUserGrant: ['find'],
	listUserGrants: ['find'],
	listClients: ['find'],
	countClients: ['aggregate'],
	listClientGrants: ['find'],
	revokeClientGrants: ['update'],
	listBoundGrants: ['find'],
	listGrantsBySid: ['find'],
	insertDeviceAuthorization: ['insert'],
	findDeviceAuthorization: ['find'],
	decideDeviceAuthorization: ['findAndModify'],
	pollDeviceAuthorization: ['findAndModify'],
	revokeGrant: ['update'],
	revokeUserGrants: ['update'],
	revokeGrantsByResource: ['update'],
	deleteUserGrants: ['delete'],
	insertAccessToken: ['insert'],
	findAccessToken: ['find'],
	revokeAccessToken: ['update'],
	insertRefreshToken: ['insert'],
	findRefreshToken: ['find'],
	revokeRefreshToken: ['update'],
	claimRefreshReuse: ['update'],
	revokeTokenChain: ['update'],
	rotateRefreshToken: ['findAndModify'],
	revokeSession: ['update'],
	isSessionRevoked: ['find'],
};

// Index creation, then dropDatabase, count against the case's own timeout.
const CASE_TIMEOUT_MS = 30_000;

export const runner: ConformanceRunner = {
	describe,
	it: Object.assign(
		(name: string, body: () => Promise<void>) =>
			it(name, body, CASE_TIMEOUT_MS),
		{ skip: it.skip },
	),
};
