import { describe, expect, it } from 'bun:test';
import { collect, rejection } from '../../test/collect';
import {
	callbackOf,
	email,
	password,
	setup,
	socialSecrets,
	socialSetup,
} from './flows.fixtures';

describe('instrumentJanus()', () => {
	it('writes no login, password, token or session id in any signal', async () => {
		const { auth } = setup();
		const secrets: string[] = [email, password];
		const { all } = await collect(async () => {
			const signedUp = await auth.patient.signUp({ email, password });
			const signedIn = await auth.patient.signIn({ email, password });
			secrets.push(signedUp.token, signedIn.token, signedIn.session.id);
			await rejection(auth.patient.signIn({ email, password: 'wrong horse' }));
			await auth.authenticate(
				new Request('https://x.test', {
					headers: { authorization: `Bearer ${signedIn.token}` },
				}),
			);
			await auth.patient.findByLogin(email);
			const verification = await auth.patient.verifyEmail.send(signedIn.user);
			secrets.push(verification.token);
			await auth.patient.verifyEmail.confirm(verification.token);
			const reset = await auth.patient.resetPassword.request(email);
			if (reset === null) throw new Error('the reset was not issued');
			secrets.push(reset.token);
			await auth.patient.resetPassword.confirm(
				reset.token,
				'reset horse battery',
			);
			const again = await auth.patient.signIn({
				email,
				password: 'reset horse battery',
			});
			secrets.push(again.token, again.session.id);
			await auth.signOut(
				new Request('https://x.test', {
					headers: { authorization: `Bearer ${again.token}` },
				}),
			);
			const last = await auth.patient.signIn({
				email,
				password: 'reset horse battery',
			});
			secrets.push(last.token, last.session.id);
			await auth.patient.changePassword(last.user, {
				current: 'reset horse battery',
				next: 'another horse battery',
			});
			await auth.patient.delete(last.user);
		});

		const written = JSON.stringify(all);
		for (const secret of secrets) expect(written).not.toContain(secret);
		for (const name of [
			'janus.email.verified',
			'janus.password.reset',
			'janus.signOut',
			'janus.password.changed',
			'janus.user.deleted',
		]) {
			expect(written).toContain(name);
		}
	});

	it('writes no token, address or password for a prepared sign-up or resend', async () => {
		const { auth } = setup();
		const secrets: string[] = [email, password];
		const { all } = await collect(async () => {
			const created = await (
				await auth.patient.signUp.prepare({ email, password })
			).send();
			if (created.status !== 'created') throw new Error('expected created');
			secrets.push(created.issued.token);
			const taken = await (
				await auth.patient.signUp.prepare({ email, password })
			).send();
			expect(taken.status).toBe('taken');
			const resent = await (
				await auth.patient.verifyEmail.prepare(email)
			).send();
			if (resent === null) throw new Error('expected a token');
			secrets.push(resent.token);
		});

		const written = JSON.stringify(all);
		for (const secret of secrets) expect(written).not.toContain(secret);
	});
});

describe('instrumentJanus() social', () => {
	it('writes no account id, e-mail, return path, callback, flow, URL or cause in any signal', async () => {
		const { auth, answer } = socialSetup();
		const secrets: string[] = [
			email,
			socialSecrets.accountId,
			'google-second-account',
			socialSecrets.cause,
			socialSecrets.returnTo,
			socialSecrets.code,
			socialSecrets.hint,
		];
		const { all, logs } = await collect(async () => {
			const start = await auth.social.start({
				provider: 'google',
				returnTo: socialSecrets.returnTo,
			});
			secrets.push(start.flow, start.url, start.setCookie);
			const done = await auth.social.complete({
				callback: callbackOf(start.url),
				flow: start.flow,
			});
			if (done.status !== 'signedIn') throw new Error('expected a session');
			const { user } = done;
			secrets.push(done.token);
			const current = await auth.authenticate(
				new Headers({ authorization: `Bearer ${done.token}` }),
			);
			if (current === null) throw new Error('expected a session');
			answer.identity = {
				accountId: 'google-second-account',
				email: null,
				emailVerified: false,
			};
			const linkStart = await auth.social.link(current, { provider: 'google' });
			secrets.push(linkStart.flow, linkStart.url);
			await auth.social.complete({
				callback: callbackOf(linkStart.url),
				flow: linkStart.flow,
				current,
			});
			await auth.social.unlink(user, {
				provider: 'google',
				accountId: 'google-second-account',
			});
			answer.identity = {
				accountId: socialSecrets.accountId,
				email,
				emailVerified: true,
			};
			// A provider that failed, a flow that is not the cookie's, an inactive user.
			const failing = await auth.social.start({
				provider: 'github',
				returnTo: socialSecrets.returnTo,
			});
			secrets.push(failing.flow);
			await rejection(
				auth.social.complete({
					callback: callbackOf(failing.url),
					flow: failing.flow,
				}),
			);
			await rejection(
				auth.social.complete({
					callback: callbackOf(start.url),
					flow: 'a-flow-that-is-not-one',
				}),
			);
			await auth.setActive(user, false);
			const again = await auth.social.start({
				provider: 'google',
				returnTo: socialSecrets.returnTo,
			});
			secrets.push(again.flow);
			await rejection(
				auth.social.complete({
					callback: callbackOf(again.url),
					flow: again.flow,
				}),
			);
		});

		const refusedInactive = logs.filter(
			(log) => log.attributes['janus.refusal'] === 'USER_INACTIVE',
		);
		expect(refusedInactive).toHaveLength(1);
		expect(refusedInactive[0]?.attributes['user.id']).toBeUndefined();
		const written = JSON.stringify(all);
		for (const secret of secrets) expect(written).not.toContain(secret);
		for (const name of [
			'janus.social.signIn',
			'janus.social.linked',
			'janus.social.unlinked',
			'janus.signIn.refused',
		]) {
			expect(written).toContain(name);
		}
	});
});
