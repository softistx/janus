/**
 * How a partition shows in a document: its `_id`, its `partition` field and
 * the filters on any other field. Pure functions of the partition, which is
 * `null` for the default layout, where every one of them is the identity (the
 * storage is byte for byte what it was before partitions).
 */

import type { ClientDocument } from '../records';

export type Partition = string | null;

/** Any of the six documents: they all have a string `_id`. */
type Keyed = Pick<ClientDocument, '_id'>;

/** The `_id` to store or look up for the port's key. */
export function keyOf(partition: Partition, id: string): string {
	return partition === null ? id : JSON.stringify([partition, id]);
}

/** The port's key behind a stored `_id`. */
export function plainOf(partition: Partition, stored: string): string {
	if (partition === null) return stored;
	const parsed: unknown = JSON.parse(stored);
	if (
		!Array.isArray(parsed) ||
		parsed.length !== 2 ||
		parsed[0] !== partition ||
		typeof parsed[1] !== 'string'
	) {
		throw new Error('a stored _id does not belong to this partition');
	}
	return parsed[1];
}

/** The document to write: keyed, and carrying its partition. */
export function encode<D extends Keyed>(partition: Partition, document: D): D {
	if (partition === null) return document;
	return { ...document, _id: keyOf(partition, document._id), partition };
}

/** The document as the port's converters read it: its `_id` is the port's key. */
export function decode<D extends Keyed>(partition: Partition, document: D): D {
	if (partition === null) return document;
	return { ...document, _id: plainOf(partition, document._id) };
}

/** What every filter on a field other than `_id` adds. */
export function where(partition: Partition): { partition?: string } {
	return partition === null ? {} : { partition };
}
