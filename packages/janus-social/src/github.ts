/** `github`: GitHub through OAuth 2.0. */

import type { SocialProvider } from '@softistx/janus';
import { githubIdentity } from './github-identity';
import { oauth2Provider } from './oauth2';
import type { GithubOptions, SecretSource } from './options';
import { withFileSecret } from './secret-file';

/**
 * GitHub sign-in (an OAuth app or a GitHub App's user authorization). Asks for
 * `read:user` and `user:email`, with PKCE. The account is the numeric user id;
 * the e-mail is the **primary** address and only when GitHub marks it
 * **verified**, else `null`.
 */
export function github(options: SecretSource<GithubOptions>): SocialProvider {
	return oauth2Provider({
		...withFileSecret<GithubOptions>('github', options),
		authorizationEndpoint: 'https://github.com/login/oauth/authorize',
		tokenEndpoint: 'https://github.com/login/oauth/access_token',
		scopes: ['read:user', 'user:email'],
		identity: githubIdentity,
	});
}
