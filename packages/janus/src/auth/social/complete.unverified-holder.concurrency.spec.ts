import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	adaGoogle,
	callbackOf,
	signInThrough,
	social,
} from '../../../test/social';
import {
	interrupt,
	linkTheirs,
	squatted,
	tapped,
	theirs,
} from './complete.unverified-holder.fixtures';

async function replacing() {
	const { store, parts } = tapped();
	const harness = await squatted(
		social({ unverifiedHolder: 'replace', store }),
	);
	await linkTheirs(parts, harness.user.id);
	return { ...harness, parts };
}

type Harness = Awaited<ReturnType<typeof replacing>>;

/** Whether the sign-in that settled left its caller signed in. */
async function stillSignedIn(
	harness: Harness,
	settled: PromiseSettledResult<Awaited<ReturnType<typeof signInThrough>>>,
) {
	if (settled.status === 'rejected') return false;
	if (settled.value.status !== 'signedIn') return false;
	return (
		(await harness.auth.authenticate(bearer(settled.value.token))) !== null
	);
}

const steps = [
	['users', 'updateUser', 'before'],
	['users', 'updateUser', 'after'],
	['sessions', 'revokeUserSessions', 'after'],
	['socialLinks', 'listUserSocialLinks', 'after'],
	['socialLinks', 'deleteSocialLink', 'before'],
	['socialLinks', 'deleteSocialLink', 'after'],
] as const;

describe("social.complete with unverifiedHolder: 'replace', and a sign-in through a former link", () => {
	it.each(steps)(
		'leaves it no session when it arrives at %s.%s (%s)',
		async (part, method, when) => {
			const harness = await replacing();
			let former:
				| PromiseSettledResult<Awaited<ReturnType<typeof signInThrough>>>
				| undefined;
			const hook = interrupt(
				harness.parts[part] as unknown as Record<string, unknown>,
				method,
				when,
				async () => {
					[former] = await Promise.allSettled([
						signInThrough(harness, theirs, 'github'),
					]);
				},
			);

			expect(await signInThrough(harness, adaGoogle)).toMatchObject({
				status: 'signedIn',
				replaced: true,
			});
			expect(hook.ran).toBe(true);
			if (former === undefined) throw new Error('expected a sign-in');
			expect(await stillSignedIn(harness, former)).toBe(false);
		},
	);

	it.each([
		['users', 'findUser', 'after'],
		['sessions', 'insertSession', 'before'],
		['sessions', 'insertSession', 'after'],
	] as const)(
		'refuses one the replacement overtakes at %s.%s (%s)',
		async (part, method, when) => {
			const harness = await replacing();
			const start = await harness.auth.social.start({ provider: 'github' });
			harness.github.answer('c2', theirs);
			let owner: Awaited<ReturnType<typeof signInThrough>> | undefined;
			const hook = interrupt(
				harness.parts[part] as unknown as Record<string, unknown>,
				method,
				when,
				async () => {
					owner = await signInThrough(harness, adaGoogle);
				},
			);

			const refused = await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c2'),
					flow: start.flow,
				}),
			);

			expect(hook.ran).toBe(true);
			expect(refused).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
			expect((refused as { returnTo?: unknown }).returnTo).toBeUndefined();
			if (owner?.status !== 'signedIn') throw new Error('expected a session');
			expect(
				await harness.auth.authenticate(bearer(owner.token)),
			).not.toBeNull();
		},
	);

	it('takes back a link flow of theirs that attaches after the links were listed', async () => {
		const harness = await replacing();
		const start = await harness.auth.social.link(harness.current, {
			provider: 'github',
		});
		harness.github.answer('c2', { ...theirs, accountId: 'gh-second' });
		harness.clock.advance(1_000);
		// The replacement runs whole between the flow's read of the user and its
		// write of the link.
		const hook = interrupt(
			harness.parts.socialLinks as unknown as Record<string, unknown>,
			'insertSocialLink',
			'before',
			() => signInThrough(harness, adaGoogle),
		);

		const refused = await rejection(
			harness.auth.social.complete({
				callback: callbackOf(start, 'c2'),
				flow: start.flow,
				current: harness.current,
			}),
		);

		expect(hook.ran).toBe(true);
		expect(refused).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: true });
		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'google' },
		]);
	});
});
