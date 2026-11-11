import { describe, expect, it } from 'bun:test';
import { invitationResolvers } from './index';
import {
	ACCEPT,
	cookieOf,
	invited,
	owner,
	PREVIEW,
	password,
	setup,
} from './resolvers.fixtures';

const WHO = 'grace@example.test';

describe('invitationResolvers: preview', () => {
	it('previews anonymously, no-store, revealing no inviter, without spending the code', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { id, code } = await invited(h, WHO, as);
		const done = await h.ask(PREVIEW, { c: code });
		expect(done.headers.get('cache-control')).toBe('no-store');
		expect(done.body.data?.['invitationPreview']).toMatchObject({
			id,
			scope: 'acme',
			email: WHO,
			role: 'member',
			type: 'user',
			needsPassword: true,
		});
		const again = await h.ask(PREVIEW, { c: code });
		expect(again.body.errors).toBeUndefined();
	});

	it('names the scope organization through describeScope, and null when it names none', async () => {
		const calls: unknown[][] = [];
		const h = setup({
			resolvers: {
				describeScope: (scope, ctx) => {
					calls.push([scope, ctx.request instanceof Request]);
					return scope === 'acme' ? { name: 'Acme School' } : null;
				},
			},
		});
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const query = `query($c: String!) { invitationPreview(code: $c) { scope organization } }`;
		const done = await h.ask(query, { c: code });
		expect(done.body.errors).toBeUndefined();
		expect(done.body.data?.['invitationPreview']).toEqual({
			scope: 'acme',
			organization: 'Acme School',
		});
		expect(calls).toEqual([['acme', true]]);
	});

	it('answers organization null when describeScope answers null or is not given', async () => {
		const query = `query($c: String!) { invitationPreview(code: $c) { organization } }`;
		const none = setup({ resolvers: { describeScope: async () => null } });
		const a = await owner(none);
		const first = await invited(none, WHO, a.as);
		expect(
			(await none.ask(query, { c: first.code })).body.data?.[
				'invitationPreview'
			],
		).toEqual({ organization: null });
		const bare = setup();
		const b = await owner(bare);
		const second = await invited(bare, WHO, b.as);
		expect(
			(await bare.ask(query, { c: second.code })).body.data?.[
				'invitationPreview'
			],
		).toEqual({ organization: null });
	});

	it('fails the preview when describeScope throws', async () => {
		const h = setup({
			resolvers: {
				describeScope: () => {
					throw new Error('directory down');
				},
			},
		});
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const done = await h.ask(
			`query($c: String!) { invitationPreview(code: $c) { organization } }`,
			{ c: code },
		);
		expect(done.body.errors?.length).toBeGreaterThan(0);
		expect(done.body.data).toBeNull();
	});

	it('previews for a context with no request, and throws nothing', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const resolvers = invitationResolvers({
			auth: h.auth,
			authorize: () => true,
			answerCode: true,
		});
		const preview = await resolvers.Query.invitationPreview(null, { code }, {});
		expect(preview.email).toBe(WHO);
	});

	it('answers INVITATION_INVALID 400 for a code that names nothing', async () => {
		const h = setup();
		const done = await h.ask(PREVIEW, { c: 'nope' });
		expect(done.status).toBe(400);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
	});
});

describe('invitationResolvers: acceptInvitation', () => {
	it('signs a new invitee in: a cookie that signs the next request in, onAccepted called', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { id, code } = await invited(h, WHO, as);
		const done = await h.ask(ACCEPT, { c: code, p: password });
		expect(done.headers.get('cache-control')).toBe('no-store');
		expect(done.body.data?.['acceptInvitation']).toMatchObject({
			__typename: 'InvitationSignedIn',
			token: null,
			invitationId: id,
			scope: 'acme',
			role: 'member',
			newDevice: false,
			user: { email: WHO },
		});
		expect(done.cookies[0]).toStartWith(`${h.auth.cookie.name}=`);
		expect(done.cookies[0]).toContain('HttpOnly');
		expect(h.accepted).toHaveLength(1);
		const me = await h.ask('{ hello }', undefined, {
			cookie: cookieOf(done.cookies),
		});
		expect(me.status).toBe(200);
		const session = await h.auth.authenticate(
			new Request('http://x.test', {
				headers: { cookie: cookieOf(done.cookies) },
			}),
		);
		expect(session?.user.id).toBe(h.accepted[0]?.userId);
	});

	it('answers PASSWORD_REQUIRED 400 for a new invitee with none, and keeps the invitation', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const done = await h.ask(ACCEPT, { c: code });
		expect(done.status).toBe(400);
		expect(done.body.errors?.[0]?.extensions?.['code']).toBe(
			'PASSWORD_REQUIRED',
		);
		const retry = await h.ask(ACCEPT, { c: code, p: password });
		expect(retry.body.errors).toBeUndefined();
	});

	it('answers the token with answerToken: no cookie, no-store', async () => {
		const h = setup({ resolvers: { answerToken: true } });
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const done = await h.ask(ACCEPT, { c: code, p: password });
		const answer = done.body.data?.['acceptInvitation'];
		expect(answer.token.length).toBeGreaterThan(20);
		expect(done.cookies).toEqual([]);
		expect(done.headers.get('cache-control')).toBe('no-store');
	});

	it('answers InvitationSignIn for a proved user, with no cookie and no user id', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { user } = await h.auth.signUp({
			email: WHO,
			name: 'Grace',
			password,
		});
		await h.auth.verifyEmail.proveFirst(user);
		await h.auth.setPassword(user, password);
		const { id, code } = await invited(h, WHO, as);
		const done = await h.ask(ACCEPT, { c: code, p: 'ignored password' });
		expect(done.body.data?.['acceptInvitation']).toEqual({
			__typename: 'InvitationSignIn',
			invitationId: id,
			scope: 'acme',
			email: WHO,
		});
		expect(done.cookies).toEqual([]);
		expect(h.accepted[0]?.userId).toBe(user.id);
	});

	it('answers INVITATION_INVALID for a second accept', async () => {
		const h = setup();
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		await h.ask(ACCEPT, { c: code, p: password });
		const again = await h.ask(ACCEPT, { c: code, p: password });
		expect(again.status).toBe(400);
		expect(again.body.errors?.[0]?.extensions?.['code']).toBe(
			'INVITATION_INVALID',
		);
	});

	it('sets the device cookie with device: true', async () => {
		const h = setup({ device: true, resolvers: { device: true } });
		const { as } = await owner(h);
		const { code } = await invited(h, WHO, as);
		const done = await h.ask(ACCEPT, { c: code, p: password });
		expect(done.cookies).toHaveLength(2);
		expect(
			done.cookies.some(
				(c) => c.startsWith('__Host-device=') || c.includes('device'),
			),
		).toBe(true);
	});
});
