import { type ClientSession, type Db, MongoError } from 'mongodb';

/** Attempts a transaction gets when the server labels its failure transient (a write conflict between two rotations). */
const TRANSACTION_ATTEMPTS = 5;

/**
 * Runs `body` in a transaction and commits it, running it again when the
 * server labels the failure `TransientTransactionError`, at most
 * `TRANSACTION_ATTEMPTS` times. **Not the driver's `withTransaction`**, which
 * retries for up to 120 seconds: under an outage a request would hang that
 * long before the port heard of the failure.
 */
export async function inTransaction<T>(
	db: Db,
	body: (session: ClientSession) => Promise<T>,
): Promise<T> {
	return db.client.withSession(async (session) => {
		for (let attempt = 1; ; attempt += 1) {
			session.startTransaction();
			try {
				const result = await body(session);
				await commit(session);
				return result;
			} catch (error) {
				await session.abortTransaction().catch(() => undefined);
				const transient =
					error instanceof MongoError &&
					error.hasErrorLabel('TransientTransactionError');
				if (!transient || attempt === TRANSACTION_ATTEMPTS) throw error;
			}
		}
	});
}

/** A commit, asked again once when the server could not say whether it landed (it is idempotent). */
async function commit(session: ClientSession): Promise<void> {
	try {
		await session.commitTransaction();
	} catch (error) {
		if (
			error instanceof MongoError &&
			error.hasErrorLabel('UnknownTransactionCommitResult')
		) {
			await session.commitTransaction();
			return;
		}
		throw error;
	}
}
