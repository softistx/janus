/**
 * `passkeyAdded` and `passkeyRemoved`: the notices of a passkey added to, or
 * removed from, the user's account — which passkey (the name the user gave
 * it), and when — linking to where the account is secured.
 *
 * Apart from the plain notices because of their `passkey` and `when`, which
 * the `user.passkeyAdded` and `user.passkeyRemoved` events carry (the
 * passkey) or stamp (`occurredAt`). The credential id is never read: only the
 * passkey's name reaches the template.
 */
import type { ResolvedOptions } from './options';
import { field, link, localeFor, send } from './send';
import type { JanusMail } from './types';

type PasskeyMails = Pick<JanusMail<string>, 'passkeyAdded' | 'passkeyRemoved'>;

/** The passkey notices, over the resolved options. */
export function passkeyMails(options: ResolvedOptions): PasskeyMails {
	const { brand, links } = options;
	const notice =
		(method: 'passkeyAdded' | 'passkeyRemoved') =>
		// Async, so a wrong argument rejects as the other methods' do.
		async (
			to: unknown,
			passkey: unknown,
		): ReturnType<PasskeyMails[typeof method]> =>
			send(options, method, field(method, to, 'email'), {
				brand,
				name: field(method, to, 'name'),
				passkeyName: field(
					method,
					(passkey as { passkey?: unknown } | null)?.passkey,
					'name',
				),
				when: field(method, passkey, 'when'),
				link: link(method, links.secureAccount(), 'secureAccount()'),
				locale: localeFor(options, to),
			});
	return {
		passkeyAdded: notice('passkeyAdded'),
		passkeyRemoved: notice('passkeyRemoved'),
	};
}
