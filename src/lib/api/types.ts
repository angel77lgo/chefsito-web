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

export interface StructuredPantryItemOut {
	id: string;
	name: string;
	normalized_name: string;
	category: string;
	quantity: number;
	unit: string;
	expires_at: string;
	low_stock_threshold: number;
	is_low_stock: boolean;
	is_expired: boolean;
	updated_at: string;
}

export interface PantryCategoryGroupOut {
	category: string;
	label: string;
	count: number;
	items: StructuredPantryItemOut[];
}

export interface StructuredPantryOut {
	user_id: string;
	total_items: number;
	low_stock_count: number;
	expired_count: number;
	categories: PantryCategoryGroupOut[];
}

export interface GetPantryParams {
	include_empty?: boolean;
	category?: string;
}

export interface ManualMealIn {
	meal_type: string;
	ingredient_names?: string[] | null;
}

export interface MealIngredientOut {
	name: string;
	quantity: number;
	unit: string;
}

export interface MealSuggestionOut {
	id: string;
	meal_type: string;
	title: string;
	ingredients: MealIngredientOut[];
	instructions: string[];
	prep_time_minutes: number;
	status: string;
	created_at: string;
}

export interface GetMealHistoryParams {
	meal_type?: string;
	status?: string;
	limit?: number;
	offset?: number;
}
