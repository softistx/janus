/** Shared setup of the back-channel logout specs. */

import type { OidcProviderOptions } from '../src/types';
import { clientId, setup } from './flow';

export const uri = 'https://client.example.test/backchannel';

export interface Sent {
	readonly url: string;
	readonly init: RequestInit;
	readonly token: string;
}

/** A transport that records each POST and answers the statuses given, then the last one again. */
export function transport(...statuses: (number | Error)[]) {
	const sent: Sent[] = [];
	const fetch = async (url: string, init: RequestInit) => {
		const body = new URLSearchParams(String(init.body));
		sent.push({ url, init, token: body.get('logout_token') ?? '' });
		const next = statuses[Math.min(sent.length, statuses.length) - 1] ?? 200;
		if (next instanceof Error) throw next;
		return new Response(null, { status: next });
	};
	return { sent, fetch };
}

export async function ready(
	statuses: (number | Error)[],
	client: Record<string, unknown> = { backchannelLogoutUri: uri },
	options: Partial<NonNullable<OidcProviderOptions['backchannelLogout']>> = {},
) {
	const t = transport(...statuses);
	const env = await setup({
		backchannelLogout: { fetch: t.fetch, retryDelay: 1, ...options },
	});
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: ['https://client.example.test/callback'],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
		...client,
	});
	return { ...env, ...t };
}
