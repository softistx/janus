import { readCapped } from '../body';
import { describeDocument } from '../document';
import { ClientMetadataError } from '../errors';
import { checkHost, hostAllowed, portAllowed, type Resolver } from './host';
import type { MetadataTransport } from './pinned';

/** What one load needs, all of it already resolved from the options. */
export interface LoadContext {
	readonly send: MetadataTransport;
	readonly resolve: Resolver;
	readonly allowHosts: readonly string[] | undefined;
	readonly allowPorts: readonly number[] | undefined;
	readonly maxBytes: number;
}

/** The checks on the answer's status line and content type; cancels the body it refuses. */
async function checkResponse(
	clientId: string,
	response: Response,
): Promise<void> {
	if (
		response.type === 'opaqueredirect' ||
		(response.status >= 300 && response.status < 400)
	) {
		await response.body?.cancel();
		throw new ClientMetadataError(
			'redirect',
			clientId,
			'a redirect is not followed',
		);
	}
	if (response.status !== 200) {
		await response.body?.cancel();
		throw new ClientMetadataError(
			'status',
			clientId,
			`answered ${response.status}`,
		);
	}
	const type = (response.headers.get('content-type') ?? '')
		.split(';')[0]
		?.trim()
		.toLowerCase();
	if (type !== 'application/json') {
		await response.body?.cancel();
		throw new ClientMetadataError(
			'content_type',
			clientId,
			'the content type is not application/json',
		);
	}
}

/** The body as parsed JSON, within `maxBytes`. */
async function readJson(
	ctx: LoadContext,
	clientId: string,
	response: Response,
	signal: AbortSignal,
): Promise<unknown> {
	let text: string | null;
	try {
		text = await readCapped(response, ctx.maxBytes);
	} catch (error) {
		if (signal.aborted) throw error;
		throw new ClientMetadataError(
			'invalid_json',
			clientId,
			'the body could not be read as text',
		);
	}
	if (text === null) {
		throw new ClientMetadataError(
			'too_large',
			clientId,
			`the document is longer than ${ctx.maxBytes} bytes`,
		);
	}
	try {
		return JSON.parse(text);
	} catch {
		throw new ClientMetadataError(
			'invalid_json',
			clientId,
			'the document is not JSON',
		);
	}
}

/** Checks the host and the port, fetches the document and validates it; the caller races it against the deadline. */
export async function loadDocument(
	ctx: LoadContext,
	clientId: string,
	url: URL,
	signal: AbortSignal,
) {
	const hostname = url.hostname.toLowerCase();
	if (ctx.allowHosts !== undefined && !hostAllowed(hostname, ctx.allowHosts)) {
		throw new ClientMetadataError(
			'host_not_allowed',
			clientId,
			'the host is not an allowed host',
		);
	}
	if (ctx.allowPorts !== undefined && !portAllowed(url, ctx.allowPorts)) {
		throw new ClientMetadataError(
			'port_not_allowed',
			clientId,
			'the port is not an allowed port',
		);
	}
	const addresses = await checkHost(clientId, hostname, ctx.resolve);
	let response: Response;
	try {
		response = await ctx.send(
			clientId,
			{
				method: 'GET',
				headers: { accept: 'application/json' },
				redirect: 'manual',
				credentials: 'omit',
				signal,
			},
			{ addresses },
		);
	} catch (error) {
		if (signal.aborted) throw error;
		throw new ClientMetadataError('network', clientId, 'the request failed');
	}
	await checkResponse(clientId, response);
	const document = await readJson(ctx, clientId, response, signal);
	const described = describeDocument(clientId, document, hostname);
	return { response, described };
}
