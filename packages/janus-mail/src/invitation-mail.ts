/**
 * `invitation`: an invitation to join an organisation, to the address the
 * application invited — who invited them, to which organisation, with which
 * role if any, and a link to the page that accepts it, valid until
 * `expiresAt`.
 *
 * Apart from the other e-mails because nothing in `@softistx/janus` issues
 * it: the application runs the invitation and hands over every field,
 * including the link, so no `links` entry builds it.
 */
import { expiresInFor } from './expiry';
import type { ResolvedOptions } from './options';
import { field, localeFor, send } from './send';
import type { JanusMail } from './types';

const METHOD = 'invitation';

/** `invitation.role`: absent, or a string — `''` when absent, so the template always has one. */
function roleOf(invitation: unknown): string {
	const role =
		typeof invitation === 'object' && invitation !== null
			? (invitation as { role?: unknown }).role
			: undefined;
	if (role === undefined) return '';
	if (typeof role !== 'string') {
		throw new TypeError(`janusMail.${METHOD}: role must be a string`);
	}
	return role;
}

/** `to.name`: absent, or a string — `undefined` when absent or empty, so the greeting is left out. */
function nameOf(to: unknown): string | undefined {
	const name =
		typeof to === 'object' && to !== null
			? (to as { name?: unknown }).name
			: undefined;
	if (name === undefined) return undefined;
	if (typeof name !== 'string') {
		throw new TypeError(`janusMail.${METHOD}: name must be a string`);
	}
	return name === '' ? undefined : name;
}

/** The invitation's e-mail, over the resolved options. */
export function invitationMail(
	options: ResolvedOptions,
): Pick<JanusMail<string>, 'invitation'> {
	return {
		async invitation(to, invitation, sendOptions) {
			const locale = localeFor(options, to);
			const invitee = nameOf(to);
			return send(
				options,
				METHOD,
				field(METHOD, to, 'email'),
				{
					brand: options.brand,
					inviter: field(METHOD, invitation, 'inviter'),
					organization: field(METHOD, invitation, 'organization'),
					role: roleOf(invitation),
					// The renderer checks the scheme.
					link: field(METHOD, invitation, 'link'),
					expiresIn: expiresInFor(
						METHOD,
						invitation,
						locale,
						sendOptions,
						options.clock,
					),
					...(invitee === undefined ? {} : { invitee }),
					locale,
				},
				sendOptions,
			);
		},
	};
}
