import { afterEach, describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { begin, core, rig } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (...args: Parameters<typeof rig>) => {
	current = rig(...args);
	return current;
};
afterEach(() => current?.close());

const refused = async (run: Promise<unknown>) =>
	(await rejection(run)) as SocialError;

describe('requireIssParameter', () => {
	const strict = { acme: { requireIssParameter: true } };

	test('a response without iss is refused before the code is sent, though the server does not advertise it', async () => {
		const r = start(['acme'], {}, strict);
		const auth = core(r.connections);
		const error = await refused((await begin(r, auth, 'acme')).run());
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
	});

	test('an empty error parameter beside the code does not lift the requirement', async () => {
		const r = start(['acme'], {}, strict);
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.set('error', '');
		const error = await refused(
			auth.social.complete({ callback, flow: begun.flow }),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(error.reason).toBe('refused');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
	});

	test("a response with the connection's issuer signs in", async () => {
		const r = start(['acme'], {}, strict);
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.set('iss', 'https://idp-acme.test');
		const done = await auth.social.complete({ callback, flow: begun.flow });
		expect(done.status).toBe('signedIn');
	});

	test("a response with another connection's issuer is refused", async () => {
		const r = start(['acme', 'globex'], {}, strict);
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.set('iss', 'https://idp-globex.test');
		const error = await refused(
			auth.social.complete({ callback, flow: begun.flow }),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
		expect(r.calls('idp-acme.test', '/token')).toBe(0);
	});

	test('a refusal by the visitor stays "denied" without iss', async () => {
		const r = start(['acme'], {}, strict);
		const auth = core(r.connections);
		const { start: begun, callback } = await begin(r, auth, 'acme');
		callback.delete('code');
		callback.set('error', 'access_denied');
		const error = await refused(
			auth.social.complete({ callback, flow: begun.flow }),
		);
		expect(error.reason).toBe('denied');
	});
});

describe('advertisesIssParameter', () => {
	test('says whether the discovery document advertises the iss response parameter', async () => {
		const r = start(['acme', 'globex'], {}, {}, ['acme']);
		expect(
			await r.connections.advertisesIssParameter({
				issuer: 'https://idp-acme.test',
			}),
		).toBe(true);
		expect(
			await r.connections.advertisesIssParameter({
				issuer: 'https://idp-globex.test',
			}),
		).toBe(false);
	});

	test('an issuer that cannot be read is PROVIDER_ERROR, never false', async () => {
		const r = start(['acme']);
		const error = await refused(
			r.connections.advertisesIssParameter({ issuer: 'http://insecure.test' }),
		);
		expect(error.code).toBe('PROVIDER_ERROR');
	});

	test('a missing issuer is refused, never false', async () => {
		const r = start(['acme']);
		const none = {} as unknown as { issuer: string };
		expect(
			await rejection(r.connections.advertisesIssParameter(none)),
		).toBeInstanceOf(Error);
	});
});
