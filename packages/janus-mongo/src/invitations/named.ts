import type { CollectionDefinition } from '@softistx/mongo';
import { invitations, partitionedInvitations } from '../collections';

/** The collection the invitations live in unless the application names another. */
export const DEFAULT_INVITATIONS_COLLECTION = invitations.name;

/**
 * The invitations' definition under the name the application chose: the same
 * schema, validator and indexes, on another collection.
 *
 * It is a copy of the definition, **not** a second `defineCollection`: that
 * would register the name in `@softistx/mongo`'s registry, and a `syncAll(db)`
 * would then create a collection nobody asked for. The default name returns
 * the registered definition itself.
 */
export function invitationsNamed(
	collection: string | undefined,
	where: string,
	partitioned = false,
): CollectionDefinition<typeof invitations.schema, typeof invitations.stamps> {
	const base = partitioned
		? (partitionedInvitations as unknown as typeof invitations)
		: invitations;
	if (collection === undefined || collection === base.name) return base;
	if (typeof collection !== 'string' || collection.length === 0) {
		throw new TypeError(
			`${where}: collection is a non-empty string, the name of the invitations collection`,
		);
	}
	return { ...base, name: collection };
}
