/**
 * Everything `copyCredentials` checks, before it writes anything. The plan it
 * answers holds the exact records to write, so the write step decides
 * nothing: a refusal can only come from here.
 */

import type { ResolvedType } from '../config';
import { type Context, findRecord } from '../context';
import { assertCanHold } from '../passkeys/registration-options';
import { relyingPartyFor } from '../passkeys/relying-party';
import { requirePasskeys } from '../passkeys/wiring';
import type {
	PasskeyRecord,
	PasswordRecord,
	SecondFactorRecord,
	SocialLinkRecord,
	UserRecord,
} from '../port/types';
import { seal, tryUnseal } from '../sealing';
import {
	assertEmailProved,
	assertPhoneProved,
	isActive,
} from '../second-factor/factor';
import { findProvider } from '../social/find-provider';
import type { Parsed } from './options';
import { CopyCredentialsRefusal } from './refusal';
import type { Registered } from './registry';
import type { CopyCredentialsReport } from './types';

const where = 'copyCredentials';

const refuse = (
	reason: ConstructorParameters<typeof CopyCredentialsRefusal>[0],
	message: string,
) => new CopyCredentialsRefusal(reason, `${where}: ${message}`);

/** What to write, and what the report will say. */
export interface Plan {
	readonly target: UserRecord;
	readonly type: ResolvedType;
	readonly context: Context;
	readonly password: PasswordRecord | null;
	readonly secondFactor: SecondFactorRecord | null;
	readonly passkeys: readonly PasskeyRecord[];
	readonly links: readonly SocialLinkRecord[];
	readonly report: CopyCredentialsReport;
}

const none = { copied: 0, skipped: 0 } as const;

const userHandleOf = (userId: string): string =>
	Buffer.from(userId, 'utf8').toString('base64url');

/** Reads both users and refuses what cannot be copied; writes nothing. */
export async function plan(
	from: Registered,
	to: Registered,
	parsed: Parsed,
): Promise<Plan> {
	if (parsed.from.userId === parsed.to.userId && from.store === to.store) {
		throw refuse('same-user', 'the source and the target are the same user');
	}
	const source = await findRecord(from.context, parsed.from.userId, null);
	if (source === null)
		throw refuse('source-missing', 'the source user does not exist');
	const target = await findRecord(to.context, parsed.to.userId, null);
	if (target === null)
		throw refuse('target-missing', 'the target user does not exist');
	if (!source.active)
		throw refuse('source-disabled', 'the source user is disabled');
	if (!target.active)
		throw refuse('target-disabled', 'the target user is disabled');
	const type = to.context.config.types.get(target.type);
	if (type === undefined) {
		throw refuse(
			'target-missing',
			'the target user has a type its instance does not know',
		);
	}

	const password = parsed.take.password
		? planPassword(to, source, target, type)
		: null;
	const factor = parsed.take.secondFactor
		? planSecondFactor(from.context, to.context, source, target, type)
		: null;
	const factorActive = factor?.write != null || isActive(target.secondFactor);
	const passkeys = parsed.take.passkeys
		? await planPasskeys(
				from.context,
				to.context,
				source,
				target,
				type,
				factorActive,
			)
		: null;
	const links = parsed.take.socialLinks
		? await planLinks(from.context, to.context, source, target, type)
		: null;

	return {
		target,
		type,
		context: to.context,
		password: password?.write ?? null,
		secondFactor: factor?.write ?? null,
		passkeys: passkeys?.write ?? [],
		links: links?.write ?? [],
		report: {
			password: password?.state ?? 'not-taken',
			secondFactor: factor?.state ?? 'not-taken',
			recoveryCodesReset: factor?.reset ?? false,
			passkeys: passkeys?.count ?? none,
			socialLinks: links?.count ?? none,
		},
	};
}

function planPassword(
	to: Registered,
	source: UserRecord,
	target: UserRecord,
	type: ResolvedType,
): { state: CopyCredentialsReport['password']; write: PasswordRecord | null } {
	if (source.password === null) return { state: 'none', write: null };
	if (target.password !== null) {
		return {
			state:
				target.password.hash === source.password.hash
					? 'unchanged'
					: 'kept-target',
			write: null,
		};
	}
	const hash = source.password.hash;
	if (type.password === null) {
		throw refuse(
			'password-unsupported',
			'the target user type does not sign in with a password',
		);
	}
	if (
		!to.context.verifiers.some((verifier) => hash.startsWith(verifier.prefix))
	) {
		throw refuse(
			'password-unverifiable',
			'no verifier of the target instance reads the source hash — wire one in verifiers',
		);
	}
	return {
		state: 'copied',
		write: { hash, updatedAt: source.password.updatedAt },
	};
}

