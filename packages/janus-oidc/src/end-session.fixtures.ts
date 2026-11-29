import type {
	OAuthServerOptions,
	SigningKeyRecord,
} from '@softistx/janus-oauth';
import { importJWK, SignJWT } from 'jose';
import { clientId, issuer, setup, tokensOf } from '../test/flow';
import type { OidcConfirmContext, OidcEndSessionContext } from './types';

export const back = 'https://client.example.test/bye';
export const fallback = 'https://id.example.test/signed-out';

export function hooks(result: 'ended' | 'otherUser' = 'ended') {
	const ended: OidcEndSessionContext[] = [];
	const confirmed: OidcConfirmContext[] = [];
	return {
		ended,
		confirmed,
		options: {
			endSession: async (ctx: OidcEndSessionContext) => {
				ended.push(ctx);
				return result;
			},
			confirm: (ctx: OidcConfirmContext) => {
				confirmed.push(ctx);
				return new Response('confirm', { status: 200 });
			},
			defaultRedirect: fallback,
		},
	};
}

export async function ready(
	result: 'ended' | 'otherUser' = 'ended',
	server: Partial<OAuthServerOptions> = {},
) {
	const h = hooks(result);
	const env = await setup({ endSession: h.options }, 'ES256', server);
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: ['https://client.example.test/callback'],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
		postLogoutRedirectUris: [back],
	});
	const tokens = await tokensOf(env);
	const idToken = tokens['id_token'] ?? '';
	const url = (params: Record<string, string>) =>
		`${env.provider.urls.endSession}?${new URLSearchParams(params)}`;
	const end = (request: Request) => {
		const handler = env.provider.endSession;
		if (handler === undefined) throw new Error('end-session not enabled');
		return handler(request);
	};
	return { ...env, ...h, idToken, url, end };
}

/** The harness `ready` builds. */
export type EndSessionEnv = Awaited<ReturnType<typeof ready>>;

/** An ID Token hint of this issuer addressed to two clients. */
export async function signTwoAudiences(key: SigningKeyRecord, sub: string) {
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	return new SignJWT({})
		.setProtectedHeader({ alg: key.alg, typ: 'JWT', kid: key.kid })
		.setIssuer(issuer)
		.setSubject(sub)
		.setAudience([clientId, 'client-2'])
		.setIssuedAt()
		.setExpirationTime('1m')
		.sign(secret);
}
