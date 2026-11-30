export type LayerId = 'channels' | 'web' | 'api' | 'ai' | 'tools' | 'data';

export interface LayerMeta {
	id: LayerId;
	label: string;
	color: string;
	bg: string;
	badge: string;
	description: string;
}

export interface GraphNode {
	id: string;
	label: string;
	subtitle: string;
	layer: LayerId;
	x: number;
	y: number;
	status: 'online' | 'scheduled' | 'active';
	tech: string;
	details: string;
	endpoints?: string[];
}

export interface GraphEdge {
	id: string;
	from: string;
	to: string;
	label: string;
	protocol: 'HTTPS' | 'Webhook' | 'LLM' | 'ToolCall' | 'Cron' | 'State';
}

export interface FlowSimulation {
	id: string;
	name: string;
	description: string;
	nodeIds: string[];
	edgeIds: string[];
}

export const LAYERS: Record<LayerId, LayerMeta> = {
	data: {
		id: 'data',
		label: 'Persistencia',
		color: '#64748B',
		bg: 'rgba(100, 116, 139, 0.14)',
		badge: 'DB',
		description: 'Historial conversacional, inventario y ejecuciones persistidas'
	},
	channels: {
		id: 'channels',
		label: 'Canales',
		color: '#F07B3F',
		bg: 'rgba(240, 123, 63, 0.14)',
		badge: 'CH',
		description: 'Puntos de entrada omnicanal del usuario'
	},
	web: {
		id: 'web',
		label: 'Web',
		color: '#38BDF8',
		bg: 'rgba(56, 189, 248, 0.14)',
		badge: 'WEB',
		description: 'Interfaz SvelteKit 5 + Stores reactivos'
	},
	api: {
		id: 'api',
		label: 'API',
		color: '#EA5455',
		bg: 'rgba(234, 84, 85, 0.14)',
		badge: 'API',
		description: 'Django Ninja REST, autenticación y webhooks'
	},
	ai: {
		id: 'ai',
		label: 'IA',
		color: '#A855F7',
		bg: 'rgba(168, 85, 247, 0.14)',
		badge: 'IA',
		description: 'Planificación estructurada de turnos y comidas'
	},
	tools: {
		id: 'tools',
		label: 'Tools',
		color: '#10B981',
		bg: 'rgba(16, 185, 129, 0.14)',
		badge: 'TOOL',
		description: 'Herramientas deterministas, servicios y tareas Celery'
	},
};

