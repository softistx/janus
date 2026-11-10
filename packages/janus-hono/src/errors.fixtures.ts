import { Hono } from 'hono';
import { type JanusErrorsOptions, janusErrors } from './errors';

export function throwing(error: unknown, options?: JanusErrorsOptions) {
	const app = new Hono().get('/', () => {
		throw error;
	});
	app.onError(janusErrors(options));
	return app.request('/');
}
