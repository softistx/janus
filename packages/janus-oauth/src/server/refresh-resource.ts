/** Which `resource` of a refresh request names the resource its token is held for. */

/**
 * Whether `asked` names `held`: the same string, or `held` with a query added.
 * A client may refresh with its configured address, query included, after it
 * authorized for the resource the metadata publishes. Nothing is normalised,
 * and a `held` that has a query or a fragment of its own matches only itself.
 */
export function namesHeldResource(asked: string, held: string): boolean {
	if (asked === held) return true;
	if (held.includes('?') || held.includes('#') || asked.includes('#')) {
		return false;
	}
	const query = asked.indexOf('?');
	return query !== -1 && asked.slice(0, query) === held;
}
