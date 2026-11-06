/**
 * What the default `invitation` e-mail says about the role: " as Editor",
 * " en tant que Editor" after the organisation's name, or nothing when the
 * invitation has no role — so the sentence reads whole either way.
 *
 * A map written here, not a message in `mail/locales/*.json`, for the reason
 * `./no-location` gives: whether a role was given is known only at send
 * time. Keyed by `JanusMailLocale`, so a locale added to the build without
 * its text here is a compile error.
 */
import type { JanusMailLocale } from './generated/locales';

/** The words before the role, by built locale, with the space they follow. */
const BEFORE_ROLE: Readonly<Record<JanusMailLocale, string>> = Object.freeze({
	en: ' as ',
	fr: ' en tant que ',
});

/**
 * The role as the e-mail's sentence takes it in `locale` — the one `localeFor`
 * picked — else in its language, else in `en`; `''` for no role.
 */
export function roleSuffix(role: string, locale: string): string {
	if (role === '') return '';
	const key = Object.hasOwn(BEFORE_ROLE, locale)
		? (locale as JanusMailLocale)
		: (new Intl.Locale(locale).language as string);
	const before = Object.hasOwn(BEFORE_ROLE, key)
		? BEFORE_ROLE[key as JanusMailLocale]
		: BEFORE_ROLE.en;
	return `${before}${role}`;
}
