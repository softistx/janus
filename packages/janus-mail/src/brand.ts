/**
 * `janusMail()`'s `brand`, checked once when it is called: a name, or a name
 * with the logo, the help link and a colour. A mistake is a wiring mistake, so a bare
 * `TypeError` naming the option — never its value.
 */
import { isBrandColor } from '@softistx/mail/brand-color';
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

/** `brand`: a name, or `{ name, color?, logoUrl?, supportUrl? }`; throws a `TypeError` otherwise. */
export function checkBrand(brand: unknown): void {
	const name = isObject(brand) ? brand['name'] : brand;
	if (typeof name !== 'string' || name.trim() === '') {
		refuse(
			"brand must be the name the e-mails show, as 'Acme', or { name: 'Acme', color, logoUrl, supportUrl }",
		);
	}
	if (!isObject(brand)) return;
	const known = ['name', 'color', ...ASSETS.map(({ key }) => key)];
	const unknown = Object.keys(brand).find((key) => !known.includes(key));
	if (unknown !== undefined) {
		refuse(
			`brand.${unknown} is not a brand field — use name, color, logoUrl or supportUrl`,
		);
	}
	const color = brand['color'];
	if (color !== undefined && !isBrandColor(color)) {
		refuse('brand.color must be a colour as #rrggbb, or left out');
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

/** The brand's colour as `#rrggbb` in lower case, from a checked `brand`; `undefined` when left out. */
export function brandColor(brand: unknown): string | undefined {
	const color = isObject(brand) ? brand['color'] : undefined;
	return typeof color === 'string' ? color.toLowerCase() : undefined;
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
