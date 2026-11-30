export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiRequestError extends Error {
	status: number;
	payload: unknown;

	constructor(message: string, status: number, payload: unknown = null) {
		super(message);
		this.name = 'ApiRequestError';
		this.status = status;
		this.payload = payload;
	}
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
	body?: unknown;
	token?: string | null;
}

function extractErrorMessage(payload: unknown, fallbackStatus: number): string {
	if (typeof payload === 'string' && payload.trim()) {
		return payload;
	}
	if (payload && typeof payload === 'object') {
		const record = payload as Record<string, unknown>;
		if (typeof record.detail === 'string') return record.detail;
		if (Array.isArray(record.detail) && record.detail.length > 0) {
			const first = record.detail[0] as Record<string, unknown> | undefined;
			if (first && typeof first.msg === 'string') return first.msg;
		}
		if (typeof record.message === 'string') return record.message;
		if (typeof record.error === 'string') return record.error;
	}
	return `Error en la solicitud (HTTP ${fallbackStatus}).`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
	const { body, token, headers: customHeaders, ...rest } = options;
	const headers = new Headers(customHeaders);

	if (token) {
		headers.set('Authorization', `Bearer ${token}`);
	}

	let resolvedBody: BodyInit | undefined;
	if (body instanceof FormData) {
		resolvedBody = body;
	} else if (body !== undefined) {
		if (!headers.has('Content-Type')) {
			headers.set('Content-Type', 'application/json');
		}
		resolvedBody = JSON.stringify(body);
	}

	const response = await fetch(`${API_BASE_URL}${path}`, {
		...rest,
		headers,
		body: resolvedBody
	});

	const contentType = response.headers.get('content-type') ?? '';
	const payload = contentType.includes('application/json')
		? await response.json().catch(() => null)
		: await response.text().catch(() => null);

	if (!response.ok) {
		throw new ApiRequestError(extractErrorMessage(payload, response.status), response.status, payload);
	}

	return payload as T;
}
