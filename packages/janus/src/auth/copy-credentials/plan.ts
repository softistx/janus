/**
 * Everything `copyCredentials` checks, before it writes anything. The plan it
 * answers holds the exact records to write, so the write step decides
 * nothing: a refusal can only come from here.
 */

import type { ResolvedType } from '../config';
import { type Context, findRecord } from '../context';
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
import { isActive } from '../second-factor/factor';
import { findProvider } from '../social/find-provider';
import { isFormerLink } from '../social/former-link';
import { proved } from './holds';
import type { Parsed } from './options';
import { CopyCredentialsRefusal } from './refusal';
import type { Registered } from './registry';
import type { CopyCredentialsReport } from './types';

type PasskeyCount = CopyCredentialsReport['passkeys'];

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
const noPasskeys: PasskeyCount = {
	copied: 0,
	skipped: 0,
	held: 0,
	conflicts: 0,
};

const userHandleOf = (userId: string): string =>
	Buffer.from(userId, 'utf8').toString('base64url');

/** Reads both users and refuses what cannot be copied; writes nothing. */
export async function plan(
	from: Registered,
	to: Registered,
	parsed: Parsed,
): Promise<Plan> {
	const sameStore = from.store === to.store;
	if (parsed.from.userId === parsed.to.userId && sameStore) {
		throw refuse('same-user', 'the source and the target are the same user');
	}
	if (from.context === to.context || sameStore) {
		throw refuse(
			'same-instance',
			'the source and the target are on the same instance: copying credentials is for two instances',
		);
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
	const sourceType = from.context.config.types.get(source.type);
	if (sourceType === undefined) {
		throw refuse(
			'source-missing',
			'the source user has a type its instance does not know',
		);
	}
	// Both sides must have proved the e-mail and the phone number they hold:
	// an unproved address is typed in by whoever registered it, so a copy
	// from or onto it would hand the credentials to a stranger.
	if (!proved(sourceType, source)) {
		throw refuse(
			'source-unproved',
			'the source user e-mail or phone number is not proved: only a user who proved them is a person to copy from',
		);
	}
	if (!proved(type, target)) {
		throw refuse(
			'target-unproved',
			'the target user e-mail or phone number is not proved: prove it first (verifyEmail, phoneCode.confirm)',
		);
	}

	const password = parsed.take.password
		? planPassword(to, source, target, type)
		: null;
	const factor = parsed.take.secondFactor
		? planSecondFactor(from.context, to.context, source, target)
		: null;
	const factorActive = factor?.write != null || isActive(target.secondFactor);
	const passkeys = parsed.take.passkeys
		? await planPasskeys(from.context, to.context, source, target, factorActive)
		: null;
	const links = parsed.take.socialLinks
		? await planLinks(from.context, to.context, source, target, type)
		: null;
	// A password or a link would let the target in with one factor where the
	// source needs two: never copy them past the source's second factor.
	if (
		isActive(source.secondFactor) &&
		!factorActive &&
		(password?.write != null || (links?.write.length ?? 0) > 0)
	) {
		throw refuse(
			'second-factor-required',
			'the source user has a second factor and the target would sign in without one: take the second factor too, or enrol one on the target user first',
		);
	}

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
			passkeys: passkeys?.count ?? noPasskeys,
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
	// The same first match as a sign-in reads the hash with.
	const verifier = to.context.verifiers.find((candidate) =>
		hash.startsWith(candidate.prefix),
	);
	if (verifier === undefined) {
		throw refuse(
			'password-unverifiable',
			'no verifier of the target instance reads the source hash — wire one in verifiers',
		);
	}
	return {
		state: 'copied',
		write: { hash, updatedAt: to.context.clock.now() },
	};
}

function planSecondFactor(
	from: Context,
	to: Context,
	source: UserRecord,
	target: UserRecord,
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
	return {
		state: 'copied',
		write: {
			method: 'totp',
			secret: seal(settings.sealer, opened.plain, target.id),
			confirmedAt: held.confirmedAt,
			lastStep: held.lastStep,
			recoveryCodes: [],
		},
		reset: true,
	};
}

async function planPasskeys(
	from: Context,
	to: Context,
	source: UserRecord,
	target: UserRecord,
	factorActive: boolean,
): Promise<{
	count: PasskeyCount;
	write: PasskeyRecord[];
}> {
	const held = (await from.store.passkeys?.listUserPasskeys(source.id)) ?? [];
	if (held.length === 0) return { count: noPasskeys, write: [] };
	if (to.config.passkeys === null || to.store.passkeys === undefined) {
		throw refuse(
			'passkeys-unconfigured',
			'the target instance has no passkeys wiring',
		);
	}
	const { settings, store } = requirePasskeys(to, where);
	const write: PasskeyRecord[] = [];
	let skipped = 0;
	let others = 0;
	let conflicts = 0;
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
			// Held by another user: theirs, left alone (never a refusal, so
			// that squatting an id cannot block a merge). Held by the target
			// with another key: left as it is, and reported.
			if (there.userId !== target.id) others += 1;
			else if (there.publicKey !== passkey.publicKey) conflicts += 1;
			else skipped += 1;
			continue;
		}
		write.push({
			...passkey,
			userId: target.id,
			rpId,
			userHandle: passkey.userHandle ?? userHandleOf(source.id),
		});
	}
	const counts = (copied: number): PasskeyCount => ({
		copied,
		skipped,
		held: others,
		conflicts,
	});
	if (write.length === 0) return { count: counts(0), write };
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
	return { count: counts(write.length), write };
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
		// A former link of the source's user signs nobody in: it stays behind.
		if (isFormerLink(link, source)) {
			skipped += 1;
			continue;
		}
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
		// Written for the target now: its own `socialLinksSince` must not take
		// the copy for a former link.
		const since = target.socialLinksSince;
		write.push({
			...link,
			userId: target.id,
			...(since !== undefined && isFormerLink(link, target)
				? { createdAt: since }
				: {}),
		});
	}
	return { count: { copied: write.length, skipped }, write };
}
