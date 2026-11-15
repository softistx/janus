import type { Collection } from 'mongodb';
import type {
	AccessDocument,
	ClientDocument,
	CodeDocument,
	GrantDocument,
	RefreshDocument,
	RequestDocument,
} from '../records';
import type { DeviceDocument } from '../records-device';
import type { Partition } from './scope';

/** The seven collections, each opened on the primary. Data only: no behaviour. */
export interface OAuthCollections {
	readonly clients: Collection<ClientDocument>;
	readonly requests: Collection<RequestDocument>;
	readonly codes: Collection<CodeDocument>;
	readonly devices: Collection<DeviceDocument>;
	readonly grants: Collection<GrantDocument>;
	readonly access: Collection<AccessDocument>;
	readonly refresh: Collection<RefreshDocument>;
}

/** What every store module takes. */
export interface StoreContext {
	readonly collections: OAuthCollections;
	/** `null` for the default layout; a name for `createMongoOAuth(db, { partition })`. */
	readonly partition: Partition;
}
