import type { Id } from '@softistx/janus';
import type { OAuthDeviceAuthorizationRecord } from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import { detailsFromDocument, detailsToDocument } from './details-field';
import type { oauthDeviceAuthorizations } from './device-collection';
import { date, dateOrNull, openId } from './record-fields';

export type DeviceDocument = DocumentOf<typeof oauthDeviceAuthorizations>;

export const toDeviceDocument = (
	r: OAuthDeviceAuthorizationRecord,
): DeviceDocument => ({
	_id: r.deviceCodeHash,
	userCodeHash: r.userCodeHash,
	clientId: r.clientId,
	resource: r.resource,
	scopes: [...r.scopes],
	intervalMs: r.intervalMs,
	lastPolledAt: dateOrNull(r.lastPolledAt),
	status: r.status,
	...(r.userId === undefined ? {} : { userId: r.userId }),
	...(r.grantId === undefined ? {} : { grantId: r.grantId }),
	createdAt: date(r.createdAt),
	expiresAt: date(r.expiresAt),
	consumedAt: dateOrNull(r.consumedAt),
	...detailsToDocument(r),
	...openId(r),
});

export const toDevice = (
	d: DeviceDocument,
): OAuthDeviceAuthorizationRecord => ({
	deviceCodeHash: d._id,
	userCodeHash: d.userCodeHash,
	clientId: d.clientId,
	resource: d.resource,
	scopes: [...d.scopes],
	intervalMs: d.intervalMs,
	lastPolledAt: dateOrNull(d.lastPolledAt),
	status: d.status,
	...(d.userId === undefined ? {} : { userId: d.userId as Id }),
	...(d.grantId === undefined ? {} : { grantId: d.grantId }),
	createdAt: date(d.createdAt),
	expiresAt: date(d.expiresAt),
	consumedAt: dateOrNull(d.consumedAt),
	...detailsFromDocument(d),
	...openId(d),
});
