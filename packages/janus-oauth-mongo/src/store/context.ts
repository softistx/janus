import type { Collection } from 'mongodb';
import type {
	AccessDocument,
	ClientDocument,
	CodeDocument,
	GrantDocument,
	RefreshDocument,
	RequestDocument,
} from '../records';

/** The six collections, each opened on the primary. Data only: no behaviour. */
export interface OAuthCollections {
	readonly clients: Collection<ClientDocument>;
	readonly requests: Collection<RequestDocument>;
	readonly codes: Collection<CodeDocument>;
	readonly grants: Collection<GrantDocument>;
	readonly access: Collection<AccessDocument>;
	readonly refresh: Collection<RefreshDocument>;
}

/** What every store module takes. */
export interface StoreContext {
	readonly collections: OAuthCollections;
}
