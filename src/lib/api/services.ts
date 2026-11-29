import { apiRequest } from './client';
import type {
	GetPantryParams,
	PantryItemOut,
	PantryTextIn,
	StructuredPantryOut,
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
