import type {
	NewSigningKey,
	PrivateJwk,
	PublicJwk,
	SigningKeyStatus,
} from '../../keys';
import { at } from '../fixtures';

/** A well-formed key by name: a store keeps the JWK members as written and checks none of them. */
export function keyOf(
	name: string,
	status: Extract<SigningKeyStatus, 'current' | 'next'> = 'current',
	overrides: Partial<NewSigningKey> = {},
): NewSigningKey {
	const publicJwk: PublicJwk = {
		kty: 'EC',
		crv: 'P-256',
		x: `x-${name}`,
		y: `y-${name}`,
		kid: name,
		alg: 'ES256',
		use: 'sig',
	};
	const privateJwk: PrivateJwk = { ...publicJwk, d: `d-${name}` };
	return {
		kid: name,
		alg: 'ES256',
		status,
		publicJwk,
		privateJwk,
		createdAt: at(-1_234),
		activateAt: at(status === 'next' ? 3_600_000 : -1_234),
		activatedAt: status === 'current' ? at(-1_234) : null,
		retiredAt: null,
		publishUntil: null,
		...overrides,
	};
}

/** Which statuses a store answers, by `kid`. */
export const statusOf = (
	keys: readonly { readonly kid: string; readonly status: string }[],
): Record<string, string> =>
	Object.fromEntries(keys.map((key) => [key.kid, key.status]));
