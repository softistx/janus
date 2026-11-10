import { describe, expect, it } from 'bun:test';
import { invitationResolvers } from './index';
import { ISSUE, owner, SCOPE, setup } from './resolvers.fixtures';

describe('invitationResolvers: wiring', () => {
	const { auth } = setup();
	const allow = () => true;

	it('throws a TypeError for an auth with no invitations', () => {
		const plain = { cookie: auth.cookie } as never;
		expect(() =>
			invitationResolvers({ auth: plain, authorize: allow, answerCode: true }),
		).toThrow(TypeError);
		expect(() =>
			invitationResolvers({ auth: plain, authorize: allow, answerCode: true }),
		).toThrow('give janus() `invitations`');
	});

	it('throws a TypeError without authorize', () => {
		expect(() =>
			invitationResolvers({ auth, answerCode: true } as never),
		).toThrow('`authorize` is required');
	});

	it('throws a TypeError when the code would reach nobody', () => {
		expect(() => invitationResolvers({ auth, authorize: allow })).toThrow(
			'the code would reach nobody',
		);
		expect(() =>
			invitationResolvers({ auth, authorize: allow, answerCode: false }),
		).toThrow(TypeError);
	});

	it('answers the secondFactor branch: challenge, methods and passkeyOptions as JSON text or null', async () => {
		// Unreachable through the core: accepting drops a proved-first user's factor, and a new invitee has none.
		const invitation = (await owned()).invitation;
		const stub = (passkeyOptions?: Record<string, unknown>) =>
			invitationResolvers({
				auth: {
					cookie: auth.cookie,
					invitations: {
						accept: async () => ({
							status: 'secondFactor',
							challenge: 'chal',
							expiresAt: new Date(Date.UTC(2026, 10, 10)),
							methods: passkeyOptions ? ['totp', 'passkey'] : ['totp'],
							userId: 'u1',
							...(passkeyOptions ? { passkeyOptions } : {}),
							invitation,
						}),
					},
				} as never,
				authorize: allow,
				answerCode: true,
			});
		const ctx = { request: new Request('http://x.test') };
		const plain = await stub().Mutation.acceptInvitation(
			null,
			{ code: 'c' },
			ctx,
		);
		expect(plain).toMatchObject({
			status: 'secondFactor',
			challenge: 'chal',
			methods: ['totp'],
			passkeyOptions: null,
			invitationId: invitation.id,
			scope: invitation.scope,
		});
		expect(Object.keys(plain)).not.toContain('invitedBy');
		const keyed = await stub({ rpId: 'x' }).Mutation.acceptInvitation(
			null,
			{ code: 'c' },
			ctx,
		);
		expect(keyed).toMatchObject({
			methods: ['totp', 'passkey'],
			passkeyOptions: '{"rpId":"x"}',
		});
		expect(stub().InvitationAcceptResult.__resolveType(plain)).toBe(
			'InvitationSecondFactor',
		);
	});
});

/** A real invitation record, for the stub's answer. */
async function owned() {
	const h = setup();
	const { as } = await owner(h);
	const done = await h.ask(ISSUE, { s: SCOPE, e: 'grace@example.test' }, as);
	return {
		invitation: done.body.data?.['issueInvitation'].invitation as {
			id: string;
			scope: string;
		},
	};
}
