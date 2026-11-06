import type { OAuthServerOptions } from './options';

export const clientUrl = 'https://app.example/oauth/client.json';
export const callback = 'https://app.example/callback';
export const clientDocument = {
	client_id: clientUrl,
	client_name: 'Document client',
	redirect_uris: [callback],
};

export function transport(
	respond: () => Response = () =>
		new Response(JSON.stringify(clientDocument), {
			headers: { 'content-type': 'application/json' },
		}),
) {
	const calls: string[] = [];
	const fetch = async (url: string) => {
		calls.push(url);
		return respond();
	};
	return { calls, fetch };
}

export const publicHost = async () => ['93.184.216.34'];

export function withDocuments(
	t: ReturnType<typeof transport>,
): NonNullable<OAuthServerOptions['registration']> {
	return { metadataDocuments: { fetch: t.fetch, resolve: publicHost } };
}
