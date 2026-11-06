import { describe, expect, it } from 'bun:test';
import { DEVICE_COOKIE, deviceCookie, deviceFromCookieHeader } from './cookie';

describe('deviceFromCookieHeader()', () => {
	it('answers null without a header or without the cookie', () => {
		expect(deviceFromCookieHeader(null)).toBeNull();
		expect(deviceFromCookieHeader(undefined)).toBeNull();
		expect(deviceFromCookieHeader('theme=dark')).toBeNull();
	});

	it('finds the cookie among several', () => {
		expect(
			deviceFromCookieHeader(`theme=dark; ${DEVICE_COOKIE}=d1.abc; a=b`),
		).toBe('d1.abc');
	});

	it('counts an empty value as no token', () => {
		expect(deviceFromCookieHeader(`${DEVICE_COOKIE}=`)).toBeNull();
	});

	it('drops one pair of surrounding double quotes, as Hono does', () => {
		expect(deviceFromCookieHeader('janus-device="d1.abc"')).toBe('d1.abc');
		expect(deviceFromCookieHeader('janus-device=""')).toBeNull();
		expect(deviceFromCookieHeader('janus-device="')).toBe('"');
	});

	it('answers the raw value when a percent escape is malformed', () => {
		expect(deviceFromCookieHeader('janus-device=a%E0%A4%A')).toBe('a%E0%A4%A');
	});

	it('reads the cookie of the name given', () => {
		const header = 'janus-device=a; dev=b';
		expect(deviceFromCookieHeader(header, { name: 'dev' })).toBe('b');
		expect(deviceFromCookieHeader(header)).toBe('a');
	});
});

describe('deviceCookie()', () => {
	it('gives the strict defaults', () => {
		expect(deviceCookie('d1.abc')).toBe(
			'janus-device=d1.abc; Max-Age=34560000; Path=/; HttpOnly; Secure; SameSite=Lax',
		);
	});

	it('takes every option', () => {
		expect(
			deviceCookie('tok', {
				name: 'dev',
				domain: 'example.test',
				path: '/api',
				sameSite: 'None',
				secure: false,
				maxAge: 60,
			}),
		).toBe(
			'dev=tok; Max-Age=60; Domain=example.test; Path=/api; HttpOnly; SameSite=None',
		);
	});

	it('percent-encodes the token and rounds the age down', () => {
		expect(deviceCookie('d1.a b', { maxAge: 60.9 })).toBe(
			'janus-device=d1.a%20b; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax',
		);
	});

	it('refuses a maxAge a browser would not keep, naming the option', () => {
		for (const maxAge of [Number.NaN, Number.POSITIVE_INFINITY, -1, 34560001]) {
			expect(() => deviceCookie('t', { maxAge })).toThrow(RangeError);
			expect(() => deviceCookie('t', { maxAge })).toThrow(/maxAge.*34560000/);
		}
	});

	it('refuses an invalid name and the prefix terms', () => {
		const refused = (options: Parameters<typeof deviceCookie>[1]) =>
			expect(() => deviceCookie('t', options)).toThrow(TypeError);
		refused({ name: 'a b' });
		refused({ name: '' });
		refused({ name: '__Secure-d', secure: false });
		refused({ name: '__Host-d', secure: false });
		refused({ name: '__Host-d', path: '/auth' });
		refused({ name: '__Host-d', domain: 'example.test' });
		expect(() => deviceCookie('t', { name: 'a b' })).toThrow(
			/deviceCookie\(\).*name/,
		);
	});

	it('accepts a __Host- name that meets its terms', () => {
		expect(deviceCookie('t', { name: '__Host-d' })).toStartWith('__Host-d=t;');
		expect(deviceCookie('t', { name: '__Secure-d' })).toStartWith(
			'__Secure-d=t;',
		);
	});

	it('refuses a ;, CR or LF in an attribute', () => {
		for (const bad of ['a;b', 'a\rb', 'a\nb']) {
			expect(() => deviceCookie('t', { domain: bad })).toThrow(TypeError);
			expect(() => deviceCookie('t', { path: bad })).toThrow(/path/);
		}
	});

	it('accepts the bounds', () => {
		expect(deviceCookie('t', { maxAge: 0 })).toContain('Max-Age=0;');
		expect(deviceCookie('t', { maxAge: 34560000 })).toContain(
			'Max-Age=34560000;',
		);
	});

	it('round-trips with deviceFromCookieHeader()', () => {
		const pair = deviceCookie('a b;c').split(';')[0] as string;
		expect(deviceFromCookieHeader(pair)).toBe('a b;c');
	});
});
