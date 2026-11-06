import { publicHost } from '../../../test/resolve';
import {
	ClientMetadataError,
	createClientMetadataFetcher,
	type OAuthMetadataDocumentOptions,
} from './index';

export const clientId = 'https://client.example/oauth/client.json';
export const now = new Date('2026-11-03T12:00:00Z');

export function document(overrides: Record<string, unknown> = {}) {
	return {
		client_id: clientId,
		client_name: 'Example client',
		redirect_uris: ['https://client.example/callback'],
		...overrides,
	};
}

export function json(body: unknown, init: ResponseInit = {}): Response {
	return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		status: 200,
		headers: { 'content-type': 'application/json' },
		...init,
	});
}

/** A fetcher on a canned transport; `calls` records what the transport saw. */
export function fetcher(
	respond: (url: string, init: RequestInit) => Response | Promise<Response>,
	options: OAuthMetadataDocumentOptions = {},
) {
	const calls: { url: string; init: RequestInit }[] = [];
	const fetch = createClientMetadataFetcher({
		fetch: async (url, init) => {
			calls.push({ url, init });
			return respond(url, init);
		},
		resolve: publicHost,
		...options,
	});
	return { fetch, calls };
}

export async function reason(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof ClientMetadataError) return error.reason;
		throw error;
	}
	throw new Error('expected a ClientMetadataError');
}
