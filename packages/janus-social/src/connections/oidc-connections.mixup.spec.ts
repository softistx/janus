import { afterEach, describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { createConnections } from './oidc-connections';
import { begin, core, rig, tableSource } from './oidc-connections.fixtures';
import type { OidcConnection } from './types';

let current: ReturnType<typeof rig> | undefined;
const start = (...args: Parameters<typeof rig>) => {
	current = rig(...args);
	return current;
};
afterEach(() => current?.close());

const refused = async (run: Promise<unknown>) =>
	(await rejection(run)) as SocialError;

const perConnection = (connection: OidcConnection) =>
	`https://app.example.test/sso/${connection.id}/callback`;

describe('a redirect URI per connection', () => {
	test('each connection sends its own redirect URI, at the start and to the token endpoint', async () => {
		const r = start(['acme', 'globex'], { redirectUri: perConnection });
		const auth = core(r.connections);
		const acme = await begin(r, auth, 'acme');
		const globex = await begin(r, auth, 'globex');
		expect(new URL(acme.start.url).searchParams.get('redirect_uri')).toBe(
			'https://app.example.test/sso/acme/callback',
		);
		expect(new URL(globex.start.url).searchParams.get('redirect_uri')).toBe(
			'https://app.example.test/sso/globex/callback',
		);

		const done = await auth.social.complete({
			callback: r.connections.callback('acme', acme.callback),
			flow: acme.start.flow,
		});
		expect(done.status).toBe('signedIn');
		const token = r.fake.calls.find(
			(call) => call.host === 'idp-acme.test' && call.path === '/token',
		);
		expect(token?.form.get('redirect_uri')).toBe(
			'https://app.example.test/sso/acme/callback',
		);
	});

	test("a response that arrives at globex's callback is never redeemed at acme's provider", async () => {
		// The mix-up of softistx/nxgt-janus#975: the flow says acme, its state
		// matches, no `iss` comes back, and the code was issued by globex.
		const r = start(['acme', 'globex'], { redirectUri: perConnection });
		const auth = core(r.connections);
		const acme = await begin(r, auth, 'acme', 'code-issued-by-globex');
		const error = await refused(
			auth.social.complete({
				callback: r.connections.callback('globex', acme.callback),
				flow: acme.start.flow,
			}),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
		expect(r.calls('idp-globex.test', '/token')).toBe(0);
	});

	test('a callback the route did not bind is refused before any request', async () => {
		const r = start(['acme'], { redirectUri: perConnection });
		const auth = core(r.connections);
		const acme = await begin(r, auth, 'acme');
		const error = await refused(acme.run());
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
	});

	test('the bound copy leaves the given parameters alone', () => {
		const r = start(['acme'], { redirectUri: perConnection });
		const given = new URLSearchParams({ code: 'c', state: 's' });
		const bound = r.connections.callback('acme', given);
		expect(bound).not.toBe(given);
		expect(bound.toString()).toBe(given.toString());
	});

	test('a redirect URI that is not https is a TypeError naming the option, at resolve', async () => {
		const r = start(['acme'], { redirectUri: () => 'ftp://app.example.test' });
		const error = await rejection(r.connections.resolve('acme'));
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('"redirectUri"');
	});

	test('a redirect URI function that answers no string is a TypeError, and one that throws keeps its error', async () => {
		const answer = (() => 42) as unknown as () => string;
		const r = start(['acme'], { redirectUri: answer });
		expect(await rejection(r.connections.resolve('acme'))).toBeInstanceOf(
			TypeError,
		);
		const fault = new RangeError('mine');
		const thrower = start(['acme'], {
			redirectUri: () => {
				throw fault;
			},
		});
		expect(await rejection(thrower.connections.resolve('acme'))).toBe(fault);
	});

	test('an unbound refusal by the visitor is refused as the route\'s fault, not "denied"', async () => {
		const r = start(['acme'], { redirectUri: perConnection });
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.delete('code');
		callback.set('error', 'access_denied');
		const error = await refused(
			auth.social.complete({ callback, flow: begun.flow }),
		);
		expect(error.reason).toBe('refused');
		const again = await begin(r, auth, 'acme');
		again.callback.delete('code');
		again.callback.set('error', 'access_denied');
		const denied = await refused(
			auth.social.complete({
				callback: r.connections.callback('acme', again.callback),
				flow: again.start.flow,
			}),
		);
		expect(denied.reason).toBe('denied');
	});

	test('the option is a string or a function, checked at construction', () => {
		const source = tableSource(new Map());
		expect(() =>
			createConnections({ source, redirectUri: 42 as unknown as string }),
		).toThrow(TypeError);
	});

	test('callback() refuses anything but a provider name and URLSearchParams', () => {
		const r = start(['acme']);
		expect(() =>
			r.connections.callback('Not A Name', new URLSearchParams()),
		).toThrow(TypeError);
		expect(() =>
			r.connections.callback('acme', 'code=1' as unknown as URLSearchParams),
		).toThrow(TypeError);
	});
});

describe('one redirect URI for every connection', () => {
	test('a callback bound to another connection is refused', async () => {
		const r = start(['acme', 'globex']);
		const auth = core(r.connections);
		const acme = await begin(r, auth, 'acme');
		const error = await refused(
			auth.social.complete({
				callback: r.connections.callback('globex', acme.callback),
				flow: acme.start.flow,
			}),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
	});

	test('a callback bound to its own connection, or not bound, signs in', async () => {
		const r = start(['acme']);
		const auth = core(r.connections);
		const bound = await begin(r, auth, 'acme');
		const first = await auth.social.complete({
			callback: r.connections.callback('acme', bound.callback),
			flow: bound.start.flow,
		});
		expect(first.status).toBe('signedIn');
		expect((await (await begin(r, auth, 'acme')).run()).status).toBe(
			'signedIn',
		);
	});
});
