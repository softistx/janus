import { JanusError, StoreFailure } from '@softistx/janus';
import type {
	OAuthOptionalStoreMethod,
	OAuthStoreMethod,
} from '../../store/methods';
import type { OAuthStore } from '../../store/types';
import { isOurs, rejects } from '../assert';
import {
	accessOf,
	approvalOf,
	at,
	clientOf,
	codeOf,
	deviceOf,
	grantOf,
	HOUR,
	hashOf,
	refreshOf,
	requestOf,
} from '../fixtures';
import type { OAuthStoreCase } from '../types';

/**
 * For each method, a store that cannot answer must **reject** — never
 * `null`, `false`, `0`, `[]` or `absent`. Each case first seeds what the
 * call reads, so a swallowed failure answers something false: a store that
 * answers "absent" for an outage refuses every client without a word.
 */
function outage(
	method: OAuthStoreMethod | OAuthOptionalStoreMethod,
	call: (store: OAuthStore) => Promise<unknown>,
	optional: boolean | 'device' | 'refreshReuse' | 'chainRevocation' = false,
): OAuthStoreCase {
	return {
		id: `outage.${method}`,
		group: 'outage',
		name: `${method} rejects when the store cannot answer — never null, false, 0, [] or absent`,
		// A method of a store without the capability is reported skipped, not passed.
		needs: typeof optional === 'string' ? ['faults', optional] : 'faults',
		async run({ store, faults }) {
			if (
				optional === true &&
				store[method as OAuthOptionalStoreMethod] === undefined
			)
				return;
			const grant = grantOf();
			await store.upsertClient(clientOf());
			await store.insertAuthorizationRequest(requestOf());
			await store.insertOAuthCode(codeOf());
			await store.upsertGrant(grant);
			await store.insertAccessToken(accessOf(grant, 'a'));
			await store.insertRefreshToken(refreshOf(grant, 'a'));
			await store.insertDeviceAuthorization?.(deviceOf());
			await faults?.fail(method);

			const error = await rejects(
				call(store),
				`${method} under an outage should reject`,
			);
			if (
				error instanceof JanusError ||
				(error as { name?: unknown })?.name === 'StoreFailure'
			) {
				isOurs(
					error,
					StoreFailure,
					'StoreFailure',
					`${method} under an outage`,
				);
			}
		},
	};
}

const grant = grantOf();

