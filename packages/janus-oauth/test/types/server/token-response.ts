/**
 * What the token response and its hook context refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import type {
	OAuthTokenResponse,
	OAuthTokenResponseContext,
} from '../../../src/index';

// A token response may carry no refresh token: narrow it before using it.
declare const answer: OAuthTokenResponse;
// @ts-expect-error refresh_token is optional, and absent when none was minted
void answer.refresh_token.length;

// The hook context says `null` when none was minted: narrow it too.
export const hook = (context: OAuthTokenResponseContext) => {
	// @ts-expect-error refreshToken is a string or null
	void context.tokens.refreshToken.length;
	return {};
};
