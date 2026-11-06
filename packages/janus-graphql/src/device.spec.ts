import { describe, expect, it } from 'bun:test';
import { DEVICE_COOKIE, deviceOf, sendDevice } from './device';
import { resendRenewed } from './renewal';

const requestWith = (cookie?: string) =>
	new Request('http://yoga.test/graphql', {
		headers: cookie === undefined ? {} : { cookie },
	});

/** The `Set-Cookie` values `sendDevice` queued, read the way `useJanus()` does. */
async function queued(send: (request: Request) => void): Promise<string[]> {
	const request = requestWith();
	send(request);
	const response = new Response();
	await resendRenewed({ request, response }, undefined);
	return response.headers.getSetCookie();
}

/**
 * The exact string `@softistx/janus-hono`'s `sendDevice` produces for the
 * token and options of the next spec (see its `device.spec.ts`): the two
 * literals must stay equal.
 */
const HONO_SET_COOKIE =
	'janus-device=d1.a%20b; Max-Age=60; Domain=example.test; Path=/auth; HttpOnly; Secure; SameSite=Strict';

describe('deviceOf()', () => {
	it('answers null without a Cookie header or without the cookie', () => {
		expect(deviceOf(requestWith())).toBeNull();
		expect(deviceOf(requestWith('theme=dark'))).toBeNull();
	});

	it('finds the cookie among several', () => {
		const request = requestWith(`theme=dark; ${DEVICE_COOKIE}=d1.abc; a=b`);
		expect(deviceOf(request)).toBe('d1.abc');
	});

	it('reads the cookie hono produced', () => {
		expect(deviceOf(requestWith(HONO_SET_COOKIE.split(';')[0] as string))).toBe(
			'd1.a b',
		);
	});
});

describe('sendDevice()', () => {
	it('gives the string hono gives', async () => {
		const [set] = await queued((r) =>
			sendDevice(r, 'd1.a b', {
				maxAge: 60,
				domain: 'example.test',
				path: '/auth',
				sameSite: 'Strict',
			}),
		);
		expect(set).toBe(HONO_SET_COOKIE);
	});

	it('round-trips with deviceOf()', async () => {
		const [set] = await queued((r) => sendDevice(r, 'a b;c'));
		const pair = (set as string).split(';')[0] as string;
		expect(deviceOf(requestWith(pair))).toBe('a b;c');
	});
});