export const INITIAL_NODES: GraphNode[] = [
	{
		id: 'scheduled-tasks', label: 'Celery Beat Tasks', subtitle: 'Comidas / auditoría',
		layer: 'tools', x: 90, y: 40, status: 'active', tech: 'Celery Beat + Redis',
		details: 'Celery Beat ejecuta run_food_waste_sweep cada hora para iniciar el runtime FOOD_WASTE; las tareas de sugerencias meal_times y auditoría periódica son flujos separados.',
		endpoints: ['agent_core.run_food_waste_sweep', 'apps.pantry.tasks.generate_scheduled_meal_suggestions', 'apps.pantry.tasks.audit_pantry_stock']
	},
	// CANALES (Columna izquierda)
	{
		id: 'ch-telegram',
		label: 'Telegram Bot',
		subtitle: 'Conversación en texto',
		layer: 'channels',
		x: 90,
		y: 170,
		status: 'online',
		tech: 'Telegram Bot API',
		details: 'Canal de texto: polling getUpdates mediante run_telegram_bot o entrada alternativa webhook; no implica que ambas estén activas simultáneamente. Responde con sendMessage.',
		endpoints: ['getUpdates', 'sendMessage', 'POST /api/v1/telegram/webhook/', 'POST /api/v1/users/telegram/webhook/']
	},
	{
		id: 'notifications',
		label: 'Notifications',
		subtitle: 'notify_user',
		layer: 'tools',
		x: 90,
		y: 300,
		status: 'active',
		tech: 'Telegram / WEB_PANEL',
		details: 'Registra notificaciones en ChannelCommunication. Para TELEGRAM + OUTBOUND_PROACTIVE envía sendMessage y registra DELIVERED o FAILED; WEB_PANEL persiste la comunicación, no WebPush.'
	},

	// WEB (Columna 2)
	{
		id: 'web-app',
		label: 'Chefsito Web',
		subtitle: 'SvelteKit 5 UI',
		layer: 'web',
		x: 340,
		y: 40,
		status: 'online',
		tech: 'Svelte 5 + Vite',
		details: 'Interfaz web: autenticación, despensa, comidas y explorador de workflows/arquitectura mediante cliente API.',
		endpoints: ['/', '/auth', '/home', '/pantry', '/meals', '/architecture']
	},
	{
		id: 'web-client',
		label: 'API Client & Auth',
		subtitle: 'Token + Fetcher',
		layer: 'web',
		x: 340,
		y: 170,
		status: 'online',
		tech: 'auth.svelte.ts + client.ts',
		details: 'Gestiona JWT, cabeceras Authorization y tipado estricto de respuestas en src/lib/api/services.ts.',
		endpoints: ['apiRequest<T>()']
	},

	// API (Columna 3 - Centro)
	{
		id: 'api-gateway',
		label: 'API Gateway',
		subtitle: 'Django Ninja / REST v1',
		layer: 'api',
		x: 610,
		y: 40,
		status: 'online',
		tech: 'Django + NinjaAPI + JWT',
		details: 'Routers users, pantry, meals, workflows, images y telegram. Registro/login, vinculación Telegram y webhooks; JWT en endpoints protegidos.',
		endpoints: ['POST /api/v1/users/login/', 'POST /api/v1/users/register/', 'POST /api/v1/users/telegram/link/', 'POST /api/v1/telegram/webhook/', 'POST /api/v1/users/telegram/webhook/', 'POST /api/v1/images/upload/']
	},
	{
		id: 'api-pantry',
		label: 'Pantry API',
		subtitle: 'Inventario & Texto',
		layer: 'api',
		x: 610,
		y: 170,
		status: 'online',
		tech: 'REST + pantry_service',
		details: 'Recibe texto libre o consultas estructuradas para mantener el stock de ingredientes.',
		endpoints: ['GET /api/v1/pantry/', 'GET /api/v1/pantry/items/', 'POST /api/v1/pantry/text/']
	},
	{
		id: 'api-meals',
		label: 'Meals API',
		subtitle: 'Historial & Confirmación',
		layer: 'api',
		x: 610,
		y: 300,
		status: 'online',
		tech: 'REST + AgentRun',
		details: 'POST manual encola un AgentRun y devuelve 202; la web consulta el estado por polling hasta obtener la receta lista o el estado final. Lista historial y confirma comidas mediante deduct_ingredients_for_recipe.',
		endpoints: ['GET /api/v1/meals/', 'POST /api/v1/meals/manual/', 'GET /api/v1/meals/manual/{run_id}/', 'POST /api/v1/meals/{id}/confirm-cooked/']
	},

	// IA (Columna 4)
	{
		id: 'ai-agent',
		label: 'Conversation Agent',
		subtitle: 'run_conversation',
		layer: 'ai',
		x: 880,
		y: 40,
		status: 'active',
		tech: 'LLMPort · AgentTurnSchema',
		details: 'Observa el turno, los últimos 10 mensajes, despensa y preferencias dietéticas; plan_agent_turn devuelve AgentTurnSchema. Selecciona herramientas determinísticamente, valida resultados y replantea el turno si hace falta.',
		endpoints: ['run_conversation', 'LLMPort.plan_agent_turn']
	},
	{
		id: 'ai-nlp',
		label: 'Structured Turn Planner',
		subtitle: 'LLMPort.plan_agent_turn',
		layer: 'ai',
		x: 880,
		y: 170,
		status: 'active',
		tech: 'Structured Outputs · AgentTurnSchema',
		details: 'Recibe historial, despensa y preferencias dietéticas; devuelve un plan estructurado. El agente valida el resultado de herramientas y puede volver a planificar.',
		endpoints: ['LLMPort.plan_agent_turn', 'AgentTurnSchema']
	},
	{
		id: 'ai-recommender',
		label: 'Meal Plan Run',
		subtitle: 'execute_meal_plan_run',
		layer: 'ai',
		x: 880,
		y: 300,
		status: 'active',
		tech: 'Validación + persistencia',
		details: 'Ejecuta el plan de comida, valida la sugerencia y persiste MealSuggestion asociada al AgentRun.',
		endpoints: ['execute_meal_plan_run']
	},

	// TOOLS (Columna 5)
	{
		id: 'tool-pantry',
		label: 'Pantry Tools',
		subtitle: 'List / Add / Consume',
		layer: 'tools',
		x: 1150,
		y: 40,
		status: 'online',
		tech: 'Pantry service / stock_service',
		details: 'Herramientas deterministas list/add/consume del agente; delegan la lectura y actualización de inventario en pantry_service y stock_service.'
	},
	{
		id: 'tool-suggest',
		label: 'Suggest Meal Tool',
		subtitle: 'suggest_meal_tool',
		layer: 'tools',
		x: 1150,
		y: 170,
		status: 'online',
		tech: 'AgentRun',
		details: 'Crea un AgentRun y llama execute_meal_plan_run para generar, validar y persistir una MealSuggestion pendiente; no descuenta stock.'
	},
	{
		id: 'tool-confirm',
		label: 'Confirm Cooked',
		subtitle: 'Confirmación en texto',
		layer: 'tools',
		x: 1150,
		y: 300,
		status: 'online',
		tech: 'stock_service',
		details: 'Solo tras confirmación explícita de la persona descuenta ingredientes de la despensa y cambia MealSuggestion a COOKED.'
	},

	{
		id: 'pantry-service', label: 'Pantry / Stock Service', subtitle: 'Servicios compartidos',
		layer: 'tools', x: 1150, y: 530, status: 'online', tech: 'pantry_service / stock_service',
		details: 'Servicios compartidos de inventario: la API los llama directamente y las herramientas del agente delegan en ellos. Leen y actualizan PantryItem; stock_service descuenta ingredientes al confirmar una comida.'
	},
	{
		id: 'telegram-handler', label: 'Telegram Update', subtitle: 'handle_telegram_update',
		layer: 'api', x: 610, y: 430, status: 'online', tech: 'Telegram handler',
		details: 'Procesa updates de polling o webhook, persiste INBOUND, llama run_conversation y envía la respuesta; registra OUTBOUND_REPLY con estado de entrega.'
	},
	{
		id: 'data-channel', label: 'ChannelCommunication', subtitle: 'Historial + entrega',
		layer: 'data', x: 340, y: 430, status: 'online', tech: 'Persistencia',
		details: 'Persiste INBOUND y OUTBOUND_REPLY, incluido el estado de entrega; aporta los últimos 10 mensajes al contexto conversacional.'
	},
	{
		id: 'data-pantry', label: 'PantryItem', subtitle: 'Snapshot / stock persistido',
		layer: 'data', x: 1150, y: 430, status: 'online', tech: 'Persistencia',
		details: 'Inventario persistido leído al preparar el contexto y actualizado al agregar, consumir o confirmar una comida.'
	},
	{
		id: 'data-meals', label: 'AgentRun / MealSuggestion', subtitle: 'Pendiente → confirmada',
		layer: 'data', x: 880, y: 430, status: 'online', tech: 'Persistencia',
		details: 'AgentRun persiste estado y trazas de ejecución; MealSuggestion guarda el plan validado como pendiente. El stock no cambia hasta la confirmación; entonces pasa a COOKED.'
	},
	{
		id: 'data-preferences', label: 'Dietary Preferences', subtitle: 'Contexto del usuario',
		layer: 'data', x: 610, y: 530, status: 'online', tech: 'Persistencia',
		details: 'Preferencias dietéticas persistidas, cargadas como contexto para planificar sugerencias compatibles.'
	},
	{
		id: 'api-workflows',
		label: 'Workflows API',
		subtitle: 'Historial de ejecución',
		layer: 'api',
		x: 340,
		y: 300,
		status: 'online',
		tech: 'Django Ninja + JWT',
		details: 'Lista ejecuciones del usuario y devuelve el grafo de detalle de un AgentRun.',
		endpoints: ['GET /api/v1/workflows/', 'GET /api/v1/workflows/{run_id}/']
	},
	{
		id: 'meal-worker',
		label: 'Meal Worker',
		subtitle: 'Ejecución encolada',
		layer: 'tools',
		x: 90,
		y: 430,
		status: 'active',
		tech: 'Celery · plan_meal_task · Redis',
		details: 'enqueue_manual_meal crea AgentRun y encola plan_meal_task en Celery; el worker llama execute_meal_plan_run.'
	},
	{
		id: 'food-waste-worker',
		label: 'Food Waste Worker',
		subtitle: 'Ejecución Celery persistida',
		layer: 'tools',
		x: 90,
		y: 550,
		status: 'active',
		tech: 'Celery · Redis',
		details: 'run_food_waste_task recibe el ID del AgentRun creado por el trigger y llama execute_food_waste_run; despacho tras commit, reintentos acotados y recuperación de ejecuciones obsoletas.',
		endpoints: ['run_food_waste_task(run_id)', 'execute_food_waste_run(run_id)']
	},
	{
		id: 'food-waste-agent',
		label: 'Food Waste Agent',
		subtitle: 'Runtime autónomo · FOOD_WASTE',
		layer: 'ai',
		x: 880,
		y: 550,
		status: 'active',
		tech: 'LLMPort · tool loop acotado',
		details: 'Runtime autónomo independiente de Conversation Agent y Meal Plan Run. Observa despensa/caducidades, historial y preferencias; el LLM elige dinámicamente herramientas permitidas. Validación determinista, replanteamiento limitado y propuesta pendiente; nunca deduce stock.',
		endpoints: ['enqueue_food_waste_run(user, source)', 'execute_food_waste_run(run_id)', 'FOOD_WASTE']
	},
	{
		id: 'food-waste-tools',
		label: 'FOOD_WASTE Tools',
		subtitle: 'Selección dinámica permitida',
		layer: 'tools',
		x: 1150,
		y: 660,
		status: 'online',
		tech: 'ALLOWED_TOOLS · límite por iteración',
		details: 'El LLM selecciona entre observe_pantry, read_meal_history, read_preferences, propose_recipe, validate_recipe, save_suggestion y notify_user; runtime ejecuta y limita cada llamada.',
		endpoints: ['ALLOWED_TOOLS', 'MAX_ITERATIONS']
	},
	{
		id: 'data-images',
		label: 'UserImage / MinIO',
		subtitle: 'Almacenamiento de imágenes',
		layer: 'data',
		x: 340,
		y: 550,
		status: 'online',
		tech: 'PostgreSQL + MinIO',
		details: 'Persiste metadatos de imágenes subidas en UserImage y almacena los archivos en MinIO.',
		endpoints: ['POST /api/v1/images/upload/']
	},
	{
		id: 'food-waste-validator',
		label: 'Deterministic Validator',
		subtitle: 'Propuesta / replanificación',
		layer: 'ai',
		x: 880,
		y: 690,
		status: 'active',
		tech: 'validate_meal_plan · diet check',
		details: 'Valida determinísticamente cada receta y preferencias; si no pasa, devuelve errores al ciclo LLM para proponer de nuevo, con límite de iteraciones.',
		endpoints: ['validate_meal_plan', '_deterministic_diet_check']
	}
];

