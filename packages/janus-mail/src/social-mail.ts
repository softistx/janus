/**
 * `socialLinked` and `socialUnlinked`: the notices of a social account linked
 * to, or removed from, the user's account — which provider, and when —
 * linking to where the account is secured.
 *
 * Apart from the plain notices because of their `provider` and `when`, which
 * the `user.socialLinked` and `user.socialUnlinked` events carry (the
 * provider) or stamp (`occurredAt`), never a name or an address.
 */
import type { ResolvedOptions } from './options';
import { field, link, localeFor, send } from './send';
import type { JanusMail } from './types';

type SocialMails = Pick<JanusMail<string>, 'socialLinked' | 'socialUnlinked'>;

/** The social notices, over the resolved options. */
export function socialMails(options: ResolvedOptions): SocialMails {
	const { brand, links } = options;
	const notice =
		(method: 'socialLinked' | 'socialUnlinked') =>
		// Async, so a wrong argument rejects as the other methods' do.
		async (
			to: unknown,
			social: unknown,
		): ReturnType<SocialMails[typeof method]> =>
			send(options, method, field(method, to, 'email'), {
				brand,
				name: field(method, to, 'name'),
				provider: field(method, social, 'provider'),
				when: field(method, social, 'when'),
				link: link(method, links.secureAccount(), 'secureAccount()'),
				locale: localeFor(options, to),
			});
	return {
		socialLinked: notice('socialLinked'),
		socialUnlinked: notice('socialUnlinked'),
	};
}
