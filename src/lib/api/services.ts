import { apiRequest } from './client';
import type { TokenOut, UserLoginIn, UserOut, UserRegisterIn } from './types';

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
