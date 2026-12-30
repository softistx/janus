import { getCollection } from '@softistx/mongo';
import type { Collection, Db, Document } from 'mongodb';
import {
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthDeviceAuthorizations,
	oauthEndedSessions,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
} from '../collections';
import type { EndedSessionDocument } from '../ended-sessions-collection';
import {
	oauthPartitionedAccessTokens,
	oauthPartitionedClients,
	oauthPartitionedCodes,
	oauthPartitionedDeviceAuthorizations,
	oauthPartitionedEndedSessions,
	oauthPartitionedGrants,
	oauthPartitionedRefreshTokens,
	oauthPartitionedRequests,
} from '../partitioned';
import type {
	AccessDocument,
	ClientDocument,
	CodeDocument,
	GrantDocument,
	RefreshDocument,
	RequestDocument,
} from '../records';
import type { DeviceDocument } from '../records-device';
import type { OAuthCollections } from './context';

/** A collection opened on the primary, so a read sees the latest acknowledged write. */
function primary<T extends Document>(db: Db, name: string): Collection<T> {
	return db.collection<T>(name, { readPreference: 'primary' });
}

/**
 * The eight collections of the default layout, or of the partitioned one. The
 * partitioned documents carry a `partition` field the port's records do not
 * read, so both layouts share the document types.
 */
export function openCollections(
	db: Db,
	partitioned: boolean,
): OAuthCollections {
	const names = partitioned
		? {
				clients: oauthPartitionedClients,
				requests: oauthPartitionedRequests,
				codes: oauthPartitionedCodes,
				devices: oauthPartitionedDeviceAuthorizations,
				grants: oauthPartitionedGrants,
				access: oauthPartitionedAccessTokens,
				refresh: oauthPartitionedRefreshTokens,
				endedSessions: oauthPartitionedEndedSessions,
			}
		: {
				clients: oauthClients,
				requests: oauthRequests,
				codes: oauthCodes,
				devices: oauthDeviceAuthorizations,
				grants: oauthGrants,
				access: oauthAccessTokens,
				refresh: oauthRefreshTokens,
				endedSessions: oauthEndedSessions,
			};
	const open = <T extends Document>(
		definition: Parameters<typeof getCollection>[1],
	): Collection<T> =>
		primary<T>(db, getCollection(db, definition).raw.collectionName);
	return {
		clients: open<ClientDocument>(names.clients),
		requests: open<RequestDocument>(names.requests),
		codes: open<CodeDocument>(names.codes),
		devices: open<DeviceDocument>(names.devices),
		grants: open<GrantDocument>(names.grants),
		access: open<AccessDocument>(names.access),
		refresh: open<RefreshDocument>(names.refresh),
		endedSessions: open<EndedSessionDocument>(names.endedSessions),
	};
}
