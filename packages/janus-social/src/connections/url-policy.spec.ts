import { describe, expect, test } from 'bun:test';
import { addressesRefusal, urlRefusal } from './url-policy';

const refused = (url: string) => urlRefusal(new URL(url)) !== undefined;

describe('urlRefusal', () => {
	test('lets a public https host through, with a port and a path', () => {
		expect(
			urlRefusal(new URL('https://idp.acme.test:8443/.well-known/x?a=1')),
		).toBeUndefined();
		expect(urlRefusal(new URL('https://8.8.8.8/'))).toBeUndefined();
		expect(urlRefusal(new URL('https://[2606:4700::1111]/'))).toBeUndefined();
	});

	test('refuses http, other schemes and credentials', () => {
		expect(refused('http://idp.acme.test/')).toBe(true);
		expect(refused('ftp://idp.acme.test/')).toBe(true);
		expect(refused('https://user:pw@idp.acme.test/')).toBe(true);
		expect(refused('https://user@idp.acme.test/')).toBe(true);
	});

	const blocks: ReadonlyArray<[string, string, string]> = [
		['0.0.0.0/8', '0.0.0.0', '0.255.255.255'],
		['10/8', '10.0.0.0', '10.255.255.255'],
		['100.64/10', '100.64.0.0', '100.127.255.255'],
		['127/8', '127.0.0.0', '127.255.255.255'],
		['169.254/16', '169.254.0.0', '169.254.255.255'],
		['172.16/12', '172.16.0.0', '172.31.255.255'],
		['192.168/16', '192.168.0.0', '192.168.255.255'],
		['224/4', '224.0.0.0', '239.255.255.255'],
		['240/4', '240.0.0.0', '255.255.255.255'],
	];
	for (const [name, first, last] of blocks) {
		test(`refuses ${name} at both ends`, () => {
			expect(refused(`https://${first}/`)).toBe(true);
			expect(refused(`https://${last}/`)).toBe(true);
		});
	}

	test('lets the addresses just outside each block through', () => {
		for (const ip of [
			'9.255.255.255',
			'11.0.0.0',
			'100.63.255.255',
			'100.128.0.0',
			'126.255.255.255',
			'128.0.0.0',
			'169.253.255.255',
			'169.255.0.0',
			'172.15.255.255',
			'172.32.0.0',
			'192.167.255.255',
			'192.169.0.0',
			'223.255.255.255',
		]) {
			expect(urlRefusal(new URL(`https://${ip}/`))).toBeUndefined();
		}
	});

	test('refuses the cloud metadata address', () => {
		expect(refused('https://169.254.169.254/latest/meta-data')).toBe(true);
	});

	test('refuses IPv6 loopback, unspecified, ULA, link-local, multicast', () => {
		for (const host of [
			'[::1]',
			'[::]',
			'[fc00::1]',
			'[fdff:ffff::1]',
			'[fe80::1]',
			'[febf::1]',
			'[ff02::1]',
			'[2001:db8::1]',
			'[2001::1]',
			'[2001:2::1]',
			'[2001:10::1]',
			'[2001:20::1]',
		]) {
			expect(refused(`https://${host}/`)).toBe(true);
		}
		expect(refused('https://[fec0::1]/')).toBe(true);
		expect(refused('https://[fbff::1]/')).toBe(false);
		expect(refused('https://[fe00::1]/')).toBe(false);
	});

	test('refuses IPv4 wrapped in IPv6, dotted and hex forms', () => {
		for (const host of [
			'[::ffff:127.0.0.1]',
			'[::ffff:7f00:1]',
			'[::ffff:10.0.0.1]',
			'[::ffff:a9fe:a9fe]',
			'[::127.0.0.1]',
			'[::7f00:1]',
			'[0:0:0:0:0:ffff:c0a8:1]',
		]) {
			expect(refused(`https://${host}/`)).toBe(true);
		}
		expect(refused('https://[::ffff:8.8.8.8]/')).toBe(false);
	});

	test('refuses SIIT, 3fff::/20 and 6to4 relay anycast', () => {
		expect(refused('https://[::ffff:0:7f00:1]/')).toBe(true);
		expect(refused('https://[::ffff:0:10.0.0.1]/')).toBe(true);
		expect(refused('https://[::ffff:0:808:808]/')).toBe(false);
		expect(refused('https://[3fff::1]/')).toBe(true);
		expect(refused('https://[3fff:fff:ffff::1]/')).toBe(true);
		expect(refused('https://[3fff:1000::1]/')).toBe(false);
		expect(refused('https://192.88.99.1/')).toBe(true);
		expect(refused('https://192.88.98.1/')).toBe(false);
	});

	test('refuses NAT64 and 6to4 that embed a private IPv4', () => {
		expect(refused('https://[64:ff9b::7f00:1]/')).toBe(true);
		expect(refused('https://[64:ff9b::a9fe:a9fe]/')).toBe(true);
		expect(refused('https://[64:ff9b::808:808]/')).toBe(false);
		expect(refused('https://[2002:7f00:1::]/')).toBe(true);
		expect(refused('https://[2002:c0a8:101::1]/')).toBe(true);
		expect(refused('https://[2002:808:808::1]/')).toBe(false);
	});

	test('sees the address the parser canonicalised from decimal, octal and hex', () => {
		expect(new URL('https://2130706433/').hostname).toBe('127.0.0.1');
		for (const url of [
			'https://2130706433/',
			'https://0177.0.0.1/',
			'https://0x7f.0.0.1/',
			'https://0x7f000001/',
			'https://127.1/',
			'https://017700000001/',
			'https://2852039166/',
		]) {
			expect(refused(url)).toBe(true);
		}
	});

	test('refuses localhost, its subdomains, a trailing dot and single-label hosts', () => {
		for (const host of [
			'localhost',
			'localhost.',
			'LOCALHOST',
			'app.localhost',
			'a.b.localhost.',
			'intranet',
			'intranet.',
			'db',
		]) {
			expect(refused(`https://${host}/`)).toBe(true);
		}
		expect(refused('https://idp.acme.test./')).toBe(false);
		expect(refused('https://localhost.example.com/')).toBe(false);
	});

	test('refuses an IP literal with a trailing dot', () => {
		expect(refused('https://127.0.0.1./')).toBe(true);
	});

	describe('allowUrl', () => {
		test('narrows: false refuses a host the policy allows', () => {
			const url = new URL('https://idp.acme.test/');
			expect(urlRefusal(url, () => false)).toBe('allowUrl');
			expect(
				urlRefusal(url, (u) => u.hostname === 'idp.acme.test'),
			).toBeUndefined();
		});

		test('cannot widen: true does not lift a refusal, and is not even asked', () => {
			let asked = 0;
			const yes = () => {
				asked += 1;
				return true;
			};
			expect(urlRefusal(new URL('https://127.0.0.1/'), yes)).toBe('address');
			expect(urlRefusal(new URL('http://idp.acme.test/'), yes)).toBe('scheme');
			expect(asked).toBe(0);
		});

		test('a non-boolean answer refuses', () => {
			expect(
				urlRefusal(
					new URL('https://idp.acme.test/'),
					(() => undefined) as never,
				),
			).toBe('allowUrl');
		});
	});
});

describe('addressesRefusal', () => {
	test('passes when every answer is public', () => {
		expect(addressesRefusal(['8.8.8.8', '2606:4700::1111'])).toBeUndefined();
	});

	test('refuses a mixed answer, an empty one and an unreadable one', () => {
		expect(addressesRefusal(['8.8.8.8', '10.0.0.5'])).toBe('address');
		expect(addressesRefusal(['2606:4700::1111', '::ffff:127.0.0.1'])).toBe(
			'address',
		);
		expect(addressesRefusal([])).toBe('empty');
		expect(addressesRefusal(['not-an-ip'])).toBe('address');
	});
});
