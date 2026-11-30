import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

const payload = { meal_type: 'DINNER', ingredient_names: ['huevo', 'cebolla', 'jitomate'] };
const runId = 'a8a64f26-e5bf-4ee6-9e29-af5a1cdd4ac5';
const enqueuePath = '/api/v1/meals/manual/';
const statusPath = `${enqueuePath}${runId}/`;
const eventsPath = `${statusPath}events/`;
const queued = () => Response.json({ run_id: runId, status: 'IDLE' }, { status: 202 });
const response = (status, meal = null) => Response.json({ run_id: runId, status, meal });
const signal = () => new AbortController().signal;
const events = (...states) => new Response(new ReadableStream({
	start(controller) {
		const text = ': heartbeat\r\n\r\n' + states.map(([status, meal = null]) =>
			`event: status\r\ndata: ${JSON.stringify({ run_id: runId, status, meal })}\r\n\r\n`
		).join('');
		const bytes = new TextEncoder().encode(text);
		for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
		controller.close();
	}
}), { headers: { 'Content-Type': 'text/event-stream' } });
let vite;
let generateManualMeal;

before(async () => {
	vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
	({ generateManualMeal } = await vite.ssrLoadModule('/src/lib/api/services.ts'));
});
after(async () => vite?.close());

test('submits once, waits for the same run, and returns its full recipe', async (t) => {
	const meal = {
		id: 'meal-id',
		run_id: runId,
		title: 'Huevos a la mexicana',
		ingredients: [{ name: 'huevo', quantity: 2, unit: 'pieza' }],
		instructions: ['Cocina los huevos.'],
		prep_time_minutes: 15,
		meal_type: 'DINNER',
		status: 'SUGGESTED',
		created_at: '2026-11-29T12:00:00Z'
	};
	const replies = [queued(), events(['pending'], ['ready', meal])];
	const fetch = t.mock.method(globalThis, 'fetch', async (_path, options) => {
		assert.equal(options.headers.get('Authorization'), 'Bearer test-token');
		assert.ok(options.signal);
		return replies.shift();
	});

	assert.deepEqual(await generateManualMeal(payload, 'test-token', signal()), meal);
	assert.deepEqual(fetch.mock.calls.map(({ arguments: [path] }) => path), [
		enqueuePath,
		eventsPath
	]);
	const [, request] = fetch.mock.calls[0].arguments;
	assert.equal(request.method, 'POST');
	assert.deepEqual(JSON.parse(request.body), payload);
});

test('reports terminal no-recipe and failure states without polling again', async (t) => {
	for (const [status, message] of [
		['needs_groceries', /ingredientes disponibles/],
		['failed', /Inténtalo de nuevo/]
	]) {
		await t.test(status, async (scenario) => {
			const fetch = scenario.mock.method(globalThis, 'fetch', async (path) =>
				path === enqueuePath ? queued() : events([status])
			);
			await assert.rejects(generateManualMeal(payload, 'token', signal()), message);
			assert.equal(fetch.mock.callCount(), 2);
		});
	}
});

test('preserves HTTP 401 so the caller can end the expired session', async (t) => {
	t.mock.method(globalThis, 'fetch', async (path) =>
		path === enqueuePath ? queued() : Response.json({ detail: 'Unauthorized' }, { status: 401 })
	);
	await assert.rejects(generateManualMeal(payload, 'token', signal()), { status: 401 });
});

test('an already completed run is returned from the first SSE event', async (t) => {
	const meal = { id: 'already-ready', title: 'Listo' };
	const fetch = t.mock.method(globalThis, 'fetch', async (path) =>
		path === enqueuePath ? queued() : events(['ready', meal])
	);
	assert.deepEqual(await generateManualMeal(payload, 'token', signal()), meal);
	assert.equal(fetch.mock.callCount(), 2);
});

test('falls back to the same run on connection, read, or premature EOF failures', async (t) => {
	for (const failure of ['connect', 'read', 'eof']) {
		await t.test(failure, async (scenario) => {
			const meal = { id: 'fallback-meal' };
			const fetch = scenario.mock.method(globalThis, 'fetch', async (path) => {
				if (path === enqueuePath) return queued();
				if (path === eventsPath) {
					if (failure === 'connect') throw new TypeError('offline');
					if (failure === 'eof') return events(['pending']);
					return new Response(new ReadableStream({
						start(controller) { controller.error(new TypeError('read failed')); }
					}), { headers: { 'Content-Type': 'text/event-stream' } });
				}
				assert.equal(path, statusPath);
				return response('ready', meal);
			});
			assert.deepEqual(await generateManualMeal(payload, 'token', signal()), meal);
			assert.deepEqual(fetch.mock.calls.map(({ arguments: [path] }) => path),
				[enqueuePath, eventsPath, statusPath]);
		});
	}
});

test('a network failure gives the user an actionable message', async (t) => {
	t.mock.method(globalThis, 'fetch', async () => {
		throw new TypeError('Failed to fetch');
	});
	await assert.rejects(generateManualMeal(payload, 'token', signal()), /Revisa tu conexión/);
});

test('canceling a pending wait stops status requests', async (t) => {
	const controller = new AbortController();
	let markPending;
	const pending = new Promise((resolve) => (markPending = resolve));
	const fetch = t.mock.method(globalThis, 'fetch', async (path) => {
		if (path === enqueuePath) return queued();
		setImmediate(markPending);
		return new Response(new ReadableStream({
			start(stream) {
				stream.enqueue(new TextEncoder().encode('data: {"status":"pending"}\n\n'));
			}
		}), { headers: { 'Content-Type': 'text/event-stream' } });
	});
	const result = generateManualMeal(payload, 'token', controller.signal);
	await pending;
	controller.abort();
	await assert.rejects(result, { name: 'AbortError' });
	assert.equal(fetch.mock.callCount(), 2);
});

test('a timeout during the status request points the user to the history', async (t) => {
	const timeout = new AbortController();
	t.mock.method(AbortSignal, 'timeout', () => timeout.signal);
	t.mock.method(globalThis, 'fetch', async (path, options) => {
		if (path === enqueuePath) return queued();
		timeout.abort(new DOMException('Timed out', 'TimeoutError'));
		throw options.signal.reason;
	});
	await assert.rejects(generateManualMeal(payload, 'token', signal()), /revisar tu historial/);
});
