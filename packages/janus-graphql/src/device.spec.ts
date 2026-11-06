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

describe('deviceOf()', () => {
	it('answers null without a Cookie header or without the cookie', () => {
		expect(deviceOf(requestWith())).toBeNull();
		expect(deviceOf(requestWith('theme=dark'))).toBeNull();
	});

	it('finds the cookie among several', () => {
		const request = requestWith(`theme=dark; ${DEVICE_COOKIE}=d1.abc; a=b`);
		expect(deviceOf(request)).toBe('d1.abc');
	});

	it('counts an empty value as no token', () => {
		expect(deviceOf(requestWith(`${DEVICE_COOKIE}=`))).toBeNull();
	});

	it('reads the cookie of the name given', () => {
		const request = requestWith('janus-device=a; dev=b');
		expect(deviceOf(request, { name: 'dev' })).toBe('b');
		expect(deviceOf(request)).toBe('a');
	});
});

describe('sendDevice()', () => {
	it('queues the strict defaults', async () => {
		const [set, ...others] = await queued((r) => sendDevice(r, 'd1.abc'));
		expect(others).toEqual([]);
		expect(set).toBe(
			'janus-device=d1.abc; Max-Age=34560000; Path=/; HttpOnly; Secure; SameSite=Lax',
		);
	});

	it('takes every option', async () => {
		const [set] = await queued((r) =>
			sendDevice(r, 'tok', {
				name: 'dev',
				domain: 'example.test',
				path: '/api',
				sameSite: 'None',
				secure: false,
				maxAge: 60,
			}),
		);
		expect(set).toBe(
			'dev=tok; Max-Age=60; Domain=example.test; Path=/api; HttpOnly; SameSite=None',
		);
	});

	it('round-trips with deviceOf()', async () => {
		const [set] = await queued((r) => sendDevice(r, 'a b;c'));
		const pair = (set as string).split(';')[0] as string;
		expect(deviceOf(requestWith(pair))).toBe('a b;c');
	});
});