export const INITIAL_EDGES: GraphEdge[] = [
	// Canales -> API / Web
	{ id: 'e2', from: 'ch-telegram', to: 'telegram-handler', label: 'getUpdates / webhook', protocol: 'Webhook' },
	{ id: 'e3', from: 'web-app', to: 'web-client', label: 'Acciones UI', protocol: 'State' },
	{ id: 'e4', from: 'web-client', to: 'api-gateway', label: 'Auth JWT', protocol: 'HTTPS' },
	{ id: 'e5', from: 'web-client', to: 'api-pantry', label: '/pantry/*', protocol: 'HTTPS' },
	{ id: 'e6', from: 'web-client', to: 'api-meals', label: '/meals/*', protocol: 'HTTPS' },

	// API -> IA
	{ id: 'e7', from: 'api-gateway', to: 'telegram-handler', label: 'Telegram webhook', protocol: 'Webhook' },
	{ id: 'e8', from: 'api-pantry', to: 'pantry-service', label: 'Llamada directa a servicios', protocol: 'ToolCall' },
	{ id: 'tool-service', from: 'tool-pantry', to: 'pantry-service', label: 'Delegar list / add / consume', protocol: 'ToolCall' },
	{ id: 'e9', from: 'api-meals', to: 'meal-worker', label: 'enqueue_manual_meal (202)', protocol: 'State' },
	{ id: 'worker-run', from: 'meal-worker', to: 'ai-recommender', label: 'execute_meal_plan_run', protocol: 'ToolCall' },
	{ id: 'manual-run', from: 'api-meals', to: 'data-meals', label: 'Crear AgentRun', protocol: 'State' },
	{ id: 'api-confirm', from: 'api-meals', to: 'tool-confirm', label: 'deduct_ingredients_for_recipe', protocol: 'ToolCall' },
	{ id: 'web-workflows', from: 'web-client', to: 'api-workflows', label: '/workflows/*', protocol: 'HTTPS' },
	{ id: 'workflow-data', from: 'api-workflows', to: 'data-meals', label: 'Consultar ejecución', protocol: 'State' },
	{ id: 'link-notify', from: 'api-gateway', to: 'notifications', label: 'Test de vinculación Telegram', protocol: 'ToolCall' },
	{ id: 'notify-send', from: 'notifications', to: 'ch-telegram', label: 'OUTBOUND_PROACTIVE', protocol: 'HTTPS' },
	{ id: 'notify-log', from: 'notifications', to: 'data-channel', label: 'Persistir entrega', protocol: 'State' },
	{ id: 'scheduled-stock', from: 'scheduled-tasks', to: 'data-pantry', label: 'Leer stock / auditoría', protocol: 'State' },
	{ id: 'scheduled-meals', from: 'scheduled-tasks', to: 'data-meals', label: 'generate_meal_plan → MealSuggestion', protocol: 'LLM' },
	{ id: 'scheduled-notify', from: 'scheduled-tasks', to: 'notifications', label: 'Auditoría → WEB_PANEL', protocol: 'ToolCall' },
	{ id: 'pantry-change-trigger', from: 'data-pantry', to: 'food-waste-worker', label: 'Señal post_save/post_delete → encolar', protocol: 'State' },
	{ id: 'food-waste-hourly', from: 'scheduled-tasks', to: 'food-waste-worker', label: 'Cada hora · run_food_waste_sweep', protocol: 'Cron' },
	{ id: 'food-waste-dispatch', from: 'food-waste-worker', to: 'food-waste-agent', label: 'execute_food_waste_run(run_id)', protocol: 'ToolCall' },
	{ id: 'food-waste-scheduled-run', from: 'scheduled-tasks', to: 'data-meals', label: 'Crear AgentRun · FOOD_WASTE', protocol: 'State' },
	{ id: 'food-waste-pantry-run', from: 'data-pantry', to: 'data-meals', label: 'Señal de cambio → crear AgentRun', protocol: 'State' },
	{ id: 'food-waste-run-persist', from: 'food-waste-worker', to: 'data-meals', label: 'Persistir estado, transiciones y resultados', protocol: 'State' },
	{ id: 'food-waste-observe-pantry', from: 'data-pantry', to: 'food-waste-agent', label: 'Stock + fechas de caducidad', protocol: 'State' },
	{ id: 'food-waste-observe-history', from: 'data-meals', to: 'food-waste-agent', label: 'Historial de comidas', protocol: 'State' },
	{ id: 'food-waste-observe-preferences', from: 'data-preferences', to: 'food-waste-agent', label: 'Preferencias dietéticas', protocol: 'State' },
	{ id: 'food-waste-tool-choice', from: 'food-waste-agent', to: 'food-waste-tools', label: 'LLM elige tools permitidas', protocol: 'ToolCall' },
	{ id: 'food-waste-validate', from: 'food-waste-tools', to: 'food-waste-validator', label: 'propose_recipe → validate_recipe', protocol: 'ToolCall' },
	{ id: 'food-waste-replan', from: 'food-waste-validator', to: 'food-waste-agent', label: 'Errores → replantear', protocol: 'State' },
	{ id: 'food-waste-pending', from: 'food-waste-agent', to: 'data-meals', label: 'Guardar MealSuggestion pending', protocol: 'State' },
	{ id: 'food-waste-notify', from: 'food-waste-agent', to: 'notifications', label: 'Sugerencia · Telegram si vinculado', protocol: 'ToolCall' },
	{ id: 'food-waste-trace', from: 'data-meals', to: 'api-workflows', label: 'AgentRun y trazas consultables', protocol: 'State' },
	{ id: 'food-waste-confirm-only', from: 'tool-confirm', to: 'pantry-service', label: 'Única deducción: confirmación explícita', protocol: 'ToolCall' },

	// IA -> Tools
	{ id: 'e10', from: 'ai-agent', to: 'tool-pantry', label: 'Consultar/Editar', protocol: 'ToolCall' },
	{ id: 'e11', from: 'ai-agent', to: 'tool-suggest', label: 'Selección determinista: sugerir', protocol: 'ToolCall' },
	{ id: 'e12', from: 'ai-agent', to: 'ai-nlp', label: 'plan_agent_turn(contexto)', protocol: 'LLM' },
	{ id: 'planner-result', from: 'ai-nlp', to: 'ai-agent', label: 'AgentTurnSchema', protocol: 'State' },
	{ id: 'e13', from: 'tool-suggest', to: 'ai-recommender', label: 'execute_meal_plan_run', protocol: 'ToolCall' },
	{ id: 'e14', from: 'ai-agent', to: 'tool-confirm', label: 'Selección determinista: confirmar', protocol: 'ToolCall' },
	{ id: 'tg-in', from: 'telegram-handler', to: 'data-channel', label: 'Persistir INBOUND', protocol: 'State' },
	{ id: 'tg-run', from: 'telegram-handler', to: 'ai-agent', label: 'run_conversation', protocol: 'ToolCall' },
	{ id: 'tg-history', from: 'data-channel', to: 'ai-agent', label: 'Últimos 10 mensajes', protocol: 'State' },
	{ id: 'tg-snapshot', from: 'data-pantry', to: 'ai-agent', label: 'Snapshot actual', protocol: 'State' },
	{ id: 'tg-preferences', from: 'data-preferences', to: 'ai-agent', label: 'Preferencias dietéticas', protocol: 'State' },
	{ id: 'pantry-save', from: 'pantry-service', to: 'data-pantry', label: 'Leer / actualizar stock', protocol: 'State' },
	{ id: 'run-create', from: 'tool-suggest', to: 'data-meals', label: 'Crear AgentRun', protocol: 'State' },
	{ id: 'meal-save', from: 'ai-recommender', to: 'data-meals', label: 'Validar / persistir MealSuggestion', protocol: 'State' },
	{ id: 'meal-replan', from: 'ai-recommender', to: 'ai-nlp', label: 'Validación fallida → replantear', protocol: 'LLM' },
	{ id: 'cooked-stock', from: 'tool-confirm', to: 'pantry-service', label: 'Descontar ingredientes', protocol: 'ToolCall' },
	{ id: 'cooked-save', from: 'tool-confirm', to: 'data-meals', label: 'Estado COOKED', protocol: 'State' },
	{ id: 'tg-result', from: 'ai-agent', to: 'telegram-handler', label: 'Respuesta del turno', protocol: 'State' },
	{ id: 'tg-send', from: 'telegram-handler', to: 'ch-telegram', label: 'sendMessage', protocol: 'HTTPS' },
	{ id: 'tg-out', from: 'telegram-handler', to: 'data-channel', label: 'OUTBOUND_REPLY + delivery status', protocol: 'State' },
	{ id: 'upload-image', from: 'api-gateway', to: 'data-images', label: 'POST /api/v1/images/upload/', protocol: 'State' },

];

