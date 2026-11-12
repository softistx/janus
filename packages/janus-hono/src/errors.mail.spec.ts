import { describe, expect, it } from 'bun:test';
import {
	EmailChangeNeedsProofError,
	MagicLinkDisabledError,
	MailThrottledError,
	TokenError,
} from '@softistx/janus';
import { Hono } from 'hono';
import { bodyOf, janusErrors, statusOf } from './errors';

const throttled = () =>
	new MailThrottledError(
		'magicLink.request: too many e-mails asked for this address — the last one sent still works; use it, or wait for the next window',
		{ userType: 'user', retryAfter: 840 },
	);

describe('janusErrors(), a request past its e-mails', () => {
	it('answers 429 with retryAfter and the Retry-After header', async () => {
		const app = new Hono().post('/sign-in/link', () => {
			throw throttled();
		});
		app.onError(janusErrors());

		const response = await app.request('/sign-in/link', { method: 'POST' });

		expect(response.status).toBe(429);
		expect(response.headers.get('retry-after')).toBe('840');
		expect(await response.json()).toEqual({
			code: 'MAIL_THROTTLED',
			retryAfter: 840,
		});
	});

	it('reads the same through bodyOf() and statusOf(), with no user type', () => {
		expect(statusOf('MAIL_THROTTLED')).toBe(429);
		expect(bodyOf(throttled())).toEqual({
			code: 'MAIL_THROTTLED',
			retryAfter: 840,
		});
	});
});

describe('janusErrors(), an app code past the user’s window', () => {
	const windowSpent = () =>
		new TokenError('CODE_INVALID', 'stepUp.confirm: too many codes tried', {
			attemptsLeft: 0,
			reason: 'throttled',
			retryAfter: 600,
		});

	it('answers 401 with attemptsLeft, retryAfter and the Retry-After header, never the reason', async () => {
		const app = new Hono().post('/step-up', () => {
			throw windowSpent();
		});
		app.onError(janusErrors());

		const response = await app.request('/step-up', { method: 'POST' });

		expect(response.status).toBe(401);
		expect(response.headers.get('retry-after')).toBe('600');
		expect(await response.json()).toEqual({
			code: 'CODE_INVALID',
			attemptsLeft: 0,
			retryAfter: 600,
		});
	});

	it('leaves a challenge’s own spent tries with attemptsLeft alone', () => {
		expect(
			bodyOf(new TokenError('CODE_INVALID', 'x', { attemptsLeft: 0 })),
		).toEqual({ code: 'CODE_INVALID', attemptsLeft: 0 });
	});
});

describe('janusErrors(), magic-link sign-in switched off', () => {
	it('answers 404 with the code', async () => {
		const app = new Hono().post('/sign-in/link', () => {
			throw new MagicLinkDisabledError(
				'magicLink.request: magic-link sign-in is disabled',
			);
		});
		app.onError(janusErrors());

		const response = await app.request('/sign-in/link', { method: 'POST' });

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ code: 'MAGIC_LINK_DISABLED' });
		expect(statusOf('MAGIC_LINK_DISABLED')).toBe(404);
	});
});

describe('an update refused for a factor holder', () => {
	it('answers 409 with the code', async () => {
		const app = new Hono().patch('/users/1', () => {
			throw new EmailChangeNeedsProofError('update: the user holds a passkey', {
				userId: 'u1',
				userType: 'patient',
			});
		});
		app.onError(janusErrors());

		const response = await app.request('/users/1', { method: 'PATCH' });

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			code: 'EMAIL_CHANGE_NEEDS_PROOF',
		});
	});
});
