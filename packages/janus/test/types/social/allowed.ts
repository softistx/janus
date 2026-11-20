/** What must keep compiling: no refusal lives below. */

import type { SocialCompleted, SocialFlowStart } from '../../../src/index';
import { clinic, mixed, one, request, resolving } from './fixtures';

async function allowedSocial() {
	// One social type: `type` is optional.
	const start = await one.social.start({
		provider: 'google',
		returnTo: '/home',
	});
	const shape: SocialFlowStart = start;
	const url: string = shape.url;
	const flow: string = shape.flow;
	const expiresAt: Date = shape.expiresAt;
	const setCookie: string = shape.setCookie;
	void [url, flow, expiresAt, setCookie];

	// A step-up: either part alone, or both; the proof is on every answer.
	await one.social.start({ provider: 'google', stepUp: { maxAge: 0 } });
	await one.social.start({
		provider: 'google',
		stepUp: { acrValues: ['mfa'], maxAge: 300 },
	});

	// A resolver: any provider name, known at request time.
	await resolving.social.start({ provider: 'any-tenant' });
	await mixed.social.start({ provider: 'google' });
	await mixed.social.start({ provider: 'any-tenant' });

	// Several: the type is named.
	await clinic.social.start({ type: 'guest', provider: 'github' });

	const current = await one.authenticate(request);
	if (current !== null) {
		await one.social.link(current, { provider: 'github' });
	}

	// Switching on `status` narrows the result.
	const result = await one.social.complete({
		callback: new URL('https://app.test/cb?code=c&state=s').searchParams,
		flow: start.flow,
		current,
		purpose: 'link',
	});
	const typed: SocialCompleted<
		typeof result extends { user: infer U } ? U : never
	> = result as never;
	void typed;
	switch (result.status) {
		case 'signedIn': {
			const token: string = result.token;
			const created: boolean = result.created;
			const linked: boolean = result.linked;
			const replaced: boolean = result.replaced;
			const returnTo: string | null = result.returnTo;
			const acr: string | null | undefined = result.stepUp?.acr;
			const authTime: Date | null | undefined = result.stepUp?.authTime;
			void [token, created, linked, replaced, returnTo, acr, authTime];
			break;
		}
		case 'linked': {
			const provider: string = result.link.provider;
			const email: string | null = result.link.email;
			void [provider, email];
			break;
		}
		default: {
			// No second factor configured: nothing else is possible.
			const never: never = result;
			void never;
		}
	}

	const links = await one.social.list('user-id');
	const first: string | undefined = links[0]?.accountId;
	void first;
	await one.social.unlink('user-id', { provider: 'google', accountId: 'a' });
	const linked: number = await one.social.countLinks({ provider: 'google' });
	void linked;
	const cookie: string = one.social.cookie.clear();
	void cookie;
}

export { allowedSocial };
