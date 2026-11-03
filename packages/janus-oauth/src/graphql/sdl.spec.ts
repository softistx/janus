import { describe, expect, it } from 'bun:test';
import { buildSchema } from 'graphql';
import * as entry from './index';
import { oauthAdminTypeDefs, oauthTypeDefs } from './sdl';

const base = 'type Query { ping: String } type Mutation { noop: String }';

describe('the SDL', () => {
	it('ships as graphql/oauth.graphqls and graphql/oauth-admin.graphqls, byte for byte', async () => {
		const read = (name: string) =>
			Bun.file(new URL(`../../graphql/${name}`, import.meta.url)).text();
		expect(oauthTypeDefs).toBe(await read('oauth.graphqls'));
		expect(oauthAdminTypeDefs).toBe(await read('oauth-admin.graphqls'));
	});

	it('builds beside the app Query and Mutation, alone and with the admin part', () => {
		const schema = buildSchema(`${base} ${oauthTypeDefs}`);
		expect(Object.keys(schema.getQueryType()?.getFields() ?? {})).toEqual([
			'ping',
			'oauthRequest',
			'connectedApps',
		]);
		expect(Object.keys(schema.getMutationType()?.getFields() ?? {})).toEqual([
			'noop',
			'approveOAuthRequest',
			'denyOAuthRequest',
			'revokeConnectedApp',
		]);
		const full = buildSchema(`${base} ${oauthTypeDefs} ${oauthAdminTypeDefs}`);
		expect(
			full.getQueryType()?.getFields()['adminConnectedApps'],
		).toBeDefined();
		expect(
			full.getMutationType()?.getFields()['adminRevokeConnectedApp'],
		).toBeDefined();
	});
});

describe('the entry', () => {
	it('exports the type definitions and the resolvers factory', () => {
		expect(Object.keys(entry).sort()).toEqual([
			'oauthAdminTypeDefs',
			'oauthResolvers',
			'oauthTypeDefs',
		]);
	});
});
