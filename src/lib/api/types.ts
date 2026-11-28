export interface UserOut {
	id: string;
	email: string;
	name: string;
	is_active: boolean;
	created_at: string;
}

export interface UserRegisterIn {
	email: string;
	name: string;
	password: string;
}

export interface UserLoginIn {
	email: string;
	password: string;
}

export interface TokenOut {
	access_token: string;
	refresh_token: string;
	token_type: string;
	user: UserOut;
}

export interface PantryTextIn {
	text: string;
}

export interface PantryItemOut {
	id: string;
	name: string;
	category: string;
	quantity: number;
	unit: string;
	expires_at: string;
}
