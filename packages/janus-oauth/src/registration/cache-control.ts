/** How long an HTTP response may be reused (RFC 9111), for a private cache. */

export interface CacheRules {
	/** Used when the response says nothing. */
	readonly defaultMs: number;
	/** No answer is kept longer than this, whatever it says. */
	readonly maxMs: number;
}

/**
 * The freshness of a response in milliseconds: `0` for `no-store`,
 * `no-cache` or `max-age=0`; otherwise `max-age`, else `Expires` minus
 * `Date`, else the default; less `Age`; never above `maxMs`.
 */
export function freshnessMs(
	headers: Headers,
	now: Date,
	rules: CacheRules,
): number {
	const control = (headers.get('cache-control') ?? '').toLowerCase();
	const directives = control.split(',').map((part) => part.trim());
	if (directives.some((d) => d === 'no-store' || d === 'no-cache')) return 0;
	let ttl: number | undefined;
	const maxAge = directives
		.map((d) => /^max-age="?(\d+)"?$/.exec(d))
		.find((match) => match !== null);
	if (maxAge?.[1] !== undefined) ttl = Number(maxAge[1]) * 1000;
	else {
		const header = headers.get('expires');
		const expires = Date.parse(header ?? '');
		if (header !== null && Number.isNaN(expires))
			ttl = 0; // invalid: already expired (RFC 9111)
		else if (!Number.isNaN(expires)) {
			const sent = Date.parse(headers.get('date') ?? '');
			ttl = Math.max(0, expires - (Number.isNaN(sent) ? now.getTime() : sent));
		}
	}
	const age = Number(headers.get('age') ?? 0);
	const left =
		(ttl ?? rules.defaultMs) - (Number.isFinite(age) ? age * 1000 : 0);
	return Math.min(rules.maxMs, Math.max(0, left));
}
