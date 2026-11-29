export type LayerId = 'channels' | 'web' | 'api' | 'ai' | 'tools' | 'crons';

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
		description: 'Gateway REST, autenticación y webhooks'
	},
	ai: {
		id: 'ai',
		label: 'IA',
		color: '#A855F7',
		bg: 'rgba(168, 85, 247, 0.14)',
		badge: 'IA',
		description: 'Agentes LLM, NLP de despensa y recomendación'
	},
	tools: {
		id: 'tools',
		label: 'Tools',
		color: '#10B981',
		bg: 'rgba(16, 185, 129, 0.14)',
		badge: 'TOOL',
		description: 'Herramientas ejecutables invocadas por la IA'
	},
	crons: {
		id: 'crons',
		label: 'Crons',
		color: '#F59E0B',
		bg: 'rgba(245, 158, 11, 0.14)',
		badge: 'CRON',
		description: 'Tareas programadas y automatizaciones'
	}
};

export const INITIAL_NODES: GraphNode[] = [
	// CANALES (Columna izquierda)
	{
		id: 'ch-whatsapp',
		label: 'WhatsApp Bot',
		subtitle: 'Mensajería & Audio',
		layer: 'channels',
		x: 90,
		y: 120,
		status: 'online',
		tech: 'Meta Cloud API',
		details: 'Recibe notas de voz, fotos de tickets y texto natural para actualizar la despensa o pedir recetas.',
		endpoints: ['POST /webhooks/whatsapp']
	},
	{
		id: 'ch-telegram',
		label: 'Telegram Bot',
		subtitle: 'Comandos rápidos',
		layer: 'channels',
		x: 90,
		y: 280,
		status: 'online',
		tech: 'Telegram Bot API',
		details: 'Canal alternativo con botones inline para confirmar platillos cocinados y consultar inventario.',
		endpoints: ['POST /webhooks/telegram']
	},
	{
		id: 'ch-push',
		label: 'Push & Alertas',
		subtitle: 'Notificaciones',
		layer: 'channels',
		x: 90,
		y: 440,
		status: 'active',
		tech: 'WebPush / WhatsApp Template',
		details: 'Envía recordatorios de caducidad próxima y sugerencias de menú antes de cada comida.',
		endpoints: ['POST /notifications/dispatch']
	},

	// WEB (Columna 2)
	{
		id: 'web-app',
		label: 'Chefsito Web',
		subtitle: 'SvelteKit 5 UI',
		layer: 'web',
		x: 340,
		y: 170,
		status: 'online',
		tech: 'Svelte 5 + Vite',
		details: 'Aplicación principal con rutas /home, /pantry, /meals y /auth conectadas al cliente API.',
		endpoints: ['/home', '/pantry', '/meals', '/auth']
	},
	{
		id: 'web-client',
		label: 'API Client & Auth',
		subtitle: 'Token + Fetcher',
		layer: 'web',
		x: 340,
		y: 360,
		status: 'online',
		tech: 'auth.svelte.ts + client.ts',
		details: 'Gestiona JWT, cabeceras Authorization y tipado estricto de respuestas en src/lib/api/services.ts.',
		endpoints: ['apiRequest<T>()']
	},

	// API (Columna 3 - Centro)
	{
		id: 'api-gateway',
		label: 'API Gateway',
		subtitle: 'FastAPI / REST v1',
		layer: 'api',
		x: 610,
		y: 120,
		status: 'online',
		tech: 'FastAPI + JWT',
		details: 'Enruta peticiones autenticadas de usuarios, despensa y comidas.',
		endpoints: ['/api/v1/users/login/', '/api/v1/users/register/']
	},
	{
		id: 'api-pantry',
		label: 'Pantry API',
		subtitle: 'Inventario & Texto',
		layer: 'api',
		x: 610,
		y: 280,
		status: 'online',
		tech: 'REST + NLP',
		details: 'Recibe texto libre o consultas estructuradas para mantener el stock de ingredientes.',
		endpoints: ['GET /api/v1/pantry/', 'POST /api/v1/pantry/text/']
	},
	{
		id: 'api-meals',
		label: 'Meals API',
		subtitle: 'Historial & Confirmación',
		layer: 'api',
		x: 610,
		y: 440,
		status: 'online',
		tech: 'REST + Gamification',
		details: 'Registra comidas manuales, lista historial y confirma platillos cocinados descontando stock.',
		endpoints: ['GET /api/v1/meals/', 'POST /api/v1/meals/manual/', 'POST /api/v1/meals/{id}/confirm-cooked/']
	},

	// IA (Columna 4)
	{
		id: 'ai-agent',
		label: 'Chefsito Agent',
		subtitle: 'Orquestador LLM',
		layer: 'ai',
		x: 880,
		y: 160,
		status: 'active',
		tech: 'LLM Function Calling',
		details: 'Cerebro central que decide qué herramientas invocar según la intención del usuario o un cron.',
		endpoints: ['agent.run(context)']
	},
	{
		id: 'ai-nlp',
		label: 'Pantry NLP Parser',
		subtitle: 'Extracción estructurada',
		layer: 'ai',
		x: 880,
		y: 330,
		status: 'active',
		tech: 'Structured Outputs',
		details: 'Convierte frases como "compré 2kg de tomate y leche" en items tipados con cantidad y categoría.',
		endpoints: ['parsePantryText()']
	},
	{
		id: 'ai-recommender',
		label: 'Meal Recommender',
		subtitle: 'Sugerencias con IA',
		layer: 'ai',
		x: 880,
		y: 490,
		status: 'active',
		tech: 'RAG + Macros',
		details: 'Genera recetas personalizadas priorizando ingredientes próximos a vencer en la despensa.',
		endpoints: ['suggestMeals()']
	},

	// TOOLS (Columna 5)
	{
		id: 'tool-pantry',
		label: 'Pantry Tool',
		subtitle: 'CRUD Inventario',
		layer: 'tools',
		x: 1150,
		y: 120,
		status: 'online',
		tech: 'Function Tool',
		details: 'Lee, agrega y descuenta ingredientes de la despensa del usuario de forma atómica.'
	},
	{
		id: 'tool-recipes',
		label: 'Recipe Search Tool',
		subtitle: 'Catálogo & Match',
		layer: 'tools',
		x: 1150,
		y: 280,
		status: 'online',
		tech: 'Vector / SQL Search',
		details: 'Busca recetas compatibles con los ingredientes disponibles y restricciones dietéticas.'
	},
	{
		id: 'tool-macros',
		label: 'Macro Calculator',
		subtitle: 'Nutrición & Calorías',
		layer: 'tools',
		x: 1150,
		y: 440,
		status: 'online',
		tech: 'Nutrition Engine',
		details: 'Calcula proteínas, carbohidratos, grasas y puntaje de aprovechamiento por platillo.'
	},

	// CRONS (Fila inferior / lateral)
	{
		id: 'cron-expiry',
		label: 'Expiration Watcher',
		subtitle: 'Diario 09:00 AM',
		layer: 'crons',
		x: 340,
		y: 540,
		status: 'scheduled',
		tech: 'Cron 0 9 * * *',
		details: 'Escanea ingredientes por vencer en las próximas 48h y dispara alertas inteligentes.'
	},
	{
		id: 'cron-digest',
		label: 'Weekly Meal Digest',
		subtitle: 'Domingos 18:00',
		layer: 'crons',
		x: 610,
		y: 590,
		status: 'scheduled',
		tech: 'Cron 0 18 * * 0',
		details: 'Genera el resumen semanal de cocina, racha de gamificación y lista de compras sugerida.'
	}
];

