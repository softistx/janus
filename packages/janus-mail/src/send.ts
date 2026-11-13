/**
 * What every method shares: reading an argument's fields, a link, the
 * recipient's locale, and the send itself. A wrong argument is a `TypeError`
 * naming the method and the field — never its value.
 */
import type {
	Address,
	Rendered,
	SentMail,
	WantedLocales,
} from '@softistx/mail';
import { pickLocale } from '@softistx/mail';
import type { ResolvedOptions } from './options';
import { passedPreheader } from './preheader';
import type { JanusMailTemplateName, JanusMailVariables } from './types';

/** A string field of an argument, or a `TypeError` naming the method and the field — by `label`, `key.name` for a nested one, when given. */
export function field(
	method: string,
	value: unknown,
	key: string,
	label = key,
): string {
	const read =
		typeof value === 'object' && value !== null
			? (value as Record<string, unknown>)[key]
			: undefined;
	if (typeof read !== 'string') {
		throw new TypeError(`janusMail.${method}: ${label} must be a string`);
	}
	return read;
}

/** An optional string field of an argument: `undefined` when absent, a `TypeError` naming the method and the field when it is not a string. */
export function optionalField(
	method: string,
	value: unknown,
	key: string,
): string | undefined {
	const read =
		typeof value === 'object' && value !== null
			? (value as Record<string, unknown>)[key]
			: undefined;
	if (read !== undefined && typeof read !== 'string') {
		throw new TypeError(`janusMail.${method}: ${key} must be a string`);
	}
	return read;
}

/**
 * What a `links` function answered, or a `TypeError` naming the method and
 * the call. Its scheme is the renderer's to check: `http(s)` and `mailto:`
 * pass, anything else is its `MailRefused`.
 */
export function link(method: string, value: unknown, call: string): string {
	if (typeof value !== 'string') {
		throw new TypeError(
			`janusMail.${method}: links.${call} must answer a string`,
		);
	}
	return value;
}

/** The locale the recipient gets: the first they want that is sent in, else the fallback. */
export function localeFor(options: ResolvedOptions, to: unknown): string {
	const wanted =
		typeof to === 'object' && to !== null
			? (to as { locale?: WantedLocales }).locale
			: undefined;
	return pickLocale(wanted, options.locales, options.fallbackLocale);
}

/**
 * Renders one e-mail and hands it to the mailer. Only `subject`, `html` and
 * `text` are read from what the template answered: a template cannot add a
 * recipient or a header. `sendOptions.preheader`, when passed, goes to the
 * template as the `preheader` variable.
 */
export async function send<K extends JanusMailTemplateName>(
	options: ResolvedOptions,
	name: K,
	address: string,
	variables: JanusMailVariables[K] & { readonly locale: string },
	sendOptions?: unknown,
): Promise<SentMail> {
	const preheader = passedPreheader(name, sendOptions);
	const template = options.templates[name] as (
		variables: JanusMailVariables[K] & { readonly locale: string },
	) => Rendered | PromiseLike<Rendered>;
	const { subject, html, text }: Rendered = await template({
		...variables,
		...options.brandAssets,
		...(preheader === undefined ? {} : { preheader }),
	});
	const replyTo: { replyTo?: Address } =
		options.replyTo === undefined ? {} : { replyTo: options.replyTo };
	return options.mailer.send({
		to: address,
		from: options.from,
		...replyTo,
		subject,
		html,
		text,
	});
}
