/**
 * `issue`'s `type`, typed as the user types `invitations.type` lists.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

/** Whether `T` is a union of several members (`never` and `string` are not). */
type IsUnion<T, U = T> = [T] extends [never]
	? false
	: T extends unknown
		? [U] extends [T]
			? false
			: true
		: never;

/** `issue`'s `type`: the user types listed, **required** when there are several. */
export type IssueType<Type extends string> = [IsUnion<Type>] extends [true]
	? { readonly type: Type }
	: { readonly type?: Type };
