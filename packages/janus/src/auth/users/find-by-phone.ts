import { normalizePhone, type ResolvedType } from '../config';
import { type AnyUser, type Context, holderOfPhone, toUser } from '../context';
import type { FindByPhoneApi } from '../types';

/**
 * `findByPhone` for one user type: the holder `phoneCode.request` would find
 * for the number — the same E.164 normalisation, the same comparison with the
 * stored number — with nothing counted, issued, spent or written. A value that
 * is no number is nobody's, and the store is not asked.
 */
export function findByPhoneFlows(
	context: Context,
	type: ResolvedType,
): FindByPhoneApi<AnyUser> {
	return {
		async findByPhone(phone) {
			// From JavaScript, or a value a request carried: nobody's, never a throw.
			if (typeof phone !== 'string' || type.phone === null) return null;
			const e164 = normalizePhone(phone);
			if (e164 === null) return null;
			const record = await holderOfPhone(context, type, e164);
			return record === null ? null : toUser(context, record);
		},
	};
}
