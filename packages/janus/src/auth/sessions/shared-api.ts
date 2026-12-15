/**
 * What `janus()` answers whatever its user types: authenticating a request,
 * signing out, finding a user by id, the cookie, and collecting expired
 * sessions and one-time tokens.
 */

import { UnsupportedError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import {
	type AnyUser,
	type Context,
	findRecord,
	getRecord,
	idOf,
	toUser,
} from '../context';
import { hashSecret } from '../secrets';
import type {
	Principal,
	RequestLike,
	ServiceKeyAuthenticated,
	SharedApi,
} from '../types';
import { mergeAmr, ownOption, provenAmr, provenAt } from './amr';
import { authenticate } from './authenticate';
import { collectExpired } from './collect-expired';
import { cookieOf } from './cookie';
import { toSession } from './open-session';
import { presentedToken } from './presented-token';

/** `SharedApi`, degenericised: `janus()` casts it to the typed form once. */
export type InternalSharedApi = Omit<SharedApi<AnyUser>, 'authenticate'> & {
	authenticate(
		request: RequestLike,
		options?: {
			readonly type?: string;
			readonly apiKey?: boolean;
			readonly service?: boolean;
		},
	): Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null>;
};

/** How many times `sessions.reauthenticate` writes again after a racing write. */
const REAUTHENTICATE_ATTEMPTS = 10;

/** What `sessions.reauthenticate` was given, checked: any other key is a `TypeError`. */
function reauthenticationOf(
	options: unknown,
	now: Date,
	where: string,
): { amr: string[]; at: Date | undefined } {
	if (typeof options !== 'object' || options === null) {
		throw new TypeError(`${where}: options must be { amr, at }`);
	}
	for (const key of Object.keys(options)) {
		if (key !== 'amr' && key !== 'at') {
			throw new TypeError(
				`${where}: options.${key} is not an option — amr and at only`,
			);
		}
	}
	const amr = ownOption(options, 'amr', where);
	const at = ownOption(options, 'at', where);
	return {
		amr: amr === undefined ? [] : provenAmr(amr, where),
		at: at === undefined ? undefined : provenAt(at, now, where, 'options.at'),
	};
}

/** `auth.sessions`: one user's standing sessions, listed and revoked one by one. */
function sessionsApi(context: Context): InternalSharedApi['sessions'] {
	const { store, clock } = context;

	const standing = async (user: Parameters<typeof idOf>[0], where: string) => {
		const id = idOf(user);
		const list = store.sessions.listUserSessions;
		if (list === undefined) {
			throw new UnsupportedError(
				`${where}: store.sessions does not implement listUserSessions`,
				{ slot: 'sessions', operation: 'listUserSessions' },
			);
		}
		if (!isId(id)) return [];
		return list.call(store.sessions, id, clock.now());
	};

	return {
		async list(user) {
			const found = await standing(user, 'sessions.list');
			return found
				.map(toSession)
				.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
		},

		async revoke(user, sessionId) {
			const found = await standing(user, 'sessions.revoke');
			if (!found.some((session) => session.id === sessionId)) return false;
			return store.sessions.revokeSession(sessionId, clock.now());
		},

		async reauthenticate(user, sessionId, options) {
			const where = 'sessions.reauthenticate';
			const proof = reauthenticationOf(options, clock.now(), where);
			// The store writes the whole `amr`, so a write racing another
			// reauthenticate on the same session can drop its values. Each
			// writer re-reads after writing and writes again until its proof is
			// there. Best effort: a writer that is not this loop (a step-up
			// confirm) can still be overwritten by a stale read, which only
			// ever asks the user to prove again, never grants more.
			for (let attempt = 0; attempt < REAUTHENTICATE_ATTEMPTS; attempt++) {
				const session = (await standing(user, where)).find(
					(one) => one.id === sessionId,
				);
				if (session === undefined) return false;
				const wanted = Math.max(
					session.authenticatedAt.getTime(),
					(proof.at ?? clock.now()).getTime(),
				);
				const confirmed = await store.sessions.reauthenticateSession(
					session.id,
					new Date(wanted),
					mergeAmr(session.amr, proof.amr),
				);
				// Revoked between the read and the write: signed out, never brought back.
				if (confirmed === null) return false;
				const after = (await standing(user, where)).find(
					(one) => one.id === sessionId,
				);
				if (after === undefined) return false;
				if (
					after.authenticatedAt.getTime() >= wanted &&
					proof.amr.every((method) => (after.amr ?? []).includes(method))
				) {
					return true;
				}
			}
			throw new Error(
				`${where}: the session kept changing under the write; try again`,
			);
		},
	};
}

/** Everything `janus()` answers whatever its user types. */
export function sharedApi(context: Context): InternalSharedApi {
	const { store, clock, config } = context;

	return {
		async authenticate(request, options) {
			return authenticate(context, request, options);
		},

		async signOut(request) {
			const token = presentedToken(request, config.cookie.name);
			if (token === null) return false;

			const session = await store.sessions.findSessionByTokenHash(
				hashSecret(token),
			);
			if (session === null) return false;
			return store.sessions.revokeSession(session.id, clock.now());
		},

		async signOutEverywhere(user, options) {
			const id = idOf(user);
			if (!isId(id)) return 0;
			// An `except` that is no id this package minted names no session:
			// every session goes, as it would for an unknown one.
			const except =
				options?.except !== undefined && isId(options.except)
					? options.except
					: undefined;
			const issuedBefore = options?.issuedBefore;
			// A date that is none has no cut-off: the stores would disagree on what
			// it means, so refuse it rather than guess.
			if (
				issuedBefore !== undefined &&
				(!(issuedBefore instanceof Date) ||
					Number.isNaN(issuedBefore.getTime()))
			) {
				throw new TypeError(
					'signOutEverywhere: issuedBefore is not a valid Date',
				);
			}
			return issuedBefore === undefined
				? except === undefined
					? store.sessions.revokeUserSessions(id, clock.now())
					: store.sessions.revokeUserSessions(id, clock.now(), except)
				: store.sessions.revokeUserSessions(
						id,
						clock.now(),
						except,
						issuedBefore,
					);
		},

		sessions: sessionsApi(context),

		async findUser(id) {
			const record = await findRecord(context, id, null);
			return record === null ? null : toUser(context, record);
		},

		async getUser(id) {
			return toUser(context, await getRecord(context, id, null, 'getUser'));
		},

		cookie: cookieOf(context),

		async collectExpired() {
			return collectExpired(context);
		},

		types: [...config.types.keys()],
	};
}
