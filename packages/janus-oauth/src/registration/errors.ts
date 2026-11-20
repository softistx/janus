/** Why a metadata document was not used. */

/** Why a document was not used. A reason for your logs: callers of the protocol see a generic refusal. */
export type MetadataFailure =
	| 'invalid_client_id'
	| 'host_not_allowed'
	| 'port_not_allowed'
	| 'blocked_address'
	| 'unresolvable'
	| 'redirect'
	| 'status'
	| 'content_type'
	| 'too_large'
	| 'timeout'
	| 'network'
	| 'invalid_json'
	| 'client_id_mismatch'
	| 'invalid_document';

/** A metadata document could not be fetched or is not acceptable. */
export class ClientMetadataError extends Error {
	override readonly name = 'ClientMetadataError';
	readonly reason: MetadataFailure;
	readonly clientId: string;

	constructor(reason: MetadataFailure, clientId: string, message: string) {
		super(message);
		this.reason = reason;
		this.clientId = clientId;
	}
}