export const oauthStoreOutageCases: readonly OAuthStoreCase[] = [
	outage('upsertClient', (s) => s.upsertClient(clientOf())),
	outage('findClient', (s) => s.findClient('client-1')),
	outage('deleteClient', (s) => s.deleteClient('client-1')),
	outage('insertAuthorizationRequest', (s) =>
		s.insertAuthorizationRequest(requestOf({ id: 'req-2' })),
	),
	outage('findAuthorizationRequest', (s) =>
		s.findAuthorizationRequest('req-1'),
	),
	outage('consumeAuthorizationRequest', (s) =>
		s.consumeAuthorizationRequest('req-1', at(0)),
	),
	outage('insertOAuthCode', (s) =>
		s.insertOAuthCode(codeOf({ codeHash: hashOf('code-2') })),
	),
	outage('consumeOAuthCode', (s) =>
		s.consumeOAuthCode(codeOf().codeHash, at(0)),
	),
	outage('upsertGrant', (s) => s.upsertGrant(grant)),
	outage('findGrant', (s) => s.findGrant(grant.id)),
	outage('findUserGrant', (s) =>
		s.findUserGrant(grant.userId, grant.clientId, grant.resource),
	),
	outage('listUserGrants', (s) => s.listUserGrants(grant.userId)),
	outage('listClients', (s) => s.listClients?.() ?? Promise.resolve(), true),
	outage('countClients', (s) => s.countClients?.() ?? Promise.resolve(), true),
	outage(
		'listClientGrants',
		(s) => s.listClientGrants?.(grant.clientId) ?? Promise.resolve(),
		true,
	),
	outage(
		'revokeClientGrants',
		(s) => s.revokeClientGrants?.(grant.clientId, at(0)) ?? Promise.resolve(),
		true,
	),
	outage(
		'listBoundGrants',
		(s) =>
			s.listBoundGrants?.({ type: 'workspace', id: 'w-1' }) ??
			Promise.resolve(),
		true,
	),
	outage(
		'listGrantsBySid',
		(s) => s.listGrantsBySid?.('ses_1', at(0)) ?? Promise.resolve(),
		true,
	),
	outage(
		'revokeSession',
		(s) =>
			s.revokeSession?.('ses_1', { at: at(0), until: at(HOUR) }) ??
			Promise.resolve(),
		true,
	),
	outage(
		'isSessionRevoked',
		(s) => s.isSessionRevoked?.('ses_1', at(0)) ?? Promise.resolve(),
		true,
	),
	outage(
		'insertDeviceAuthorization',
		(s) =>
			s.insertDeviceAuthorization?.(
				deviceOf({
					deviceCodeHash: hashOf('device-2'),
					userCodeHash: hashOf('user-2'),
				}),
			) ?? Promise.resolve(),
		'device',
	),
	outage(
		'findDeviceAuthorization',
		(s) =>
			s.findDeviceAuthorization?.(deviceOf().userCodeHash) ?? Promise.resolve(),
		'device',
	),
	outage(
		'decideDeviceAuthorization',
		(s) =>
			s.decideDeviceAuthorization?.(
				deviceOf().userCodeHash,
				approvalOf(),
				at(0),
			) ?? Promise.resolve(),
		'device',
	),
	outage(
		'pollDeviceAuthorization',
		(s) =>
			s.pollDeviceAuthorization?.(deviceOf().deviceCodeHash, at(0), {
				clientId: deviceOf().clientId,
				resource: null,
			}) ?? Promise.resolve(),
		'device',
	),
	outage('revokeGrant', (s) => s.revokeGrant(grant.id, at(0))),
	outage('revokeUserGrants', (s) => s.revokeUserGrants(grant.userId, at(0))),
	outage('revokeGrantsByResource', (s) =>
		s.revokeGrantsByResource({ differs: grant.resource }, at(0)),
	),
	outage('deleteUserGrants', (s) => s.deleteUserGrants(grant.userId)),
	outage(
		'withdrawApproval',
		(s) =>
			s.withdrawApproval?.(
				{ codeHash: codeOf().codeHash },
				codeOf().grantId,
				at(0),
			) as Promise<unknown>,
		true,
	),
	outage(
		'restoreGrant',
		(s) => s.restoreGrant?.(grant, null, at(0)) as Promise<unknown>,
		true,
	),
	outage('insertAccessToken', (s) => s.insertAccessToken(accessOf(grant, 'b'))),
	outage('findAccessToken', (s) =>
		s.findAccessToken(accessOf(grant, 'a').tokenHash),
	),
	outage('revokeAccessToken', (s) =>
		s.revokeAccessToken(accessOf(grant, 'a').tokenHash, at(0)),
	),
	outage('insertRefreshToken', (s) =>
		s.insertRefreshToken(refreshOf(grant, 'b')),
	),
	outage('findRefreshToken', (s) =>
		s.findRefreshToken(refreshOf(grant, 'a').tokenHash),
	),
	outage('revokeRefreshToken', (s) =>
		s.revokeRefreshToken(refreshOf(grant, 'a').tokenHash, at(0)),
	),
	outage(
		'claimRefreshReuse',
		(s) =>
			s.claimRefreshReuse?.(refreshOf(grant, 'a').tokenHash, 20) ??
			Promise.resolve(),
		'refreshReuse',
	),
	outage(
		'revokeTokenChain',
		(s) =>
			s.revokeTokenChain?.({ grantId: grant.id }, at(0)) ?? Promise.resolve(),
		'chainRevocation',
	),
	outage('rotateRefreshToken', (s) =>
		s.rotateRefreshToken(
			refreshOf(grant, 'a').tokenHash,
			{
				accessToken: accessOf(grant, 'c'),
				refreshToken: refreshOf(grant, 'c'),
			},
			at(0),
		),
	),
];
