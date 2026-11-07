/**
 * `janusMail()`'s `brand`, checked once when it is called: a name, or a name
 * with the logo and the help link. A mistake is a wiring mistake, so a bare
 * `TypeError` naming the option — never its value.
 */
import { refuse } from './refuse';
import type { JanusMailBrandAssets } from './template-types';

/** The two optional links, with the schemes each takes. */
const ASSETS = [
	{
		key: 'logoUrl',
		schemes: ['http:', 'https:'],
		hint: 'an absolute http(s) URL',
	},
	{
		key: 'supportUrl',
		schemes: ['http:', 'https:', 'mailto:'],
		hint: 'an absolute http(s) URL or a mailto: address',
	},
] as const;

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether `value` parses as an absolute URL of one of `schemes`. */
function isUrlOf(value: string, schemes: readonly string[]): boolean {
	try {
		return schemes.includes(new URL(value).protocol);
	} catch {
		return false;
	}
}

/** `brand`: a name, or `{ name, logoUrl?, supportUrl? }`; throws a `TypeError` otherwise. */
export function checkBrand(brand: unknown): void {
	const name = isObject(brand) ? brand['name'] : brand;
	if (typeof name !== 'string' || name.trim() === '') {
		refuse(
			"brand must be the name the e-mails show, as 'Acme', or { name: 'Acme', logoUrl, supportUrl }",
		);
	}
	if (!isObject(brand)) return;
	const known = ['name', ...ASSETS.map(({ key }) => key)];
	const unknown = Object.keys(brand).find((key) => !known.includes(key));
	if (unknown !== undefined) {
		refuse(
			`brand.${unknown} is not a brand field — use name, logoUrl or supportUrl`,
		);
	}
	for (const { key, schemes, hint } of ASSETS) {
		const value = brand[key];
		if (value === undefined) continue;
		if (typeof value !== 'string' || !isUrlOf(value, schemes)) {
			refuse(`brand.${key} must be ${hint}, or left out`);
		}
	}
}

/** The brand's name, from a checked `brand`. */
export function brandName(brand: unknown): string {
	return (isObject(brand) ? brand['name'] : brand) as string;
}

/** The links a checked `brand` gives, only the ones set: a link left out stays out. */
export function brandAssets(brand: unknown): JanusMailBrandAssets {
	const given: Record<string, string> = {};
	if (isObject(brand)) {
		for (const { key } of ASSETS) {
			const value = brand[key];
			if (typeof value === 'string') given[key] = value;
		}
	}
	return Object.freeze(given) as JanusMailBrandAssets;
}
