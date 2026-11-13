/**
 * `apiKeyExpiring`: the warning that an API key lapses soon — which key (the
 * name the user gave it), the place it is bound to, the day it lapses — with
 * a link to the page where the keys are managed.
 *
 * Apart from the other e-mails because no flow of `@softistx/janus` issues
 * it: a daily sweep of the application reads `auth.apiKeys.expiring`, claims
 * each key with `markExpiryNotified`, and hands over the key, the place's
 * display name (only the application knows what `key.bound` names) and the
 * link. Only the key's `name` and `expiresAt` are read, never its hint.
 */
import { futureExpiresAt } from './expiry';
import type { ResolvedOptions } from './options';
import { field, localeFor, optionalField, send } from './send';
import type { JanusMail } from './types';

const METHOD = 'apiKeyExpiring';

/**
 * The day an API key lapses, as a long date in `locale` and `timeZone`:
 * `20 November 2026`, `20 novembre 2026`. A `TypeError` naming the method
 * for a time zone `Intl` does not know.
 *
 * ```ts
 * formatExpiresOn(new Date('2026-11-20T23:30:00Z'), 'fr', 'Europe/Paris'); // '21 novembre 2026'
 * ```
 */
export function formatExpiresOn(
	expiresAt: Date,
	locale: string,
	timeZone = 'UTC',
): string {
	let format: Intl.DateTimeFormat;
	try {
		format = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone });
	} catch {
		throw new TypeError(
			`janusMail.${METHOD}: timeZone must be an IANA time zone`,
		);
	}
	return format.format(expiresAt);
}

/** The API key expiry warning, over the resolved options. */
export function apiKeyExpiringMail(
	options: ResolvedOptions,
): Pick<JanusMail<string>, 'apiKeyExpiring'> {
	return {
		async apiKeyExpiring(to, expiring, sendOptions) {
			const locale = localeFor(options, to);
			const key =
				typeof expiring === 'object' && expiring !== null
					? (expiring as { key?: unknown }).key
					: undefined;
			const keyName = field(METHOD, key, 'name', 'key.name');
			const { expiresAt } = futureExpiresAt(
				METHOD,
				key,
				options.clock,
				'the key has already lapsed',
			);
			const passed = optionalField(METHOD, sendOptions, 'expiresOn');
			const timeZone = optionalField(METHOD, sendOptions, 'timeZone');
			return send(
				options,
				METHOD,
				field(METHOD, to, 'email'),
				{
					brand: options.brand,
					name: field(METHOD, to, 'name'),
					keyName,
					place: field(METHOD, expiring, 'place'),
					expiresOn: passed ?? formatExpiresOn(expiresAt, locale, timeZone),
					// The renderer checks the scheme.
					link: field(METHOD, expiring, 'link'),
					locale,
				},
				sendOptions,
			);
		},
	};
}
