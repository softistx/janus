/** URL checks the options share. */

export function absoluteUrl(value: string, where: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new TypeError(`${where} is not an absolute URL`);
	}
	if (url.hash !== '' || value.includes('#')) {
		throw new TypeError(`${where} must not carry a fragment`);
	}
	return url;
}
