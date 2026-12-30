import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import { graphqlErrorOf } from '../errors';
import type {
	OAuthApproval,
	OAuthApprovalRequest,
	OAuthApproveOptions,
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

/** Whether an approval hook is set, so the device flow reads the request only when one needs it. */
export function hasApprovalHook<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
): boolean {
	return (
		options.beforeApprove !== undefined || options.approveOptions !== undefined
	);
}

/**
 * Runs `beforeApprove`, then `approveOptions`, if set, with the approval about to be made; an `OAuthError`
 * becomes the GraphQL error. Answers the `amr`, `acr` and `authTime` to pass to `approve`.
 */
export async function beforeApprove<Ctx extends OAuthGraphQLContext>(
	options: OAuthResolversOptions<Ctx>,
	{ flow, viewer, request, scopes, selection, ctx }: Input<Ctx>,
): Promise<OAuthApproveOptions> {
	if (!hasApprovalHook(options)) return {};
	const approval: OAuthApproval = {
		flow,
		viewer,
		request: {
			client: request.client,
			resource: request.resource,
			scopes: request.scopes,
			authorizationDetails: request.authorizationDetails,
			createdAt: request.createdAt,
			expiresAt: request.expiresAt,
			...(request.acrValues === undefined
				? {}
				: { acrValues: request.acrValues }),
			...(request.maxAge === undefined ? {} : { maxAge: request.maxAge }),
			...(request.prompt === undefined ? {} : { prompt: request.prompt }),
			...(request.loginHint === undefined
				? {}
				: { loginHint: request.loginHint }),
		},
		...(scopes ? { scopes } : {}),
		...(selection === undefined ? {} : { authorizationDetails: selection }),
	};
	try {
		await options.beforeApprove?.(approval, ctx);
		const answered = await options.approveOptions?.(approval, ctx);
		return {
			...(answered?.amr === undefined ? {} : { amr: answered.amr }),
			...(answered?.acr === undefined ? {} : { acr: answered.acr }),
			...(answered?.sid === undefined ? {} : { sid: answered.sid }),
			...(answered?.authTime === undefined
				? {}
				: { authTime: answered.authTime }),
		};
	} catch (error) {
		throw graphqlErrorOf(error);
	}
}
