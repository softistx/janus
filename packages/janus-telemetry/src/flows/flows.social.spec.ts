import { describe, expect, it } from 'bun:test';
import { collect, rejection } from '../../test/collect';
import {
	callbackOf,
	email,
	password,
	socialSecrets,
	socialSetup,
} from './flows.fixtures';

describe('instrumentJanus() social', () => {
	it('traces start and a first sign-in with the provider only, and writes janus.social.signIn', async () => {
		const { auth } = socialSetup();
		let id = '';
		const { spans, logs } = await collect(async () => {
			const start = await auth.social.start({
				provider: 'google',
				returnTo: socialSecrets.returnTo,
			});
			const done = await auth.social.complete({
				callback: callbackOf(start.url),
				flow: start.flow,
			});
			if (done.status !== 'signedIn') throw new Error('expected a session');
			id = done.user.id;
		});

		expect(
			spans.find((span) => span.name === 'janus.social.start')?.attributes,
		).toMatchObject({ 'janus.social.provider': 'google' });
		const complete = spans.find(
			(span) => span.name === 'janus.social.complete',
		);
		expect(complete?.status).toBe('ok');
		expect(complete?.attributes).toMatchObject({
			'janus.user.type': 'user',
			'user.id': id,
			'janus.signIn.status': 'signedIn',
		});
		expect(
			logs.find((log) => log.name === 'janus.social.signIn')?.attributes,
		).toMatchObject({
			'user.id': id,
			'janus.social.provider': 'google',
			'janus.social.created': true,
			'janus.social.linked': true,
			'janus.social.replaced': false,
		});
	});

	it('traces link, completes it with the provider, and unlink writes its event', async () => {
		const { auth, answer } = socialSetup();
		answer.identity = { ...answer.identity, email: null, emailVerified: false };
		const { user, token } = await auth.signUp({ email, password });
		const current = await auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('expected a session');
		const { spans, logs } = await collect(async () => {
			const start = await auth.social.link(current, { provider: 'google' });
			const done = await auth.social.complete({
				callback: callbackOf(start.url),
				flow: start.flow,
				current,
			});
			expect(done.status).toBe('linked');
			const [link] = await auth.social.list(user);
			if (link === undefined) throw new Error('expected a link');
			await auth.social.unlink(user, {
				provider: 'google',
				accountId: link.accountId,
			});
			// An unlink of nothing deletes nothing and writes no event.
			await auth.social.unlink(user, {
				provider: 'google',
				accountId: link.accountId,
			});
		});

		for (const name of ['link', 'complete', 'unlink']) {
			expect(
				spans.find((span) => span.name === `janus.social.${name}`)?.attributes[
					'janus.social.provider'
				],
			).toBe('google');
		}
		const written = logs.filter((log) => log.name.startsWith('janus.social.'));
		expect(written.map((log) => [log.name, log.attributes])).toEqual([
			[
				'janus.social.linked',
				{
					'janus.user.type': 'user',
					'user.id': user.id,
					'janus.social.provider': 'google',
				},
			],
			[
				'janus.social.unlinked',
				{
					'janus.user.type': 'user',
					'user.id': user.id,
					'janus.social.provider': 'google',
				},
			],
		]);
	});

	it('leaves a refusal ok, logs its code and provider, and not the provider an unknown name', async () => {
		const { auth } = socialSetup();
		const { spans, logs } = await collect(async () => {
			await rejection(auth.social.start({ provider: 'nope' as never }));
			const start = await auth.social.start({ provider: 'google' });
			await rejection(
				auth.social.complete({ callback: callbackOf(start.url), flow: 'nope' }),
			);
		});

		const unknown = spans.find((span) => span.name === 'janus.social.start');
		expect(unknown?.status).toBe('ok');
		expect(unknown?.attributes['janus.refusal']).toBe(
			'SOCIAL_PROVIDER_UNKNOWN',
		);
		expect(unknown?.attributes['janus.social.provider']).toBeUndefined();
		const refused = logs.find((log) => log.name === 'janus.signIn.refused');
		expect(refused?.severity).toBe('warn');
		expect(refused?.attributes['janus.refusal']).toBe('FLOW_MISMATCH');
		expect(refused?.attributes['janus.signIn.social']).toBe(true);
	});

	it('fails the span of a provider that failed, and keeps the cause out', async () => {
		const { auth } = socialSetup();
		const { spans, all } = await collect(async () => {
			const start = await auth.social.start({ provider: 'github' });
			await rejection(
				auth.social.complete({
					callback: callbackOf(start.url),
					flow: start.flow,
				}),
			);
		});

		const complete = spans.find(
			(span) => span.name === 'janus.social.complete',
		);
		expect(complete?.status).toBe('error');
		expect(complete?.attributes['janus.error.code']).toBe('PROVIDER_ERROR');
		expect(JSON.stringify(all)).not.toContain(socialSecrets.cause);
	});
});
