import type { Collection, Db } from 'mongodb';
import type { SigningKeyDocument } from './records';
import type { Sealer } from './seal';

/** What every signing-key module takes. Data only: no behaviour. */
export interface SigningKeysContext {
	readonly db: Db;
	readonly keys: Collection<SigningKeyDocument>;
	readonly partition: string;
	readonly sealer: Sealer;
}
