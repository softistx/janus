import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	adaGoogle,
	callbackOf,
	password,
	social,
	verifiedMember,
} from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import type { SessionRecord, TokenRecord } from '../port/types';
import { codeAt, fromBase32, stepAt } from '../totp';
import { interrupt, tapped } from './complete.unverified-holder.fixtures';

const link = { provider: 'google', accountId: 'google-ada' } as const;

/** A verified member whose google account is already linked, one device known. */
async function linked(options: { secondFactor?: boolean } = {}) {
	const { store, parts } = tapped();
	const harness = social({ store, devices: true, ...options });
	const user = await verifiedMember(harness.auth);
	const signIn = async () => {
		const start = await harness.auth.social.start({ provider: 'google' });
		harness.google.answer('c1', adaGoogle);
		return harness.auth.social.complete(
			{ callback: callbackOf(start, 'c1'), flow: start.flow },
			{ device: null },
		);
	};
	await signIn();
	const links = parts.socialLinks;
	if (links === undefined) throw new Error('expected a link store');
	return { ...harness, parts, links, user, signIn };
}

/** Keeps the session the next sign-in writes, and unlinks just before it. */
function unlinkingBeforeTheSession(
	harness: Awaited<ReturnType<typeof linked>>,
) {
	const written: SessionRecord[] = [];
	interrupt(
		harness.parts.sessions,
		'insertSession',
		'before',
		async (record) => {
			written.push(record as SessionRecord);
			await harness.auth.social.unlink(harness.user, link);
		},
	);
	return written;
}

describe('social.complete: a link removed while the sign-in through it runs', () => {
	it('revokes the session, refuses, and reports no new device', async () => {
		const harness = await linked();
		const written = unlinkingBeforeTheSession(harness);
		harness.received.length = 0;

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'FLOW_MISMATCH',
			flowSpent: true,
		});

		const hash = written[0]?.tokenHash ?? '';
		const session = await harness.parts.sessions.findSessionByTokenHash(hash);
		expect(session?.revokedAt).toBeInstanceOf(Date);
		expect(harness.received.map((e) => e.type)).toEqual([
			'user.socialUnlinked',
		]);
	});

	it("refuses when the account is somebody else's by the time the session is written", async () => {
		const harness = await linked();
		const other = await harness.auth.signUp({
			email: 'g@example.test',
			name: 'G',
			password,
		});
		interrupt(harness.parts.sessions, 'insertSession', 'before', async () => {
			await harness.links.deleteSocialLink(
				harness.user.id,
				link.provider,
				link.accountId,
			);
			await harness.links.insertSocialLink({
				...link,
				userId: other.user.id,
				email: null,
				createdAt: harness.clock.now(),
			});
		});

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'FLOW_MISMATCH',
		});
	});

	it('spends the second-factor challenge it had issued, and refuses', async () => {
		const harness = await linked({ secondFactor: true });
		const { secret } = await harness.auth.secondFactor.enroll(harness.user);
		await harness.auth.secondFactor.activate(
			harness.user,
			codeAt(fromBase32(secret), stepAt(harness.clock.now())),
		);
		const issued: TokenRecord[] = [];
		const { insertToken } = harness.parts.tokens;
		harness.parts.tokens.insertToken = async (record) => {
			if (record.kind === 'secondFactor') {
				issued.push(record);
				await harness.auth.social.unlink(harness.user, link);
			}
			return insertToken(record);
		};

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'FLOW_MISMATCH',
		});

		expect(issued).toHaveLength(1);
		const token = await harness.parts.tokens.consumeToken(
			issued[0]?.tokenHash ?? '',
			'secondFactor',
			harness.clock.now(),
		);
		expect(token?.spentAt).toBeInstanceOf(Date);
	});

	it('takes the session back, and throws, when the link cannot be read again', async () => {
		const harness = await linked();
		const written: SessionRecord[] = [];
		interrupt(harness.parts.sessions, 'insertSession', 'before', (record) => {
			written.push(record as SessionRecord);
			harness.links.findSocialLink = async () => {
				throw new StoreFailure('links down', { cause: null });
			};
		});

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'STORE_FAILED',
		});

		const hash = written[0]?.tokenHash ?? '';
		const session = await harness.parts.sessions.findSessionByTokenHash(hash);
		expect(session?.revokedAt).toBeInstanceOf(Date);
	});

	it("throws the read's failure when the take-back fails too", async () => {
		const harness = await linked();
		interrupt(harness.parts.sessions, 'insertSession', 'before', () => {
			harness.links.findSocialLink = async () => {
				throw new StoreFailure('links down', { cause: null });
			};
			harness.parts.sessions.revokeSession = async () => {
				throw new StoreFailure('sessions down', { cause: null });
			};
		});

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'STORE_FAILED',
			message: 'links down',
		});
	});

	it('still refuses with FLOW_MISMATCH when the take-back fails', async () => {
		const harness = await linked();
		unlinkingBeforeTheSession(harness);
		harness.parts.sessions.revokeSession = async () => {
			throw new StoreFailure('sessions down', { cause: null });
		};

		expect(await rejection(harness.signIn())).toMatchObject({
			code: 'FLOW_MISMATCH',
		});
	});
});
