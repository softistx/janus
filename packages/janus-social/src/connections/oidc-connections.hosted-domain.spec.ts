import { afterEach, describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { begin, core, rig } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (over: Record<string, unknown>, withUserinfo = false) => {
	current = rig(
		['acme'],
		{},
		{ acme: { emailTrust: 'claim', ...over } },
		[],
		withUserinfo ? ['acme'] : [],
	);
	return current;
};
afterEach(() => current?.close());

async function signIn(r: ReturnType<typeof rig>) {
	const flow = await begin(r, core(r.connections), 'acme');
	return flow.run();
}

describe('the hosted-domain check', () => {
	test('passes when hd matches, whatever the case', async () => {
		const r = start({ hostedDomain: 'acme.test' });
		r.server('acme').claims = { hd: 'ACME.test' };
		expect((await signIn(r)).status).toBe('signedIn');
	});

	test.each([
		['missing', undefined],
		['different', 'other.test'],
		['a number', 42],
		['an array', ['acme.test']],
		['a subdomain', 'sub.acme.test'],
		['a parent domain', 'test'],
		['padded', ' acme.test'],
		['dotted', 'acme.test.'],
	])('refuses an hd that is %s', async (_name, hd) => {
		const r = start({ hostedDomain: 'acme.test' });
		r.server('acme').claims = { hd };
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect((error.cause as Error).cause).toEqual({ check: 'hd' });
		expect(error.message).not.toContain('acme.test');
	});

	test('refuses a Kelvin-sign lookalike of the domain', async () => {
		const r = start({ hostedDomain: 'kaiser.test' });
		r.server('acme').claims = { hd: '\u212Aaiser.test' };
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
	});

	test('is not consulted when the field is unset', async () => {
		const r = start({});
		r.server('acme').claims = { hd: 'other.test' };
		expect((await signIn(r)).status).toBe('signedIn');
	});

	test('userinfo cannot supply hd', async () => {
		const r = start({ hostedDomain: 'acme.test', userinfo: true }, true);
		r.server('acme').claims = { hd: undefined };
		r.server('acme').userinfo = { hd: 'acme.test' };
		const error = (await rejection(signIn(r))) as SocialError;
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(r.calls('idp-acme.test', '/userinfo')).toBe(0);
	});

	test('sends the hd hint in the authorization URL', async () => {
		const r = start({ hostedDomain: 'Acme.test' });
		const flow = await begin(r, core(r.connections), 'acme');
		expect(new URL(flow.start.url).searchParams.get('hd')).toBe('acme.test');
	});

	test('sends no hint when the field is unset', async () => {
		const r = start({});
		const flow = await begin(r, core(r.connections), 'acme');
		expect(new URL(flow.start.url).searchParams.has('hd')).toBe(false);
	});
});
