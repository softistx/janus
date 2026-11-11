import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startMongo, type TestServer } from '../../test/server';
import { createMongoInvitations, syncMongoInvitations } from './index';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 120_000);

describe('createMongoInvitations(): a system invitation', () => {
	it('stores a system invitation (invitedBy null) through the validator and reads it back as null', async () => {
		const db = server.client.db('janusInvitationsSystem');
		await syncMongoInvitations(db);
		const at = new Date('2026-09-01T00:00:00.000Z');
		const record = {
			id: 'sys1',
			scope: 'org',
			email: 'admin@example.com',
			name: 'Admin',
			role: 'admin',
			locale: null,
			ref: null,
			type: null,
			codeHash: 'hs',
			invitedBy: null,
			status: 'pending' as const,
			version: 0,
			createdAt: at,
			updatedAt: at,
			expiresAt: at,
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
			revokedBy: null,
			resentBy: null,
		};
		const store = createMongoInvitations(db);
		expect(await store.insertInvitation(record)).toBe(true);
		const stored: unknown = await db.collection('invitations').findOne({});
		expect(stored).toHaveProperty('invitedBy', null);
		expect(await store.findInvitation('sys1')).toEqual(record);
		expect(await store.findInvitationByCodeHash('hs')).toEqual(record);
		const page = await store.listScopeInvitations('org', {
			status: null,
			first: 10,
			after: null,
		});
		expect(page.items.map((item) => item.invitedBy)).toEqual([null]);
		await db.dropDatabase();
	});
});
