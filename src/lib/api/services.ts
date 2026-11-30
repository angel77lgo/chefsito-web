import { API_BASE_URL, apiRequest } from './client';
import type {
	GetMealHistoryParams,
	GetPantryParams,
	ManualMealIn,
	ManualMealQueuedOut,
	ManualMealStatusOut,
	MealSuggestionOut,
	PantryItemOut,
	PantryTextIn,
	StructuredPantryOut,
	TelegramTestIn,
	TelegramTestOut,
	TokenOut,
	UserLoginIn,
	UserOut,
	UserRegisterIn
} from './types';

export function registerUser(payload: UserRegisterIn): Promise<UserOut> {
	return apiRequest<UserOut>('/api/v1/users/register/', {
		method: 'POST',
		body: payload
	});
}

export function loginUser(payload: UserLoginIn): Promise<TokenOut> {
	return apiRequest<TokenOut>('/api/v1/users/login/', {
		method: 'POST',
		body: payload
	});
}

export function testTelegramLink(
	payload: TelegramTestIn,
	token: string
): Promise<TelegramTestOut> {
	return apiRequest<TelegramTestOut>('/api/v1/users/telegram/link/', {
		method: 'POST',
		body: payload,
		token
	});
}

export function addPantryText(payload: PantryTextIn, token: string): Promise<PantryItemOut[]> {
	return apiRequest<PantryItemOut[]>('/api/v1/pantry/text/', {
		method: 'POST',
		body: payload,
		token
	});
}

export function getPantry(
	token: string,
	params: GetPantryParams = {}
): Promise<StructuredPantryOut> {
	const search = new URLSearchParams();
	if (params.include_empty !== undefined) {
		search.set('include_empty', String(params.include_empty));
	}
	if (params.category) {
		search.set('category', params.category);
	}
	const query = search.toString();
	return apiRequest<StructuredPantryOut>(`/api/v1/pantry/${query ? `?${query}` : ''}`, {
		method: 'GET',
		token
	});
}

export function createManualMeal(
	payload: ManualMealIn,
	token: string,
	signal?: AbortSignal
): Promise<ManualMealQueuedOut> {
	return apiRequest<ManualMealQueuedOut>('/api/v1/meals/manual/', {
		method: 'POST',
		body: payload,
		token,
		signal
	});
}

const manualMealPollInterval = 1500;
const manualMealTimeout = 90_000;

async function streamManualMeal(
	path: string,
	token: string,
	signal: AbortSignal
): Promise<ManualMealStatusOut> {
	const response = await fetch(`${API_BASE_URL}${path}events/`, {
		headers: new Headers({ Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }),
		signal,
		cache: 'no-store'
	});
	if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream') || !response.body) {
		await response.body?.cancel();
		throw new Error('SSE unavailable');
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	const onAbort = () => { void reader.cancel().catch(() => {}); };
	signal.addEventListener('abort', onAbort, { once: true });
	try {
		while (true) {
			signal.throwIfAborted();
			const { value, done } = await reader.read();
			signal.throwIfAborted();
			buffer += decoder.decode(value, { stream: !done });
			let boundary;
			while ((boundary = /\r\n\r\n|\n\n|\r\r/.exec(buffer))) {
				const frame = buffer.slice(0, boundary.index);
				buffer = buffer.slice(boundary.index + boundary[0].length);
				const data = frame.split(/\r\n|\n|\r/)
					.filter((line) => line.startsWith('data:'))
					.map((line) => line.slice(5).replace(/^ /, '')).join('\n');
				if (!data) continue;
				const result = JSON.parse(data) as ManualMealStatusOut;
				if (result.status !== 'pending') return result;
			}
			if (done) throw new Error('SSE ended before completion');
		}
	} finally {
		signal.removeEventListener('abort', onAbort);
		await reader.cancel().catch(() => {});
		reader.releaseLock();
	}
}

function waitForNextMealCheck(signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		signal.throwIfAborted();
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, manualMealPollInterval);
		function onAbort() {
			clearTimeout(timer);
			reject(signal.reason);
		}
		signal.addEventListener('abort', onAbort, { once: true });
	});
}

export async function generateManualMeal(
	payload: ManualMealIn,
	token: string,
	signal: AbortSignal
): Promise<MealSuggestionOut> {
	const timeout = AbortSignal.timeout(manualMealTimeout);
	const requestSignal = AbortSignal.any([signal, timeout]);
	try {
		requestSignal.throwIfAborted();
		const { run_id } = await createManualMeal(payload, token, requestSignal);
		requestSignal.throwIfAborted();
		const path = `/api/v1/meals/manual/${encodeURIComponent(run_id)}/`;
		let streamed: ManualMealStatusOut | undefined;
		try {
			streamed = await streamManualMeal(path, token, requestSignal);
		} catch {
			// A disconnected/unsupported stream must not enqueue another job.
			requestSignal.throwIfAborted();
		}

		while (true) {
			const result = streamed ?? await apiRequest<ManualMealStatusOut>(path, {
				token,
				signal: requestSignal,
				cache: 'no-store'
			});
			streamed = undefined;
			requestSignal.throwIfAborted();
			switch (result.status) {
				case 'ready':
					if (result.meal) return result.meal;
					throw new Error('No pudimos mostrar la receta. Revisa tu historial de platillos.');
				case 'needs_groceries':
					throw new Error(
						'No encontramos una receta con los ingredientes disponibles. Cambia tu selección o agrega ingredientes a tu despensa.'
					);
				case 'failed':
					throw new Error('No se pudo generar el platillo. Inténtalo de nuevo.');
				case 'pending':
					await waitForNextMealCheck(requestSignal);
					break;
				default:
					throw new Error('No pudimos consultar el estado del platillo. Revisa el historial.');
			}
		}
	} catch (error) {
		if (!signal.aborted && timeout.aborted) {
			throw new Error(
				'El platillo está tardando más de lo esperado. Puedes revisar tu historial en unos minutos.'
			);
		}
		if (!signal.aborted && error instanceof TypeError) {
			throw new Error('No pudimos conectar con Chefsito. Revisa tu conexión e inténtalo de nuevo.');
		}
		throw error;
	}
}

export function getMealHistory(
	token: string,
	params: GetMealHistoryParams = {}
): Promise<MealSuggestionOut[]> {
	const search = new URLSearchParams();
	if (params.meal_type) search.set('meal_type', params.meal_type);
	if (params.status) search.set('status', params.status);
	if (params.limit !== undefined) search.set('limit', String(params.limit));
	if (params.offset !== undefined) search.set('offset', String(params.offset));
	const query = search.toString();

	return apiRequest<MealSuggestionOut[]>(`/api/v1/meals/${query ? `?${query}` : ''}`, {
		method: 'GET',
		token
	});
}

export function confirmDishCooked(mealId: string, token: string): Promise<unknown> {
	return apiRequest<unknown>(`/api/v1/meals/${encodeURIComponent(mealId)}/confirm-cooked/`, {
		method: 'POST',
		token
	});
}

export function getWorkflowRuns(token: string, limit = 50, offset = 0): Promise<import('./types').WorkflowRunSummary[]> {
	return apiRequest<import('./types').WorkflowRunSummary[]>(`/api/v1/workflows/?limit=${limit}&offset=${offset}`, {
		method: 'GET',
		token
	});
}

export function getWorkflowRunDetail(runId: string, token: string): Promise<import('./types').WorkflowRunDetail> {
	return apiRequest<import('./types').WorkflowRunDetail>(`/api/v1/workflows/${encodeURIComponent(runId)}/`, {
		method: 'GET',
		token
	});
}
