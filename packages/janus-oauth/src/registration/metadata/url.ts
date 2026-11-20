/** Whether `clientId` is the URL of a metadata document: `https:`, a path, no fragment, credentials or dot segments. */
export function isMetadataClientId(clientId: string): boolean {
	return metadataUrl(clientId) !== null;
}

/** The canonical URL of a metadata document `client_id`, or `null` when it is not one. */
export function metadataUrl(clientId: string): URL | null {
	if (clientId.length > 2048 || !clientId.startsWith('https://')) return null;
	let url: URL;
	try {
		url = new URL(clientId);
	} catch {
		return null;
	}
	if (
		url.protocol !== 'https:' ||
		url.pathname === '/' ||
		url.hash !== '' ||
		clientId.includes('#') ||
		url.username !== '' ||
		url.password !== '' ||
		url.hostname.endsWith('.') || // `localhost.` is `localhost`
		// a port the parser drops (`:443`, `:0443`, a bare `:`) would name the same client twice
		(url.port === '' &&
			/:\d*$/.test(clientId.slice(8, clientId.indexOf('/', 8)))) ||
		// the path as written is the path as the URL parser reads it: no dot segments, no odd escapes
		clientId.slice(clientId.indexOf('/', 8)) !==
			`${url.pathname}${url.search}` ||
		url.pathname.split('/').some((part) => part === '.' || part === '..')
	) {
		return null;
	}
	return url;
}
