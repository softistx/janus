import type { WantedLocales } from '@softistx/mail';

/**
 * Who an e-mail is for, besides the address: the name it greets, and the
 * locales they want, most wanted first — their stored locale, then their
 * `Accept-Language` when they are the visitor. Picked with `pickLocale`:
 * `fr-CA` sends `fr`, and nothing matching sends the fallback locale.
 */
export interface Recipient {
	readonly name: string;
	readonly locale?: WantedLocales;
}