export const FLOW_SIMULATIONS: FlowSimulation[] = [
	{
		id: 'sim-telegram-agent',
		name: 'Telegram: conversación completa',
		description: 'Update → INBOUND → historial, despensa y preferencias → plan estructurado → herramientas, validación y replanteamiento. La sugerencia queda pendiente sin descontar stock; solo confirmarla lo descuenta. AgentRun y entrega quedan trazados.',
		nodeIds: ['ch-telegram', 'telegram-handler', 'data-channel', 'ai-agent', 'ai-nlp', 'data-pantry', 'data-preferences', 'tool-pantry', 'pantry-service', 'tool-suggest', 'data-meals', 'ai-recommender', 'tool-confirm'],
		edgeIds: ['e2', 'tg-in', 'tg-run', 'tg-history', 'tg-snapshot', 'tg-preferences', 'e12', 'planner-result', 'e10', 'tool-service', 'pantry-save', 'e11', 'run-create', 'e13', 'meal-save', 'meal-replan', 'e14', 'cooked-stock', 'cooked-save', 'tg-result', 'tg-send', 'tg-out']
	},
	{
		id: 'sim-web-pantry',
		name: 'Despensa en Web',
		description: 'La web consulta o agrega despensa mediante API autenticada y servicios de inventario.',
		nodeIds: ['web-app', 'web-client', 'api-pantry', 'pantry-service', 'data-pantry'],
		edgeIds: ['e3', 'e5', 'e8', 'pantry-save']
	},
	{
		id: 'sim-meal-ai',
		name: 'Recomendación IA en Web',
		description: 'Desde /meals se solicita un plan de comida (202); la web hace polling de estado hasta que la ejecución valida y persiste la sugerencia.',
		nodeIds: ['web-app', 'web-client', 'api-meals', 'meal-worker', 'ai-recommender', 'data-meals', 'tool-confirm', 'pantry-service', 'data-pantry'],
		edgeIds: ['e3', 'e6', 'e9', 'manual-run', 'worker-run', 'meal-save', 'api-confirm', 'cooked-stock', 'pantry-save', 'cooked-save']
	},
	{
		id: 'sim-telegram-link',
		name: 'Vinculación Telegram',
		description: 'La web vincula el chat y solicita un mensaje de prueba; notify_user envía y persiste el resultado.',
		nodeIds: ['web-app', 'web-client', 'api-gateway', 'notifications', 'ch-telegram', 'data-channel'],
		edgeIds: ['e3', 'e4', 'link-notify', 'notify-send', 'notify-log']
	},
	{
		id: 'sim-food-waste-agent',
		name: 'Agente autónomo antidesperdicio',
		description: 'Beat horario o cambio de despensa → AgentRun FOOD_WASTE persistido → worker Celery → observación de caducidades/stock, historial y preferencias. El LLM elige tools; la propuesta pasa validación determinista con replanteamiento acotado y queda pendiente. Notifica por Telegram si está vinculado; solo la confirmación explícita deduce stock. Trazas visibles en Workflows API.',
		nodeIds: ['scheduled-tasks', 'api-pantry', 'food-waste-worker', 'food-waste-agent', 'data-pantry', 'data-meals', 'data-preferences', 'food-waste-tools', 'food-waste-validator', 'notifications', 'ch-telegram', 'tool-confirm', 'pantry-service', 'api-workflows'],
		edgeIds: ['food-waste-hourly', 'pantry-change-trigger', 'food-waste-scheduled-run', 'food-waste-pantry-run', 'food-waste-dispatch', 'food-waste-run-persist', 'food-waste-observe-pantry', 'food-waste-observe-history', 'food-waste-observe-preferences', 'food-waste-tool-choice', 'food-waste-validate', 'food-waste-replan', 'food-waste-pending', 'food-waste-notify', 'notify-send', 'food-waste-trace', 'food-waste-confirm-only', 'cooked-save', 'workflow-data']
	}
];
