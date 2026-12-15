import { guardRelations, guardStore } from '../stores/guard';
import { systemClock } from '../time/clock';
import { anyTypeAvatar } from './avatar';
import {
	type ApiKeysConfig,
	type InvitationsConfig,
	type JanusConfig,
	resolveConfig,
} from './config';
import { warnThrottleWindow } from './config/warn-throttle-window';
import { createContext } from './context';
import { register } from './copy-credentials/registry';
import { anyTypeChangeEmail } from './email-flows/any-type-change-email';
import { anyTypeResetPassword } from './email-flows/any-type-reset-password';
import { anyTypeVerifyEmail } from './email-flows/any-type-verify-email';
import { resolveEvents } from './events';
import { guardStores } from './outage';
import { refusePasskeysWithoutSlot } from './passkeys';
import { refusePhoneWithoutProof } from './phone';
import { assertApiKeyStore } from './port/assert-api-keys';
import { assertInvitationStore } from './port/assert-invitations';
import { assertStores } from './port/assert-stores';
import type { ApiKeyStore, InvitationStore } from './port/types';
import { sharedSurface } from './shared-api';
import { refuseSocialWithoutSlot } from './social';
import type { Checked, Janus } from './types';
import { typeApi } from './users';

/**
 * Wires the identities side over the stores the application opened. **Synchronous,
 * and does no I/O**: it connects to nothing.
 *
 * ```ts
 * // One user type
 * const auth = janus({
 *   user: z.object({ email: z.email(), name: z.string() }),
 *   password: { login: 'email' },
 *   store: createMemoryStores(),
 *   hasher: scryptHasher(),
 * });
 * const { user, token } = await auth.signUp({ email, name, password });
 *
 * // Several
 * const auth = janus({
 *   users: {
 *     patient: { schema: Patient, password: { login: 'email' } },
 *     staff: { schema: Staff, password: { login: 'email' }, session: { lifespan: '8h' } },
 *   },
 *   store, hasher,
 * });
 * await auth.staff.signIn({ email, password });
 * const current = await auth.authenticate(request, { type: 'staff' });
 * ```
 *
 * The types refuse first, on the offending key: a login or an e-mail that
 * names no required string field, a schema declaring a field `janus` sets, a
 * user type named like a method. What follows at run time is the net for
 * JavaScript callers, each a bare `TypeError` because only wiring produces one:
 * a store slot missing or incomplete; a password type with no hasher — there
 * is no silent fallback; two hashers claiming the same prefix, which would make
 * verification depend on the order they were listed in; a type with `social`
 * and no `store.socialLinks`; a type with `phone` over a users store that does
 * not keep `phoneVerifiedAt` (`store.users.phoneProof`).
 */
export function janus<const C extends JanusConfig>(
	config: C & Checked<C>,
): Janus<C> {
	const where = 'janus';
	const resolved = resolveConfig(config, where);
	warnThrottleWindow(resolved, where);
	const capabilities = assertStores(config.store, where);
	refuseSocialWithoutSlot(resolved, config.store, where);
	refusePasskeysWithoutSlot(resolved, config.store, where);
	refusePhoneWithoutProof(resolved, capabilities, where);

	const hasher = config.hasher ?? null;
	const verifiers = [
		...(hasher === null ? [] : [hasher]),
		...(config.verifiers ?? []),
	];
	const prefixes = new Set<string>();
	for (const verifier of verifiers) {
		if (typeof verifier?.prefix !== 'string' || verifier.prefix === '') {
			throw new TypeError(`${where}: every hasher needs a non-empty prefix`);
		}
		if (prefixes.has(verifier.prefix)) {
			throw new TypeError(
				`${where}: two hashers claim the prefix "${verifier.prefix}" — which one verifies would depend on their order`,
			);
		}
		prefixes.add(verifier.prefix);
	}

	const relations = config.relations ?? null;
	if (
		relations !== null &&
		typeof (relations as { deleteEntity?: unknown }).deleteEntity !== 'function'
	) {
		throw new TypeError(
			`${where}: relations must be a relation store — relations.deleteEntity is missing`,
		);
	}

	const { apiKeys, invitations } = wireOptionalStores(config, resolved, where);

	const context = createContext(
		resolved,
		guardStores(config.store),
		relations === null ? null : guardRelations(relations),
		capabilities,
		config.clock ?? systemClock,
		hasher,
		verifiers,
		resolveEvents(config.events, where),
		apiKeys,
		invitations,
	);

	const shared = sharedSurface(context, resolved, apiKeys, invitations);
	const types = Object.fromEntries(
		[...resolved.types.values()].map((type) => [
			type.name,
			typeApi(context, type),
		]),
	);

	// The one cast at the boundary: every field was validated against its
	// type's schema before any of these answers was built.
	const surface = resolved.single
		? { ...shared, ...types['user'] }
		: {
				...shared,
				...types,
				...anyTypeAvatar(context),
				...anyTypeChangeEmail(context),
				...anyTypeVerifyEmail(context),
				...anyTypeResetPassword(context),
			};
	register(surface, { context, store: config.store });
	return surface as unknown as Janus<C>;
}

/** The stores of the opt-in blocks `apiKeys` and `invitations`, each `null` without its block. */
function wireOptionalStores(
	config: JanusConfig,
	resolved: ReturnType<typeof resolveConfig>,
	where: string,
): { apiKeys: ApiKeyStore | null; invitations: InvitationStore | null } {
	return {
		apiKeys:
			resolved.apiKeys === null
				? null
				: wireApiKeyStore(config.apiKeys as ApiKeysConfig, where),
		invitations:
			resolved.invitations === null
				? null
				: wireInvitationStore(config.invitations as InvitationsConfig, where),
	};
}

/** The API key store, checked and guarded: an outage there is `STORE_FAILED` too. */
function wireApiKeyStore(config: ApiKeysConfig, where: string): ApiKeyStore {
	assertApiKeyStore(config.store, `${where}: apiKeys.store`);
	return guardStore('apiKeys', config.store);
}

/** The invitation store, checked and guarded: an outage there is `STORE_FAILED` too. */
function wireInvitationStore(
	config: InvitationsConfig,
	where: string,
): InvitationStore {
	assertInvitationStore(config.store, `${where}: invitations.store`);
	return guardStore('invitations', config.store);
}
