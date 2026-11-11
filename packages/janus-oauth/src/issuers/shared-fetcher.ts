import {
	type ClientMetadataFetcher,
	createClientMetadataFetcher,
	type OAuthMetadataDocumentOptions,
} from '../registration/metadata';
import type { OAuthServerOptions } from '../server/options';

/**
 * One metadata fetcher (and so one document cache) for every issuer that turns
 * Client ID Metadata Documents on: the options object an issuer passes, or the
 * defaults for `true`, is the key. A fetcher the application passes is its own.
 */
export function createSharedFetchers(): (
	options: OAuthServerOptions,
) => OAuthServerOptions {
	let defaults: ClientMetadataFetcher | undefined;
	const configured = new WeakMap<
		OAuthMetadataDocumentOptions,
		ClientMetadataFetcher
	>();
	return (options) => {
		const documents = options.registration?.metadataDocuments;
		if (documents === undefined || documents === false) return options;
		if (typeof documents === 'function') return options;
		let fetcher: ClientMetadataFetcher | undefined;
		if (documents === true) {
			defaults ??= createClientMetadataFetcher({});
			fetcher = defaults;
		} else {
			fetcher = configured.get(documents);
			if (fetcher === undefined) {
				fetcher = createClientMetadataFetcher(documents);
				configured.set(documents, fetcher);
			}
		}
		return {
			...options,
			registration: { ...options.registration, metadataDocuments: fetcher },
		};
	};
}
