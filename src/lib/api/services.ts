import { apiRequest } from './client';
import type {
	GetMealHistoryParams,
	GetPantryParams,
	ManualMealIn,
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
	token: string
): Promise<MealSuggestionOut> {
	return apiRequest<MealSuggestionOut>('/api/v1/meals/manual/', {
		method: 'POST',
		body: payload,
		token
	});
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

