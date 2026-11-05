/** The methods every instance has, plus the optional ones its configuration turns on. */

import { apiKeysApi } from './api-keys';
import type { ResolvedConfig } from './config';
import type { Context } from './context';
import type { ApiKeyStore } from './port/types';
import { sharedApi } from './sessions';
import { socialApi } from './social';

/** `sharedApi`, with `apiKeys` when the instance has a key store and `social` when a type configures it. */
export function sharedSurface(
	context: Context,
	resolved: ResolvedConfig,
	apiKeys: ApiKeyStore | null,
) {
	const hasSocial = [...resolved.types.values()].some(
		(type) => type.social !== null,
	);
	return {
		...sharedApi(context),
		...(apiKeys === null ? {} : { apiKeys: apiKeysApi(context, apiKeys) }),
		...(hasSocial ? { social: socialApi(context) } : {}),
	};
}
