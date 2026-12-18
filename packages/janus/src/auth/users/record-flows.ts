import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import type { At } from '../at';
import type { ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	findRecord,
	getRecord,
	toUser,
	writeUser,
} from '../context';
import type { UserTypeApi } from '../types';
import { deleteUser } from './delete';
import { prefixFilter } from './email-prefix';
import { findManyRecords } from './find-many';
import type { Input } from './flow-types';
import { insert } from './insert';
import { namePrefixFilter } from './name-prefix';
import { searchFilter } from './search';
import { update } from './update';

/**
 * The flows every user type has, whatever its configuration: creating,
 * reading, listing, updating, deactivating and deleting its users.
 */
export function recordFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): UserTypeApi<AnyUser, Input> {
	const { store } = context;

	return {
		async create(input, options) {
			return toUser(
				context,
				await insert(
					context,
					type,
					input as Input,
					at('create'),
					undefined,
					options?.id === undefined ? {} : { id: options.id },
				),
			);
		},

		async find(id) {
			const record = await findRecord(context, id, type.name);
			return record === null ? null : toUser(context, record);
		},

		async findMany(ids) {
			const records = await findManyRecords(
				context,
				ids,
				type.name,
				at('findMany'),
			);
			return records.map((record) => toUser(context, record));
		},

		async get(id) {
			return toUser(
				context,
				await getRecord(context, id, type.name, at('get')),
			);
		},

		async list(page) {
			const after = page?.after ?? null;
			// Never a silent first page: a caller paging a list would loop for
			// ever, and the loop would look like a slow query.
			if (after !== null && !isId(after)) {
				throw invalidCursor(at('list'), after);
			}

			const filter = prefixFilter(page?.emailPrefix, at('list'));
			const name = namePrefixFilter(page?.namePrefix, at('list'));
			const search = searchFilter(page?.search, at('list'));
			if (
				filter.kind === 'none' ||
				name.kind === 'none' ||
				search.kind === 'none'
			) {
				return { items: [], nextCursor: null };
			}

			const answer = await store.users.listUsers({
				type: type.name,
				...(filter.kind === 'prefix' && { loginPrefix: filter.loginPrefix }),
				...(name.kind === 'prefix' && { namePrefix: name.namePrefix }),
				...(search.kind === 'words' && { search: search.search }),
				after,
				limit: pageLimit(page?.limit, at('list')),
			});
			return {
				items: answer.items.map((record) => toUser(context, record)),
				nextCursor: answer.nextCursor,
			};
		},

		async count(filter) {
			const prefix = prefixFilter(filter?.emailPrefix, at('count'));
			const name = namePrefixFilter(filter?.namePrefix, at('count'));
			const search = searchFilter(filter?.search, at('count'));
			if (
				prefix.kind === 'none' ||
				name.kind === 'none' ||
				search.kind === 'none'
			) {
				return 0;
			}

			return store.users.countUsers({
				type: type.name,
				...(prefix.kind === 'prefix' && { loginPrefix: prefix.loginPrefix }),
				...(name.kind === 'prefix' && { namePrefix: name.namePrefix }),
				...(search.kind === 'words' && { search: search.search }),
			});
		},

		async update(user, patch, options) {
			return toUser(
				context,
				await update(
					context,
					type,
					user,
					patch as Input,
					options,
					at('update'),
				),
			);
		},

		async setActive(user, active, options) {
			return toUser(
				context,
				await writeUser(context, user, type, options, at('setActive'), () => ({
					active: active === true,
				})),
			);
		},

		async delete(user) {
			return deleteUser(context, type, user);
		},
	};
}
