import type {
	NewSigningKey,
	PublicJwk,
	PublicSigningKey,
	SigningKeyRecord,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthSigningKeys } from '../collections';
import type { Sealed, Sealer } from './seal';

export type SigningKeyDocument = DocumentOf<typeof oauthSigningKeys>;

const date = (value: Date): Date => new Date(value.getTime());
const dateOrNull = (value: Date | null): Date | null =>
	value === null ? null : date(value);

/** Only the public members, one by one: a `d` that rode in on a public JWK is never stored. */
function publicMembers(
	jwk: Omit<PublicJwk, 'y' | 'd'> & { readonly y?: string | undefined },
): PublicJwk {
	return {
		kty: jwk.kty,
		crv: jwk.crv,
		x: jwk.x,
		...(jwk.y === undefined ? {} : { y: jwk.y }),
		kid: jwk.kid,
		alg: jwk.alg,
		use: jwk.use,
	};
}

export const documentId = (partition: string, kid: string): string =>
	JSON.stringify([partition, kid]);

/** The document for a new key: the private JWK only as `sealed`. */
export async function toSigningKeyDocument(
	key: NewSigningKey,
	partition: string,
	sealer: Sealer,
): Promise<SigningKeyDocument> {
	const sealed: Sealed = await sealer.seal(key.privateJwk, partition, key.kid);
	return {
		_id: documentId(partition, key.kid),
		partition,
		kid: key.kid,
		alg: key.alg,
		status: key.status,
		slot: key.status,
		publicJwk: publicMembers(key.publicJwk),
		sealed,
		createdAt: date(key.createdAt),
		activateAt: date(key.activateAt),
		activatedAt: dateOrNull(key.activatedAt),
		retiredAt: null,
		publishUntil: null,
	};
}

/** The port's public record: the sealed private JWK is not opened, so a lost master key does not stop it. */
export function toPublicSigningKey(
	doc: Omit<SigningKeyDocument, 'sealed'>,
): PublicSigningKey {
	return {
		kid: doc.kid,
		alg: doc.alg,
		status: doc.status,
		publicJwk: publicMembers(doc.publicJwk),
		createdAt: date(doc.createdAt),
		activateAt: date(doc.activateAt),
		activatedAt: dateOrNull(doc.activatedAt),
		retiredAt: dateOrNull(doc.retiredAt),
		publishUntil: dateOrNull(doc.publishUntil),
	};
}

/** The port's record: the private JWK decrypted, which throws when the master key is not the one that sealed it. */
export async function toSigningKey(
	doc: SigningKeyDocument,
	sealer: Sealer,
): Promise<SigningKeyRecord> {
	return {
		kid: doc.kid,
		alg: doc.alg,
		status: doc.status,
		publicJwk: publicMembers(doc.publicJwk),
		privateJwk: await sealer.open(doc.sealed, doc.partition, doc.kid),
		createdAt: date(doc.createdAt),
		activateAt: date(doc.activateAt),
		activatedAt: dateOrNull(doc.activatedAt),
		retiredAt: dateOrNull(doc.retiredAt),
		publishUntil: dateOrNull(doc.publishUntil),
	};
}
