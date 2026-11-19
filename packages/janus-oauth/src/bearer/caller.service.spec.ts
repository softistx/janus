import { describe, expect, it } from 'bun:test';
import { issuer, resource, setup } from '../../test/flow';
import { protectedResource } from '../http/protected-resource';
import {
	type BearerServiceAccounts,
	type BearerServiceKey,
	bearerCaller,
} from './caller';

const mcp = protectedResource({ resource, issuer, scopes: ['read', 'write'] });
const owner = { type: 'account', id: 'a1' } as const;
const used = new Date('2026-09-01T00:00:00.000Z');

const serviceKey = (
	overrides: Partial<BearerServiceKey> = {},
): BearerServiceKey => ({
	id: 'svc-1',
	name: 'Mailer',
	scopes: ['write'],
	bound: owner,
	lastUsedAt: used,
	...overrides,
});

const accounts = (
	answer: Awaited<ReturnType<BearerServiceAccounts['authenticate']>>,
): BearerServiceAccounts => ({
	async authenticate() {
		return answer;
	},
});

const request = new Request('https://api.example.test/mcp', {
	headers: { authorization: 'Bearer sl_secret' },
});

describe('bearerCaller with service keys', () => {
	it('answers a service key as kind "service-key": no user, its owner, scopes, lastUsedAt and details', async () => {
		const { oauth } = setup();
		const callerOf = bearerCaller({
			accounts: accounts({
				via: 'serviceKey',
				apiKey: serviceKey({ details: { domains: ['example.org'] } }),
				scopes: ['write'],
				bound: owner,
			}),
			oauth,
			resource: mcp,
			serviceKeys: true,
		});
		const caller = await callerOf(request);
		expect(caller).toEqual({
			kind: 'service-key',
			id: 'svc-1',
			name: 'Mailer',
			userId: null,
			scopes: ['write'],
			authorizationDetails: [],
			bound: owner,
			lastUsedAt: used,
			details: { domains: ['example.org'] },
		});
	});

	it('leaves details off a service key whose stored details are null', async () => {
		const { oauth } = setup();
		const callerOf = bearerCaller({
			accounts: accounts({
				via: 'serviceKey',
				apiKey: serviceKey({ details: null }),
				scopes: ['write'],
				bound: owner,
			}),
			oauth,
			resource: mcp,
			serviceKeys: true,
		});
		const caller = await callerOf(request);
		expect(caller).toMatchObject({ kind: 'service-key', id: 'svc-1' });
		expect(caller).not.toHaveProperty('details');
	});

	it('still answers a user key as kind "api-key"', async () => {
		const { oauth } = setup();
		const callerOf = bearerCaller({
			accounts: accounts({
				via: 'apiKey',
				user: { id: 'user-1' },
				apiKey: { id: 'k', name: 'Laptop', scopes: ['read'], bound: null },
			}),
			oauth,
			resource: mcp,
			serviceKeys: true,
		});
		expect(await callerOf(request)).toMatchObject({
			kind: 'api-key',
			userId: 'user-1',
		});
	});

	it('refuses a session as before', async () => {
		const { oauth } = setup();
		const callerOf = bearerCaller({
			accounts: accounts({ via: 'session' }),
			oauth,
			resource: mcp,
			serviceKeys: true,
		});
		const caller = await callerOf(request);
		expect(caller).toBeInstanceOf(Response);
		expect((caller as Response).status).toBe(401);
	});

	it('asks the accounts for service keys only when opted in', async () => {
		const { oauth } = setup();
		const seen: unknown[] = [];
		const spy = {
			async authenticate(_request: Request, options: object) {
				seen.push(options);
				return null;
			},
		};
		await bearerCaller({
			accounts: spy as never,
			oauth,
			resource: mcp,
		})(request);
		await bearerCaller({
			accounts: spy as never,
			oauth,
			resource: mcp,
			serviceKeys: true,
		})(request);
		expect(seen).toEqual([{ apiKey: true }, { apiKey: true, service: true }]);
	});
});