export const INITIAL_EDGES: GraphEdge[] = [
	// Canales -> API / Web
	{ id: 'e1', from: 'ch-whatsapp', to: 'api-gateway', label: 'Webhook mensaje', protocol: 'Webhook' },
	{ id: 'e2', from: 'ch-telegram', to: 'api-gateway', label: 'Bot update', protocol: 'Webhook' },
	{ id: 'e3', from: 'web-app', to: 'web-client', label: 'Acciones UI', protocol: 'State' },
	{ id: 'e4', from: 'web-client', to: 'api-gateway', label: 'Auth JWT', protocol: 'HTTPS' },
	{ id: 'e5', from: 'web-client', to: 'api-pantry', label: '/pantry/*', protocol: 'HTTPS' },
	{ id: 'e6', from: 'web-client', to: 'api-meals', label: '/meals/*', protocol: 'HTTPS' },

	// API -> IA
	{ id: 'e7', from: 'api-gateway', to: 'ai-agent', label: 'Intent usuario', protocol: 'LLM' },
	{ id: 'e8', from: 'api-pantry', to: 'ai-nlp', label: 'Texto libre', protocol: 'LLM' },
	{ id: 'e9', from: 'api-meals', to: 'ai-recommender', label: 'Pedir receta', protocol: 'LLM' },

	// IA -> Tools
	{ id: 'e10', from: 'ai-agent', to: 'tool-pantry', label: 'Consultar/Editar', protocol: 'ToolCall' },
	{ id: 'e11', from: 'ai-agent', to: 'tool-recipes', label: 'Buscar receta', protocol: 'ToolCall' },
	{ id: 'e12', from: 'ai-nlp', to: 'tool-pantry', label: 'Guardar items', protocol: 'ToolCall' },
	{ id: 'e13', from: 'ai-recommender', to: 'tool-recipes', label: 'Filtrar match', protocol: 'ToolCall' },
	{ id: 'e14', from: 'ai-recommender', to: 'tool-macros', label: 'Calcular macros', protocol: 'ToolCall' },

	// Crons -> API / IA / Canales
	{ id: 'e15', from: 'cron-expiry', to: 'api-pantry', label: 'Check stock', protocol: 'Cron' },
	{ id: 'e16', from: 'cron-expiry', to: 'ch-push', label: 'Alerta vencimiento', protocol: 'Cron' },
	{ id: 'e17', from: 'cron-digest', to: 'ai-recommender', label: 'Plan semanal', protocol: 'Cron' },
	{ id: 'e18', from: 'ch-push', to: 'ch-whatsapp', label: 'Template msg', protocol: 'Webhook' }
];

