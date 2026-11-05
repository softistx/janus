/** Reading a GitHub account: `GET /user` and `GET /user/emails`. */

import type { SocialIdentity } from '@softistx/janus';
import { providerError } from './failure';
import type { SocialFetch } from './options';

const API = 'https://api.github.com';

interface GithubUser {
	id?: unknown;
	name?: unknown;
	avatar_url?: unknown;
}

interface GithubEmail {
	email?: unknown;
	primary?: unknown;
	verified?: unknown;
}

async function get(
	fetch: SocialFetch,
	path: string,
	accessToken: string,
): Promise<unknown> {
	const answer = await fetch(`${API}${path}`, {
		headers: {
			accept: 'application/vnd.github+json',
			authorization: `Bearer ${accessToken}`,
			'user-agent': 'softistx-janus-social',
			'x-github-api-version': '2022-11-28',
		},
		redirect: 'manual',
	});
	if (!answer.ok) throw providerError(`GitHub ${path}`, 'refused');
	return answer.json();
}

/**
 * The account behind the access token. **The e-mail is the primary address,
 * and only when it is verified**: a verified secondary address is not the one
 * the account answers to, and an unverified one is anybody's claim. Without
 * such an address the identity has `email: null`.
 */
export async function githubIdentity(
	accessToken: string,
	fetch: SocialFetch,
): Promise<SocialIdentity> {
	const user = (await get(fetch, '/user', accessToken)) as GithubUser | null;
	const id = user?.id;
	if (typeof id !== 'number' || !Number.isSafeInteger(id)) {
		throw providerError('GitHub /user', 'refused');
	}
	const emails = await get(fetch, '/user/emails', accessToken);
	const primary = Array.isArray(emails)
		? (emails as GithubEmail[]).find(
				(entry) =>
					entry?.primary === true &&
					entry.verified === true &&
					typeof entry.email === 'string' &&
					entry.email !== '',
			)
		: undefined;
	const email = typeof primary?.email === 'string' ? primary.email : null;
	const name = typeof user?.name === 'string' ? user.name : undefined;
	const picture =
		typeof user?.avatar_url === 'string' ? user.avatar_url : undefined;
	return {
		accountId: String(id),
		email,
		emailVerified: email !== null,
		...(name === undefined ? {} : { name }),
		...(picture === undefined ? {} : { picture }),
	};
}
