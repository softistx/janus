/** A client's identifier: a `client_id`, or the HTTPS URL of its metadata document. */
export type OAuthClientId = string;

/** A grant's id: a UUIDv7 minted by the server. */
export type OAuthGrantId = string;

/** `sha256` of a secret, hex: what a store holds and looks up by. */
export type SecretHash = string;