export const FLOW_SIMULATIONS: FlowSimulation[] = [
	{
		id: 'sim-whatsapp-pantry',
		name: 'Despensa por WhatsApp',
		description: 'El usuario envía "Compré 1kg de pollo y espinacas" por WhatsApp; la IA lo estructura y actualiza la despensa.',
		nodeIds: ['ch-whatsapp', 'api-gateway', 'ai-agent', 'ai-nlp', 'tool-pantry', 'api-pantry', 'web-client', 'web-app'],
		edgeIds: ['e1', 'e7', 'e12', 'e5', 'e3']
	},
	{
		id: 'sim-meal-ai',
		name: 'Recomendación IA en Web',
		description: 'Desde /meals se solicita una sugerencia; la IA cruza despensa, recetas y macros en tiempo real.',
		nodeIds: ['web-app', 'web-client', 'api-meals', 'ai-recommender', 'tool-recipes', 'tool-macros'],
		edgeIds: ['e3', 'e6', 'e9', 'e13', 'e14']
	},
	{
		id: 'sim-cron-expiry',
		name: 'Cron de Caducidad',
		description: 'El cron diario detecta ingredientes por vencer y dispara alertas hacia Push y WhatsApp.',
		nodeIds: ['cron-expiry', 'api-pantry', 'ch-push', 'ch-whatsapp'],
		edgeIds: ['e15', 'e16', 'e18']
	}
];
