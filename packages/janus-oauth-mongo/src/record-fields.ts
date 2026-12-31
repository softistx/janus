// Field copies every record mapper shares: dates and lists are copied in both directions, so neither side can reach the other's.

export const date = (value: Date): Date => new Date(value.getTime());
export const dateOrNull = (value: Date | null): Date | null =>
	value === null ? null : date(value);

/** The OpenID fields a record or a document has, only those: an absent key stays absent. */
export const openId = (r: {
	readonly nonce?: string | undefined;
	readonly authTime?: Date | undefined;
	readonly amr?: readonly string[] | undefined;
	readonly acr?: string | undefined;
	readonly sid?: string | undefined;
}) => ({
	...(r.nonce === undefined ? {} : { nonce: r.nonce }),
	...(r.authTime === undefined ? {} : { authTime: date(r.authTime) }),
	...(r.amr === undefined ? {} : { amr: [...r.amr] }),
	...(r.acr === undefined ? {} : { acr: r.acr }),
	...(r.sid === undefined ? {} : { sid: r.sid }),
});

/** What the request's authentication parameters left (a copy), only those it has: an absent key stays absent. */
export const authenticationHints = (r: {
	readonly acrValues?: readonly string[] | undefined;
	readonly maxAge?: number | undefined;
	readonly prompt?: readonly string[] | undefined;
	readonly loginHint?: string | undefined;
}) => ({
	...(r.acrValues === undefined ? {} : { acrValues: [...r.acrValues] }),
	...(r.maxAge === undefined ? {} : { maxAge: r.maxAge }),
	...(r.prompt === undefined ? {} : { prompt: [...r.prompt] }),
	...(r.loginHint === undefined ? {} : { loginHint: r.loginHint }),
});

/** The DPoP key thumbprint of a token, only when it has one. */
export const jkt = (r: { readonly jkt?: string | undefined }) =>
	r.jkt === undefined ? {} : { jkt: r.jkt };

/** The chain of a token, only when it has one: a token older than chains has none. */
export const chain = (r: { readonly chainId?: string | undefined }) =>
	r.chainId === undefined ? {} : { chainId: r.chainId };

/** The DPoP key thumbprint a request or a code carries, only when it has one. */
export const dpopJkt = (r: { readonly dpopJkt?: string | undefined }) =>
	r.dpopJkt === undefined ? {} : { dpopJkt: r.dpopJkt };

/** The actor of a delegated access token (a copy), only when it has one. */
export const actor = (r: {
	readonly actor?:
		| { readonly sub: string; readonly clientId?: string | undefined }
		| undefined;
}) =>
	r.actor === undefined
		? {}
		: {
				actor: {
					sub: r.actor.sub,
					...(r.actor.clientId === undefined
						? {}
						: { clientId: r.actor.clientId }),
				},
			};
