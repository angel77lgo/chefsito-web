// place files you want to import through the `#lib` alias in this folder.
export {
	CSS_VARS,
	PALETTE,
	THEME_COLORS,
	type PaletteHex,
	type PaletteKey
} from './theme/palette';
export { ApiRequestError } from './api/client';
export { loginUser, registerUser } from './api/services';
export type { TokenOut, UserLoginIn, UserOut, UserRegisterIn } from './api/types';
export { authStore, type AuthSession } from './stores/auth.svelte';
