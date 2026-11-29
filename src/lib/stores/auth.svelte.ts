import type { TokenOut, UserOut } from '../api/types';

const STORAGE_KEY = 'chefsito.auth.session';
const isBrowser = typeof window !== 'undefined';

export interface AuthSession {
	accessToken: string;
	refreshToken: string;
	tokenType: string;
	user: UserOut;
}

function isJwtExpired(token: string): boolean {
	try {
		const parts = token.split('.');
		if (parts.length !== 3) return false;
		const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
		const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
		const payload = JSON.parse(atob(padded)) as { exp?: number };
		if (typeof payload.exp !== 'number') return false;
		return payload.exp * 1000 <= Date.now();
	} catch {
		return false;
	}
}

function readStoredSession(): AuthSession | null {
	if (!isBrowser) return null;
	const raw = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
	if (!raw) return null;

	try {
		const parsed = JSON.parse(raw) as AuthSession;
		if (!parsed?.accessToken || isJwtExpired(parsed.accessToken)) {
			localStorage.removeItem(STORAGE_KEY);
			sessionStorage.removeItem(STORAGE_KEY);
			return null;
		}
		return parsed;
	} catch {
		localStorage.removeItem(STORAGE_KEY);
		sessionStorage.removeItem(STORAGE_KEY);
		return null;
	}
}

class AuthState {
	session = $state<AuthSession | null>(readStoredSession());

	get isAuthenticated(): boolean {
		return Boolean(this.session?.accessToken);
	}

	get accessToken(): string | null {
		return this.session?.accessToken ?? null;
	}

	get user(): UserOut | null {
		return this.session?.user ?? null;
	}

	setFromToken(tokenOut: TokenOut, remember = true) {
		const nextSession: AuthSession = {
			accessToken: tokenOut.access_token,
			refreshToken: tokenOut.refresh_token,
			tokenType: tokenOut.token_type,
			user: tokenOut.user
		};

		this.session = nextSession;

		if (isBrowser) {
			const serialized = JSON.stringify(nextSession);
			localStorage.removeItem(STORAGE_KEY);
			sessionStorage.removeItem(STORAGE_KEY);
			(remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, serialized);
		}
	}

	clear() {
		this.session = null;
		if (isBrowser) {
			localStorage.removeItem(STORAGE_KEY);
			sessionStorage.removeItem(STORAGE_KEY);
		}
	}
}

export const authStore = new AuthState();
