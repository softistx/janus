import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import { graphqlErrorOf } from '../errors';
import type {
	OAuthApproval,
	OAuthApprovalRequest,
	OAuthGraphQLContext,
	OAuthResolversOptions,
	OAuthViewer,
} from './types';

interface Input<Ctx> {
	readonly flow: OAuthApproval['flow'];
	readonly viewer: OAuthViewer;
	readonly request: OAuthApprovalRequest;
	readonly scopes: readonly string[] | null | undefined;
	readonly selection: readonly OAuthAuthorizationDetail[] | undefined;
	readonly ctx: Ctx;
}

/** Runs `beforeApprove`, if any, with the approval about to be made; its `OAuthError` becomes the GraphQL error. */
export async function beforeApprove<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	{ flow, viewer, request, scopes, selection, ctx }: Input<Ctx>,
): Promise<void> {
	if (options.beforeApprove === undefined) return;
	const approval: OAuthApproval = {
		flow,
		viewer,
		request: {
			client: request.client,
			resource: request.resource,
			scopes: request.scopes,
			authorizationDetails: request.authorizationDetails,
			expiresAt: request.expiresAt,
		},
		...(scopes ? { scopes } : {}),
		...(selection === undefined ? {} : { authorizationDetails: selection }),
	};
	try {
		await options.beforeApprove(approval, ctx);
	} catch (error) {
		throw graphqlErrorOf(error);
	}
}
