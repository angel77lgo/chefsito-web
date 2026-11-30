export interface UserOut {
	id: string;
	email: string;
	name: string;
	is_active: boolean;
	telegram_chat_id?: string;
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

export interface TelegramTestIn {
	chat_id?: string;
	message?: string;
}

export interface TelegramTestOut {
	status: string;
	communication_id: string;
	telegram_message_id?: number | null;
	error?: string | null;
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

export interface ManualMealQueuedOut {
	run_id: string;
	status: string;
	meal_type: string;
	created_at: string;
}

export interface ManualMealStatusOut {
	run_id: string;
	status: 'pending' | 'ready' | 'needs_groceries' | 'failed';
	meal: MealSuggestionOut | null;
}

export interface MealIngredientOut {
	name: string;
	quantity: number;
	unit: string;
}

export interface MealSuggestionOut {
	id: string;
	run_id: string;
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

export interface WorkflowRunSummary {
	id: string;
	run_type: string;
	current_state: string;
	status: 'completed' | 'failed' | 'running';
	meal_title?: string | null;
	trigger_source?: string | null;
	created_at: string;
	updated_at: string;
	transitions_count: number;
	total_tokens: number;
	total_latency_ms: number;
}

export interface WorkflowNode {
	id: string;
	label: string;
	type: 'trigger' | 'perception' | 'planning' | 'verification' | 'action' | 'error' | string;
	state: string;
	status: 'success' | 'failed' | 'in_progress' | 'pending';
	summary: string;
	tokens_used: number;
	latency_ms: number;
	metadata: Record<string, unknown>;
	timestamp: string;
}

export interface WorkflowEdge {
	source: string;
	target: string;
	label?: string | null;
}

export interface WorkflowTransition {
	id: number;
	from_state: string;
	to_state: string;
	reasoning_summary: string;
	metadata: Record<string, unknown>;
	tokens_used: number;
	latency_ms: number;
	created_at: string;
}

export interface WorkflowRunDetail {
	id: string;
	run_type: string;
	current_state: string;
	status: 'completed' | 'failed' | 'running';
	trigger_context: Record<string, unknown>;
	final_output?: Record<string, unknown> | null;
	error_reason?: string | null;
	created_at: string;
	updated_at: string;
	nodes: WorkflowNode[];
	edges: WorkflowEdge[];
	transitions: WorkflowTransition[];
}
