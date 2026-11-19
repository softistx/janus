/** `createMemoryConnections`: a reference `ConnectionSource` over a list of records. */

import { checkConnection } from './check';
import { normalizeDomain } from './domain';
import type { ConnectionSource, OidcConnection } from './types';

/**
 * A {@link ConnectionSource} over records held in memory, for specs and
 * examples; the application implements the port over its own table. Each
 * record goes through `checkConnection`, and a duplicate id or a domain two
 * records claim is refused at creation.
 */
export function createMemoryConnections(
	records: readonly unknown[],
): ConnectionSource {
	const byId = new Map<string, OidcConnection>();
	const byDomain = new Map<string, OidcConnection>();
	for (const raw of records) {
		const record = checkConnection(raw);
		if (byId.has(record.id)) {
			throw new TypeError(
				`createMemoryConnections: duplicate id "${record.id}"`,
			);
		}
		byId.set(record.id, record);
		for (const domain of record.domains) {
			if (byDomain.has(domain)) {
				throw new TypeError(
					`createMemoryConnections: the domain "${domain}" belongs to two connections`,
				);
			}
			byDomain.set(domain, record);
		}
	}
	return {
		findConnection: async (id) => byId.get(id) ?? null,
		findConnectionByDomain: async (domain) => {
			const ascii = normalizeDomain(domain);
			return ascii === null ? null : (byDomain.get(ascii) ?? null);
		},
	};
}
