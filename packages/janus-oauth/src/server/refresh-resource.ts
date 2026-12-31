/** Which `resource` of a refresh request names the resource its token is held for. */

/**
 * The characters a URL parser leaves in a query: printable ASCII but space,
 * `"`, `<`, `>` and `#`. Not the stricter set of RFC 3986: a parser leaves `[`,
 * `{` or `|` as they are, and so does the client that sends them.
 */
const QUERY_CHARACTERS = /^[!$-;=?-~]*$/;
/** A `%` that is not followed by two hex digits. */
const BROKEN_ESCAPE = /%(?![0-9A-Fa-f]{2})/;

/**
 * Whether `asked` names `held`: the same string, or `held` with a well-formed
 * query added. A client may refresh with its configured address, query
 * included, after it authorized for the resource the metadata publishes.
 * Nothing is normalised, a `held` that has a query or a fragment of its own
 * matches only itself, and a resource `listed` on its own is never `held`.
 */
export function namesHeldResource(
	asked: string,
	held: string,
	listed: { has(url: string): boolean },
): boolean {
	if (asked === held) return true;
	if (listed.has(asked) || held.includes('?') || held.includes('#')) {
		return false;
	}
	const mark = asked.indexOf('?');
	if (mark === -1 || asked.slice(0, mark) !== held) return false;
	const query = asked.slice(mark + 1);
	return QUERY_CHARACTERS.test(query) && !BROKEN_ESCAPE.test(query);
}
