import { describe, expect, it } from 'bun:test';
import { buildSchema, Kind, parse, visit } from 'graphql';
import * as entry from './index';
import { oauthAdminTypeDefs, oauthTypeDefs } from './sdl';

const base = 'type Query { ping: String } type Mutation { noop: String }';

const NAMED = new Set<string>([
	Kind.OBJECT_TYPE_DEFINITION,
	Kind.INTERFACE_TYPE_DEFINITION,
	Kind.INPUT_OBJECT_TYPE_DEFINITION,
	Kind.ENUM_TYPE_DEFINITION,
	Kind.UNION_TYPE_DEFINITION,
	Kind.SCALAR_TYPE_DEFINITION,
	Kind.DIRECTIVE_DEFINITION,
	Kind.FIELD_DEFINITION,
	Kind.INPUT_VALUE_DEFINITION,
	Kind.ENUM_VALUE_DEFINITION,
]);

/**
 * The coordinates (`Type.field.arg`) of every SDL element without a
 * description: the SDL is the only documentation an agent reading the schema
 * gets. `extend type` blocks have no description of their own, so only their
 * fields are visited.
 */
function undescribed(sdl: string): string[] {
	const missing: string[] = [];
	const path: string[] = [];
	visit(parse(sdl), {
		enter(node) {
			if (!NAMED.has(node.kind) || !('name' in node) || !node.name) return;
			path.push(node.name.value);
			if (!('description' in node) || !node.description?.value.trim())
				missing.push(path.join('.'));
		},
		leave(node) {
			if (NAMED.has(node.kind) && 'name' in node && node.name) path.pop();
		},
	});
	return missing;
}

describe('the SDL', () => {
	it('describes every type, field and argument', () => {
		expect(undescribed('type A { b(c: Int): Int }')).toEqual([
			'A',
			'A.b',
			'A.b.c',
		]);
		expect(undescribed(oauthTypeDefs)).toEqual([]);
		expect(undescribed(oauthAdminTypeDefs)).toEqual([]);
	});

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
			'oauthDeviceRequest',
		]);
		expect(Object.keys(schema.getMutationType()?.getFields() ?? {})).toEqual([
			'noop',
			'approveOAuthRequest',
			'denyOAuthRequest',
			'revokeConnectedApp',
			'approveOAuthDeviceRequest',
			'denyOAuthDeviceRequest',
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
