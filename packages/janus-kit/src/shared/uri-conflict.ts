/**
 * The refusal of a URL already connected with other options, from
 * `@softistx/redis` 0.24+ and `@softistx/mongo` 0.30+ (code `URI_CONFLICT`).
 * Earlier versions refuse with a `TypeError`, which callers test beside this;
 * the peer ranges accept both. Matched on `code`, so neither package's error
 * class is imported.
 */
export function isUriConflict(cause: unknown): boolean {
	return (
		cause instanceof Error &&
		(cause as { code?: unknown }).code === 'URI_CONFLICT'
	);
}