function planSecondFactor(
	from: Context,
	to: Context,
	source: UserRecord,
	target: UserRecord,
	type: ResolvedType,
): {
	state: CopyCredentialsReport['secondFactor'];
	write: SecondFactorRecord | null;
	reset: boolean;
} {
	const held = source.secondFactor;
	if (held === null || !isActive(held))
		return { state: 'none', write: null, reset: false };
	const settings = to.config.secondFactor;
	if (settings === null) {
		throw refuse(
			'second-factor-unconfigured',
			'the target instance has no secondFactor wiring',
		);
	}
	const opened =
		from.config.secondFactor === null
			? null
			: tryUnseal(
					from.config.secondFactor.sealer,
					held.secret,
					source.id,
					where,
				);
	if (opened === null) {
		throw refuse(
			'secret-unreadable',
			'the source second-factor secret does not open under the source instance keys for the source user',
		);
	}
	const current = target.secondFactor;
	if (current !== null && isActive(current)) {
		const mine = tryUnseal(settings.sealer, current.secret, target.id, where);
		if (mine !== null && mine.plain === opened.plain) {
			return { state: 'unchanged', write: null, reset: false };
		}
		throw refuse(
			'second-factor-differs',
			'the target user already has another second factor — remove it first',
		);
	}
	assertEmailProved(type, target, where, 'a second factor is copied');
	assertPhoneProved(type, target, where, 'a second factor is copied');
	return {
		state: 'copied',
		write: {
			method: 'totp',
			secret: seal(settings.sealer, opened.plain, target.id),
			confirmedAt: held.confirmedAt,
			lastStep: held.lastStep,
			recoveryCodes: [],
		},
		reset: held.recoveryCodes.length > 0,
	};
}

async function planPasskeys(
	from: Context,
	to: Context,
	source: UserRecord,
	target: UserRecord,
	type: ResolvedType,
	factorActive: boolean,
): Promise<{
	count: { copied: number; skipped: number };
	write: PasskeyRecord[];
}> {
	const held = (await from.store.passkeys?.listUserPasskeys(source.id)) ?? [];
	if (held.length === 0) return { count: none, write: [] };
	if (to.config.passkeys === null || to.store.passkeys === undefined) {
		throw refuse(
			'passkeys-unconfigured',
			'the target instance has no passkeys wiring',
		);
	}
	const { settings, store } = requirePasskeys(to, where);
	const write: PasskeyRecord[] = [];
	let skipped = 0;
	for (const passkey of held) {
		const rpId = passkey.rpId ?? from.config.passkeys?.rp.rpId;
		if (rpId === undefined || relyingPartyFor(settings, rpId) === null) {
			throw refuse(
				'passkey-rpid-unlisted',
				'a passkey belongs to a relying party the target instance does not list in passkeys.legacyRpIds, so it could never sign in',
			);
		}
		const there = await store.findPasskey(passkey.credentialId);
		if (there !== null) {
			if (there.userId !== target.id) {
				throw refuse(
					'passkey-held',
					'a passkey is already registered to another user of the target instance',
				);
			}
			skipped += 1;
			continue;
		}
		write.push({
			...passkey,
			userId: target.id,
			rpId,
			userHandle: passkey.userHandle ?? userHandleOf(source.id),
		});
	}
	if (write.length === 0) return { count: { copied: 0, skipped }, write };
	const existing = await store.listUserPasskeys(target.id);
	if (existing.length + write.length > settings.maxPerUser) {
		throw refuse(
			'passkey-limit',
			`the target user would hold more than ${settings.maxPerUser} passkeys`,
		);
	}
	if (!settings.firstFactor && !factorActive) {
		throw refuse(
			'passkey-needs-second-factor',
			'the target user would hold a passkey and no active second factor: take the second factor too, or turn passkeys.firstFactor on',
		);
	}
	// Inactive, unproved e-mail or phone: the same refusals as registering one.
	assertCanHold(target, type, where, true);
	return { count: { copied: write.length, skipped }, write };
}

async function planLinks(
	from: Context,
	to: Context,
	source: UserRecord,
	target: UserRecord,
	type: ResolvedType,
): Promise<{
	count: { copied: number; skipped: number };
	write: SocialLinkRecord[];
}> {
	const held =
		(await from.store.socialLinks?.listUserSocialLinks(source.id)) ?? [];
	if (held.length === 0) return { count: none, write: [] };
	const store = to.store.socialLinks;
	if (type.social === null || store === undefined) {
		throw refuse(
			'social-unconfigured',
			'the target user type has no social sign-in',
		);
	}
	const write: SocialLinkRecord[] = [];
	let skipped = 0;
	for (const link of held) {
		const provider = await findProvider(
			type.social,
			link.provider,
			to.config.staticProviderNames,
		);
		if (provider === null) {
			throw refuse(
				'social-provider-unknown',
				'a link belongs to a provider the target instance does not configure',
			);
		}
		const there = await store.findSocialLink(link.provider, link.accountId);
		if (there !== null) {
			if (there.userId !== target.id) {
				throw refuse(
					'social-link-held',
					'a social account is already linked to another user of the target instance',
				);
			}
			skipped += 1;
			continue;
		}
		write.push({ ...link, userId: target.id });
	}
	return { count: { copied: write.length, skipped }, write };
}
