/**
 * `auth.apiKeys` as `janus()` adds it: only when the configuration has the
 * `apiKeys` block.
 *
 * Part of what `janus()` hands back; `./janus` gathers it.
 */

import type { JanusConfig } from '../config';
import type { ApiKeysApi } from './api-keys';
import type { UserOf } from './inference';
import type { ServiceKeysApi } from './service-keys';

/**
 * `auth.apiKeys` — only when the configuration has the `apiKeys` block, with
 * the lifetimes it lists as the only ones `create` takes.
 */
export type ApiKeysOf<C extends JanusConfig> = C extends {
	readonly apiKeys: { readonly lifetimes: readonly (infer L)[] };
}
	? ApiKeysApi<UserOf<C>, Exclude<Extract<L, string | number>, 'never'>> &
			(C extends { readonly apiKeys: { readonly service: object } }
				? ServiceKeysApi<UserOf<C>, Extract<L, string | number>>
				: unknown)
	: unknown;
