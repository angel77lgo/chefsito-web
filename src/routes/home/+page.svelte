<script lang="ts">
	import { goto } from '$app/navigation';
	import { onDestroy, tick } from 'svelte';
	import { fly, scale, fade } from 'svelte/transition';
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import {
		ApiRequestError,
		addPantryText,
		authStore,
		confirmDishCooked,
		getMealHistory,
		getPantry,
		testTelegramLink,
		type MealSuggestionOut,
		type StructuredPantryItemOut,
		type StructuredPantryOut
	} from '#lib';
	import { generateManualMeal } from '../../lib/api/services';
	import {
		getCategoryIcon,
		getFreshnessInfo,
		getQuantityPercent
	} from '../../lib/utils/gamification';
	import '#lib/styles/home.css';

	const MEAL_TYPES = [
		{ value: 'desayuno', label: 'Desayuno', icon: 'bakery_dining' },
		{ value: 'comida', label: 'Comida', icon: 'lunch_dining' },
		{ value: 'cena', label: 'Cena', icon: 'dinner_dining' },
		{ value: 'snack', label: 'Snack', icon: 'local_cafe' }
	] as const;

	const AGENT_PIPELINE = [
		{ id: 'PERCEIVING', label: 'Percepción', desc: 'Leyendo despensa y caducidad' },
		{ id: 'PLANNING', label: 'Planeación', desc: 'Combinando ingredientes clave' },
		{ id: 'VERIFYING', label: 'Verificación', desc: 'Validando stock determinista' },
		{ id: 'REPLANNING', label: 'Autocorrección', desc: 'Ajustando por stock bajo/caducado' },
		{ id: 'COMMITTED', label: 'Confirmado', desc: 'Misión lista para cocinar' }
	] as const;

	type AgentStageId = (typeof AGENT_PIPELINE)[number]['id'];

	let isPantryModalOpen = $state(false);
	let pantryInput = $state('');
	let pantryFeedback = $state('');
	let pantryFeedbackIsError = $state(false);
	let pantryModalError = $state('');

	let isMealModalOpen = $state(false);

	let isTelegramModalOpen = $state(false);
	let telegramChatId = $state(
		typeof window !== 'undefined' ? localStorage.getItem('chefsito.telegramChatId') || '' : ''
	);
	let telegramLinkedChatId = $state(
		typeof window !== 'undefined' ? localStorage.getItem('chefsito.telegramChatId') || '' : ''
	);
	let telegramMessage = $state('');
	let isSendingTelegram = $state(false);
	let telegramFeedback = $state('');
	let telegramFeedbackIsError = $state(false);
	const telegramBotUsername = (
		(import.meta.env.PUBLIC_TELEGRAM_BOT_USERNAME as string | undefined) || ''
	).replace(/^@/, '');
	let selectedMealType = $state<string>('comida');
	let pantryOptions = $state<StructuredPantryItemOut[] | null>(null);
	let selectedIngredients = $state<string[]>([]);
	let isLoadingMealPantry = $state(false);
	let isGeneratingMeal = $state(false);
	const mealProgressStages = [
		{ title: 'Revisando tu despensa', detail: 'Buscamos ingredientes y cantidades disponibles.', icon: 'inventory_2' },
		{ title: 'Pensando una combinación', detail: 'Estamos creando una receta para el tipo de platillo elegido.', icon: 'lightbulb' },
		{ title: 'Comprobando la receta', detail: 'Verificamos que los ingredientes y pasos tengan sentido.', icon: 'fact_check' }
	];
	let mealModalError = $state('');
	let mealGenerationFailed = $state(false);
	let generatedMeal = $state<MealSuggestionOut | null>(null);
	let mealModalController: AbortController | null = null;
	let mealModalTrigger: HTMLElement | null = null;
	let mealModalTitle = $state<HTMLHeadingElement>();
	let mealCloseButton = $state<HTMLButtonElement>();
	let mealSubmitButton = $state<HTMLButtonElement>();

	// Command Center live state
	let pantrySummary = $state<StructuredPantryOut | null>(null);
	let mealHistory = $state<MealSuggestionOut[]>([]);
	let mealHistoryRequest = 0;
	let isLoadingDashboard = $state(false);
	let cookingMealId = $state<string | null>(null);
	let celebratedMealId = $state<string | null>(null);
	let achievementToast = $state('');

	// Agent X-Ray pipeline state
	let activeStageIndex = $state(4);
	let shieldTriggered = $state(false);
	let isSimulatingAgent = $state(false);

	const animatedHealth = new Tween(100, { duration: 550, easing: cubicOut });
	const animatedCompleted = new Tween(0, { duration: 500, easing: cubicOut });

	const allPantryItems = $derived.by(() => {
		if (!pantrySummary) return [] as StructuredPantryItemOut[];
		return pantrySummary.categories.flatMap((c) => c.items);
	});

	const urgentItemsCount = $derived.by(() => {
		return allPantryItems.filter((item) => getFreshnessInfo(item.expires_at).isUrgent).length;
	});

	const completedMealsCount = $derived.by(() => {
		return mealHistory.filter((m) => m.status.toLowerCase() === 'cooked').length;
	});

	const activeMissions = $derived.by(() => {
		return mealHistory.filter((m) => m.status.toLowerCase() !== 'cooked').slice(0, 4);
	});

	const pantryHealthPercent = $derived.by(() => {
		if (!pantrySummary || pantrySummary.total_items === 0) return 100;
		const penalty = pantrySummary.expired_count * 18 + pantrySummary.low_stock_count * 8;
		return Math.max(15, Math.min(100, 100 - penalty));
	});

	$effect(() => {
		animatedHealth.target = pantryHealthPercent;
		animatedCompleted.target = completedMealsCount;
	});

	async function loadDashboardState() {
		const token = authStore.accessToken;
		if (!token) return;
		isLoadingDashboard = true;
		try {
			const [pantryRes] = await Promise.all([getPantry(token), refreshMealHistory(token)]);
			if (authStore.accessToken !== token) return;
			pantrySummary = pantryRes;
			shieldTriggered = pantryRes.expired_count > 0 || pantryRes.low_stock_count > 0;
		} catch {
			// Silent fallback: modals still handle explicit errors
		} finally {
			isLoadingDashboard = false;
		}
	}

	async function refreshMealHistory(token: string) {
		const request = ++mealHistoryRequest;
		try {
			const meals = await getMealHistory(token, { limit: 12, offset: 0 });
			if (request === mealHistoryRequest && authStore.accessToken === token) mealHistory = meals;
		} catch {
			// A history refresh failure does not change the recipe shown in the dialog.
		}
	}

	async function runAgentPipelineAnimation(withShield: boolean) {
		if (isSimulatingAgent) return;
		isSimulatingAgent = true;
		shieldTriggered = withShield;
		const sequence: AgentStageId[] = withShield
			? ['PERCEIVING', 'PLANNING', 'VERIFYING', 'REPLANNING', 'COMMITTED']
			: ['PERCEIVING', 'PLANNING', 'VERIFYING', 'COMMITTED'];

		for (const stage of sequence) {
			activeStageIndex = AGENT_PIPELINE.findIndex((s) => s.id === stage);
			await new Promise((r) => setTimeout(r, 320));
		}
		isSimulatingAgent = false;
	}

	async function handleCookMission(meal: MealSuggestionOut) {
		const token = authStore.accessToken;
		if (!token || cookingMealId) return;
		cookingMealId = meal.id;
		try {
			await confirmDishCooked(meal.id, token);
			celebratedMealId = meal.id;
			achievementToast = '+1 Comida rescatada • Despensa actualizada';
			await loadDashboardState();
			setTimeout(() => {
				celebratedMealId = null;
			}, 750);
			setTimeout(() => {
				achievementToast = '';
			}, 3400);
		} catch (error) {
			pantryFeedbackIsError = true;
			pantryFeedback =
				error instanceof ApiRequestError ? error.message : 'No se pudo confirmar el platillo.';
		} finally {
			cookingMealId = null;
		}
	}

	$effect(() => {
		const token = authStore.accessToken;
		resetMealModal();
		if (!token) {
			goto('/');
		} else {
			loadDashboardState();
		}
	});

	onDestroy(() => {
		mealModalController?.abort();
		mealHistoryRequest++;
	});

	function openPantryModal() {
		pantryModalError = '';
		isPantryModalOpen = true;
	}

	function closePantryModal() {
		isPantryModalOpen = false;
	}

	async function loadMealPantry(token: string, signal: AbortSignal) {
		isLoadingMealPantry = true;
		try {
			const pantry = await getPantry(token);
			if (signal.aborted || authStore.accessToken !== token) return;
			pantryOptions = pantry.categories.flatMap((group) => group.items);
		} catch (error) {
			if (signal.aborted || authStore.accessToken !== token) return;
			if (error instanceof ApiRequestError && error.status === 401) {
				resetMealModal();
				authStore.clear();
				await goto('/');
				return;
			}
			mealModalError =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudieron cargar los ingredientes de tu despensa.';
		} finally {
			if (!signal.aborted && authStore.accessToken === token) isLoadingMealPantry = false;
		}
	}

	function resetMealModal() {
		mealModalController?.abort();
		mealModalController = null;
		mealModalTrigger = null;
		isMealModalOpen = false;
		isGeneratingMeal = false;
		isLoadingMealPantry = false;
		mealModalError = '';
		mealGenerationFailed = false;
		generatedMeal = null;
		selectedMealType = 'comida';
		selectedIngredients = [];
		pantryOptions = null;
	}

	function openMealModal(event: MouseEvent) {
		if (isMealModalOpen) return;
		if (isGeneratingMeal) {
			isMealModalOpen = true;
			void tick().then(() => mealCloseButton?.focus());
			return;
		}
		const token = authStore.accessToken;
		if (!token) {
			void goto('/');
			return;
		}

		const controller = new AbortController();
		mealModalController = controller;
		mealModalTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
		isMealModalOpen = true;
		void loadMealPantry(token, controller.signal);
		void tick().then(() => {
			if (!controller.signal.aborted) mealCloseButton?.focus();
		});
	}

	function toggleIngredient(name: string) {
		if (selectedIngredients.includes(name)) {
			selectedIngredients = selectedIngredients.filter((item) => item !== name);
		} else {
			selectedIngredients = [...selectedIngredients, name];
		}
	}

	function closeMealModal() {
		const trigger = mealModalTrigger;
		if (isGeneratingMeal) {
			isMealModalOpen = false;
			void tick().then(() => trigger?.focus());
			return;
		}
		resetMealModal();
		void tick().then(() => {
			if (!isMealModalOpen) trigger?.focus();
		});
	}

	function openTelegramModal() {
		telegramFeedback = '';
		telegramFeedbackIsError = false;
		isTelegramModalOpen = true;
	}

	function closeTelegramModal() {
		isTelegramModalOpen = false;
	}

	function handleTelegramUnlink() {
		telegramLinkedChatId = '';
		telegramChatId = '';
		telegramFeedback = 'Telegram desvinculado de este navegador.';
		telegramFeedbackIsError = false;
		if (typeof window !== 'undefined') {
			localStorage.removeItem('chefsito.telegramChatId');
		}
	}

	async function handleTelegramLink(event: SubmitEvent) {
		event.preventDefault();
		const token = authStore.accessToken;
		if (!token) {
			goto('/auth');
			return;
		}
		const trimmedChatId = telegramChatId.trim();
		if (!trimmedChatId) {
			telegramFeedback = 'Ingresa tu Chat ID de Telegram para continuar.';
			telegramFeedbackIsError = true;
			return;
		}

		isSendingTelegram = true;
		telegramFeedback = '';
		telegramFeedbackIsError = false;

		try {
			const res = await testTelegramLink(
				{
					chat_id: trimmedChatId,
					message: telegramMessage.trim() || undefined
				},
				token
			);

			if (res.status === 'DELIVERED') {
				telegramLinkedChatId = trimmedChatId;
				if (typeof window !== 'undefined') {
					localStorage.setItem('chefsito.telegramChatId', trimmedChatId);
				}
				telegramFeedback = 'Telegram vinculado. Revisa tu chat para confirmar el mensaje de prueba.';
				telegramFeedbackIsError = false;
				achievementToast = 'Telegram vinculado correctamente';
				setTimeout(() => {
					achievementToast = '';
				}, 3200);
			} else {
				telegramFeedback = res.error || 'No se pudo entregar el mensaje de prueba.';
				telegramFeedbackIsError = true;
			}
		} catch (err) {
			telegramFeedback =
				err instanceof ApiRequestError
					? err.message
					: 'Error de conexión al intentar vincular Telegram.';
			telegramFeedbackIsError = true;
		} finally {
			isSendingTelegram = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			if (isPantryModalOpen) closePantryModal();
			if (isMealModalOpen) closeMealModal();
			if (isTelegramModalOpen) closeTelegramModal();
		}
	}

	async function handleMealSubmit(event: SubmitEvent) {
		event.preventDefault();
		const signal = mealModalController?.signal;
		if (!signal || signal.aborted || isGeneratingMeal || isLoadingMealPantry || generatedMeal) return;
		mealModalError = '';
		mealGenerationFailed = false;

		if (selectedIngredients.length > 0 && selectedIngredients.length < 3) {
			mealModalError = 'Selecciona al menos 3 ingredientes o ninguno para usar toda tu despensa.';
			return;
		}

		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		isGeneratingMeal = true;
		void tick().then(() => {
			if (!signal.aborted && isGeneratingMeal) mealCloseButton?.focus();
		});

		try {
			const meal = await generateManualMeal(
				{
					meal_type: selectedMealType,
					...(selectedIngredients.length >= 3 ? { ingredient_names: selectedIngredients } : {})
				},
				token,
				signal
			);
			if (signal.aborted || authStore.accessToken !== token) return;
			generatedMeal = meal;
			void refreshMealHistory(token);
			void tick().then(() => {
				if (!signal.aborted && generatedMeal) mealModalTitle?.focus();
			});
		} catch (error) {
			if (signal.aborted || authStore.accessToken !== token) return;
			if (error instanceof ApiRequestError && error.status === 401) {
				resetMealModal();
				authStore.clear();
				await goto('/');
				return;
			}
			mealGenerationFailed = true;
			mealModalError =
				error instanceof Error && error.message
					? error.message
					: 'No pudimos preparar la receta. Intenta de nuevo.';
			void tick().then(() => {
				if (!signal.aborted && mealGenerationFailed) mealSubmitButton?.focus();
			});
		} finally {
			if (!signal.aborted && authStore.accessToken === token) isGeneratingMeal = false;
		}
	}

	function startAnotherMeal() {
		const signal = mealModalController?.signal;
		generatedMeal = null;
		void tick().then(() => {
			if (signal && !signal.aborted) mealModalTitle?.focus();
		});
	}

	function handlePantrySubmit(event: SubmitEvent) {
		event.preventDefault();
		pantryModalError = '';

		const value = pantryInput.trim();
		if (!value) {
			pantryModalError = 'Escribe al menos un ingrediente.';
			return;
		}

		const token = authStore.accessToken;
		if (!token) {
			goto('/');
			return;
		}

		pantryInput = '';
		isPantryModalOpen = false;
		pantryFeedbackIsError = false;
		pantryFeedback = 'Despensa enviada. Procesando ingredientes en segundo plano...';

		void addPantryText({ text: value }, token)
			.then((created) => {
				const items = Array.isArray(created) ? created : [];
				if (items.length > 0) {
					const names = items.map((item) => item.name).join(', ');
					pantryFeedbackIsError = false;
					pantryFeedback = `Se registraron ${items.length} ingrediente(s): ${names}.`;
				}
			})
			.catch(async (error) => {
				if (error instanceof ApiRequestError && error.status === 401) {
					authStore.clear();
					await goto('/');
					return;
				}
				pantryFeedbackIsError = true;
				pantryFeedback =
					error instanceof ApiRequestError
						? error.message
						: 'No se pudo conectar con /api/v1/pantry/text/.';
			});
	}

	async function handleLogout() {
		resetMealModal();
		authStore.clear();
		await goto('/');
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Inicio | Chefsito</title>
</svelte:head>

{#if isGeneratingMeal && !isMealModalOpen}
	<button
		type="button"
		class="meal-background-indicator"
		onclick={() => {
			isMealModalOpen = true;
			void tick().then(() => mealCloseButton?.focus());
		}}
		aria-label="Abrir el progreso de tu receta"
	>
		<span class="material-symbols-outlined meal-background-icon" aria-hidden="true">soup_kitchen</span>
		<span class="meal-background-copy">
			<strong>Tu receta se está preparando</strong>
			<span>Toca para ver el progreso</span>
		</span>
		<span class="meal-background-track" aria-hidden="true"><span></span></span>
	</button>
{/if}

<div class="home-shell" inert={isMealModalOpen}>
	<header class="topbar">
		<div class="topbar-brand">
			<span class="brand-pill">Chefsito</span>
			<span class="user-name">Hola, <strong>{authStore.user?.name ?? 'Chef'}</strong></span>
		</div>

		<div class="hud-strip" aria-label="Progreso anti-desperdicio">
			<span class="hud-pill hud-pill--coral" title="Ingredientes por caducar en menos de 72h">
				<span class="material-symbols-outlined" aria-hidden="true">local_fire_department</span>
				<span>Rescatar:</span>
				<span class="hud-value">{urgentItemsCount}</span>
			</span>
			<span class="hud-pill hud-pill--orange" title="Comidas completadas">
				<span class="material-symbols-outlined" aria-hidden="true">emoji_events</span>
				<span>Completadas:</span>
				<span class="hud-value">{Math.round(animatedCompleted.current)}</span>
			</span>
		</div>

		<button type="button" class="logout-btn tactile-btn" onclick={handleLogout}>Cerrar sesión</button>
	</header>

	<main class="home-main">
		<div class="home-content home-workspace">
			<aside class="md-card actions-sidebar" aria-label="Menú lateral">
				<span class="sidebar-label">Menú</span>
				<nav class="actions-grid" aria-label="Acciones principales">
					<button type="button" class="side-menu-item side-primary tactile-btn" title="Escanea o sube tu ticket de compra">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">receipt_long</span>
						</span>
						<span class="side-title">Cargar Ticket</span>
					</button>

					<button type="button" class="side-menu-item side-secondary tactile-btn" onclick={openPantryModal} title="Registra tus ingredientes disponibles">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">kitchen</span>
						</span>
						<span class="side-title">Introducir despensa</span>
					</button>

					<button type="button" class="side-menu-item side-dark tactile-btn" onclick={openMealModal} title="Obtén ideas con lo que tienes en casa">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">restaurant_menu</span>
						</span>
						<span class="side-title">Generar platillos</span>
					</button>

					<button type="button" class="side-menu-item side-slate tactile-btn" onclick={() => goto('/pantry')} title="Consulta y organiza tus ingredientes">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">inventory_2</span>
						</span>
						<span class="side-title">Mi despensa</span>
					</button>

					<button type="button" class="side-menu-item side-primary tactile-btn" onclick={() => goto('/meals')} title="Consulta tus platillos generados">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">menu_book</span>
						</span>
						<span class="side-title">Historial de recetas</span>
					</button>

					<hr class="side-divider" />

					<button type="button" class="side-menu-item side-telegram tactile-btn" onclick={openTelegramModal} title="Conecta tu cuenta con el bot de Telegram">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">send</span>
						</span>
						<span class="side-title">{telegramLinkedChatId ? 'Telegram vinculado' : 'Conectar Telegram'}</span>
					</button>

					<a href="/architecture" target="_blank" rel="noopener noreferrer" class="side-menu-item side-slate tactile-btn" title="Explora el mapa interactivo de arquitectura">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">hub</span>
						</span>
						<span class="side-title">Mapa de sistema</span>
					</a>
				</nav>
			</aside>

			<section class="command-grid" aria-label="Centro de comando">
				<!-- Columna 1: Mochila / Inventario -->
				<div class="md-card command-panel">
					<div class="panel-header">
						<div class="panel-title-wrap">
							<span class="material-symbols-outlined panel-icon" aria-hidden="true">backpack</span>
							<h2>Mochila de Despensa</h2>
						</div>
						<button type="button" class="panel-link tactile-btn" onclick={() => goto('/pantry')}>
							Ver todo
						</button>
					</div>

					{#if isLoadingDashboard && !pantrySummary}
						<p class="panel-empty">Cargando inventario...</p>
					{:else if allPantryItems.length === 0}
						<p class="panel-empty">Tu mochila está vacía. Agrega ingredientes para empezar.</p>
					{:else}
						<div class="slot-list">
							{#each allPantryItems.slice(0, 6) as item (item.id)}
								{@const freshness = getFreshnessInfo(item.expires_at)}
								{@const qtyPct = getQuantityPercent(item.quantity, item.low_stock_threshold)}
								<div
									class="slot-card"
									class:urgency-pulse={freshness.isUrgent}
									class:slot-card--urgent={freshness.isUrgent}
									in:fly={{ y: 8, duration: 220 }}
								>
									<div class="slot-top">
										<span class="slot-icon" aria-hidden="true">
											<span class="material-symbols-outlined">{getCategoryIcon(item.category, item.name)}</span>
										</span>
										<div class="slot-meta">
											<span class="slot-name">{item.name}</span>
											<span class="slot-qty">{item.quantity} {item.unit}</span>
										</div>
										<span class="fresh-badge fresh-badge--{freshness.tone}">{freshness.label}</span>
									</div>
									<div class="slot-bars">
										<div class="mini-bar" title="Frescura">
											<div class="mini-bar-fill mini-bar-fill--{freshness.tone}" style="width: {freshness.percent}%"></div>
										</div>
										<div class="mini-bar" title="Cantidad">
											<div class="mini-bar-fill mini-bar-fill--qty" style="width: {qtyPct}%"></div>
										</div>
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>

				<!-- Columna 2: Misiones Activas -->
				<div class="md-card command-panel">
					<div class="panel-header">
						<div class="panel-title-wrap">
							<span class="material-symbols-outlined panel-icon" aria-hidden="true">bolt</span>
							<h2>Misiones Activas</h2>
						</div>
						<button type="button" class="panel-link tactile-btn" onclick={openMealModal}>
							+ Nueva
						</button>
					</div>

					{#if isLoadingDashboard && mealHistory.length === 0}
						<p class="panel-empty">Buscando misiones...</p>
					{:else if activeMissions.length === 0}
						<p class="panel-empty">No hay misiones pendientes. ¡Genera un platillo para rescatar ingredientes!</p>
					{:else}
						<div class="mission-list">
							{#each activeMissions as mission (mission.id)}
								<article
									class="mission-card"
									class:celebration-flash={celebratedMealId === mission.id}
									in:scale={{ start: 0.96, duration: 220 }}
								>
									<div class="mission-head">
										<span class="mission-type">{mission.meal_type}</span>
										<span class="mission-time">
											<span class="material-symbols-outlined" aria-hidden="true">schedule</span>
											{mission.prep_time_minutes} min
										</span>
									</div>
									<h3 class="mission-title">{mission.title}</h3>
									<p class="mission-ings">
										{mission.ingredients.slice(0, 3).map((i) => i.name).join(' • ')}
										{#if mission.ingredients.length > 3}
											<span> +{mission.ingredients.length - 3} más</span>
										{/if}
									</p>
									<div class="mission-actions">
										<button
											type="button"
											class="cook-btn tactile-btn"
											disabled={cookingMealId === mission.id}
											onclick={() => handleCookMission(mission)}
										>
											<span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
											{cookingMealId === mission.id ? 'Registrando...' : 'Ya lo cociné'}
										</button>
										<button
											type="button"
											class="alt-btn tactile-btn"
											onclick={openMealModal}
										>
											Otra opción
										</button>
									</div>
								</article>
							{/each}
						</div>
					{/if}
				</div>

			</section>
		</div>
	</main>
</div>

{#if achievementToast}
	<div class="achievement-toast" role="status" aria-live="polite" transition:fly={{ y: 20, duration: 240 }}>
		<span class="material-symbols-outlined" aria-hidden="true">workspace_premium</span>
		<span>{achievementToast}</span>
	</div>
{/if}

{#if pantryFeedback}
	<div
		class="snackbar floating-snackbar"
		class:is-error={pantryFeedbackIsError}
		role="status"
		aria-live="polite"
	>
		<span class="material-symbols-outlined" aria-hidden="true">
			{pantryFeedbackIsError ? 'error' : 'check_circle'}
		</span>
		<span>{pantryFeedback}</span>
		<button
			type="button"
			class="snackbar-close"
			onclick={() => (pantryFeedback = '')}
			aria-label="Cerrar notificación"
		>
			<span class="material-symbols-outlined" aria-hidden="true">close</span>
		</button>
	</div>
{/if}

{#if isPantryModalOpen}
	<div
		class="md-modal-backdrop"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) closePantryModal();
		}}
	>
		<div
			class="md-card md-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="pantry-modal-title"
		>
			<div class="md-modal-header">
				<h2 id="pantry-modal-title">Introducir despensa</h2>
				<button
					type="button"
					class="icon-btn"
					onclick={closePantryModal}
					aria-label="Cerrar modal"
				>
					<span class="material-symbols-outlined" aria-hidden="true">close</span>
				</button>
			</div>

			<form class="modal-form" onsubmit={handlePantrySubmit}>
				{#if pantryModalError}
					<div class="snackbar is-error" role="alert">
						<span class="material-symbols-outlined" aria-hidden="true">error</span>
						<span>{pantryModalError}</span>
					</div>
				{/if}

				<label class="md-field">
					<span class="md-label">Ingredientes</span>
					<span class="md-input-wrap">
						<span class="material-symbols-outlined leading-icon" aria-hidden="true">kitchen</span>
						<textarea
							name="pantry"
							rows="4"
							maxlength="4000"
							placeholder="Ej. 2 litros de leche, 6 huevos, 500g de harina..."
							bind:value={pantryInput}
							required
						></textarea>
					</span>
				</label>

				<button type="submit" class="md-btn-filled">Enviar</button>
			</form>
		</div>
	</div>
{/if}

{#if isTelegramModalOpen}
	<div
		class="md-modal-backdrop"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) closeTelegramModal();
		}}
	>
		<div
			class="md-card md-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="telegram-modal-title"
		>
			<div class="md-modal-header">
				<h2 id="telegram-modal-title">
					{telegramLinkedChatId ? 'Telegram vinculado' : 'Vincular Telegram'}
				</h2>
				<button type="button" class="icon-btn" onclick={closeTelegramModal} aria-label="Cerrar modal">
					<span class="material-symbols-outlined" aria-hidden="true">close</span>
				</button>
			</div>

			{#if telegramLinkedChatId}
				<div class="snackbar" style="margin-bottom: 1rem;">
					<span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
					<span>Conectado al Chat ID <strong>{telegramLinkedChatId}</strong></span>
				</div>
			{:else}
				<div style="display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.25rem; font-size: 0.9rem;">
					<div>
						<strong>1. Inicia el bot de Chefsito:</strong>
						{#if telegramBotUsername}
							<div style="margin-top: 0.4rem;">
								<a
									href="https://t.me/{telegramBotUsername}"
									target="_blank"
									rel="noopener noreferrer"
									class="md-btn-filled"
									style="display: inline-flex; align-items: center; gap: 0.4rem; text-decoration: none; padding: 0.5rem 1rem; font-size: 0.85rem;"
								>
									<span class="material-symbols-outlined" style="font-size: 1.1rem;" aria-hidden="true">open_in_new</span>
									Abrir @{telegramBotUsername} en Telegram
								</a>
							</div>
						{/if}
						<div style="margin-top: 0.3rem; opacity: 0.8;">Presiona <strong>Iniciar</strong> (<code>/start</code>) dentro del chat.</div>
					</div>
					<div>
						<strong>2. Obtén tu Chat ID:</strong>
						<div style="opacity: 0.8;">Escríbele a <code>@userinfobot</code> en Telegram y copia el número que te responde.</div>
					</div>
					<div>
						<strong>3. Pégalo aquí abajo</strong> y presiona <em>Probar y vincular</em>.
					</div>
				</div>
			{/if}

			<form onsubmit={handleTelegramLink} class="modal-form">
				{#if telegramFeedback}
					<div class="snackbar {telegramFeedbackIsError ? 'is-error' : ''}" role="alert">
						<span class="material-symbols-outlined" aria-hidden="true">
							{telegramFeedbackIsError ? 'error' : 'check_circle'}
						</span>
						<span>{telegramFeedback}</span>
					</div>
				{/if}

				<label class="md-field">
					<span class="md-label">Chat ID de Telegram</span>
					<span class="md-input-wrap">
						<span class="material-symbols-outlined leading-icon" aria-hidden="true">send</span>
						<input
							type="text"
							bind:value={telegramChatId}
							placeholder="Ej. 123456789"
							autocomplete="off"
							required
						/>
					</span>
				</label>

				<label class="md-field">
					<span class="md-label">Mensaje de prueba (opcional)</span>
					<span class="md-input-wrap">
						<span class="material-symbols-outlined leading-icon" aria-hidden="true">chat</span>
						<input
							type="text"
							bind:value={telegramMessage}
							placeholder="Hola desde Chefsito!"
							autocomplete="off"
						/>
					</span>
				</label>

				<div style="display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap;">
					<button type="submit" class="md-btn-filled" style="flex: 1;" disabled={isSendingTelegram}>
						{isSendingTelegram
							? 'Enviando...'
							: telegramLinkedChatId
								? 'Enviar prueba / Actualizar'
								: 'Probar y vincular'}
					</button>
					{#if telegramLinkedChatId}
						<button
							type="button"
							class="tactile-btn"
							style="display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.7rem 1.15rem; border-radius: 999px; border: 1px solid rgba(234, 84, 85, 0.45); background: transparent; color: #c0392b; font-weight: 600; font-size: 0.9rem; cursor: pointer;"
							onclick={handleTelegramUnlink}
						>
							<span class="material-symbols-outlined" style="font-size: 1.05rem;" aria-hidden="true">link_off</span>
							Desvincular
						</button>
					{/if}
				</div>
			</form>
		</div>
	</div>
{/if}

{#if isMealModalOpen}
	<div
		class="md-modal-backdrop"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) closeMealModal();
		}}
	>
		<div
			class="md-card md-modal meal-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="meal-modal-title"
		>
			<div class="md-modal-header">
				<h2 id="meal-modal-title" tabindex="-1" bind:this={mealModalTitle}>
					{generatedMeal ? generatedMeal.title : 'Generar platillo'}
				</h2>
				<button
					type="button"
					class="icon-btn"
					onclick={closeMealModal}
					bind:this={mealCloseButton}
					aria-label={isGeneratingMeal ? 'Cerrar y dejar de esperar' : 'Cerrar'}
				>
					<span class="material-symbols-outlined" aria-hidden="true">close</span>
				</button>
			</div>

			<div class="meal-status" class:meal-wait={isGeneratingMeal}>
				{#if isGeneratingMeal}
					<div class="meal-progress" aria-busy="true">
						<div class="meal-progress-heading">
							<span class="meal-wait-icon" aria-hidden="true">
								<span class="material-symbols-outlined">soup_kitchen</span>
							</span>
							<div>
								<p class="meal-wait-title">Tu receta está tomando forma</p>
								<p class="meal-wait-description" role="status" aria-live="polite">Estamos esperando la receta. Estos son los pasos habituales; no indican el avance en tiempo real.</p>
							</div>
						</div>
						<div class="meal-progress-track" role="progressbar" aria-label="Esperando la receta" aria-valuetext="Progreso indeterminado"><span></span></div>
						<ol class="meal-progress-list" aria-label="Pasos habituales para crear tu receta">
							{#each mealProgressStages as stage}
								<li>
									<span class="meal-progress-dot" aria-hidden="true">
										<span class="material-symbols-outlined">{stage.icon}</span>
									</span>
									<span class="meal-progress-copy">
										<strong>{stage.title}</strong>
										<span>{stage.detail}</span>
									</span>
								</li>
							{/each}
						</ol>
					</div>
				{/if}
			</div>

			{#if mealModalError && !mealGenerationFailed}
				<div class="snackbar is-error" role="alert">
					<span class="material-symbols-outlined" aria-hidden="true">error</span>
					<span>{mealModalError}</span>
				</div>
			{/if}

			{#if isGeneratingMeal}
				<div class="meal-wait-actions">
					<p>Cerrar esta ventana no cancela el pedido si ya se envió.</p>
					<button type="button" class="secondary-pill-btn" onclick={closeMealModal}>
						Dejar de esperar
					</button>
				</div>
			{:else if !generatedMeal}
				<form class="modal-form" onsubmit={handleMealSubmit}>
					<div class="field-section">
						<span class="md-label">Tipo de platillo</span>
						<div class="meal-type-grid" role="radiogroup" aria-label="Tipo de platillo">
							{#each MEAL_TYPES as option (option.value)}
								<button
									type="button"
									role="radio"
									aria-checked={selectedMealType === option.value}
									class="meal-type-btn"
									class:active={selectedMealType === option.value}
									onclick={() => (selectedMealType = option.value)}
								>
									<span class="material-symbols-outlined" aria-hidden="true">{option.icon}</span>
									<span>{option.label}</span>
								</button>
							{/each}
						</div>
					</div>

					<div class="field-section">
						<div class="ingredients-header">
							<span class="md-label">Ingredientes (opcional: 0 usa toda tu despensa, o mínimo 3)</span>
							<span
								class="selection-counter"
								class:ready={selectedIngredients.length === 0 || selectedIngredients.length >= 3}
							>
								{#if selectedIngredients.length === 0}
									Toda la despensa
								{:else}
									{selectedIngredients.length} / 3 mín.
								{/if}
							</span>
						</div>

						{#if isLoadingMealPantry}
							<p class="pantry-hint">Cargando ingredientes de tu despensa...</p>
						{:else if pantryOptions?.length === 0}
							<p class="pantry-hint">
								No tienes ingredientes disponibles en tu despensa. Agrega algunos primero.
							</p>
						{:else if pantryOptions}
							<div class="ingredients-picker" role="group" aria-label="Ingredientes de tu despensa">
								{#each pantryOptions as item (item.id)}
									{@const isSelected = selectedIngredients.includes(item.name)}
									<button
										type="button"
										class="ing-chip"
										class:selected={isSelected}
										aria-pressed={isSelected}
										onclick={() => toggleIngredient(item.name)}
									>
										<span class="material-symbols-outlined" aria-hidden="true">
											{isSelected ? 'check_circle' : 'add_circle'}
										</span>
										<span class="ing-chip-name">{item.name}</span>
										<span class="ing-chip-qty">{item.quantity} {item.unit}</span>
									</button>
								{/each}
							</div>
							{#if selectedIngredients.length > 0 && selectedIngredients.length < 3}
								<p class="pantry-hint">
									Si eliges ingredientes, debes seleccionar al menos 3 (o deseleccionarlos todos).
								</p>
							{/if}
						{/if}
					</div>

					{#if mealGenerationFailed}
						<div class="snackbar is-error" role="alert">
							<span class="material-symbols-outlined" aria-hidden="true">error</span>
							<span>{mealModalError}</span>
						</div>
					{/if}

					<button
						type="submit"
						class="md-btn-filled"
						bind:this={mealSubmitButton}
						disabled={isLoadingMealPantry ||
							(selectedIngredients.length > 0 && selectedIngredients.length < 3)}
					>
						{mealGenerationFailed ? 'Volver a intentar' : 'Generar platillo'}
					</button>
				</form>
			{:else}
				<div class="meal-result">
					<div class="meal-meta-badges">
						<span class="meal-badge type">{generatedMeal.meal_type}</span>
						<span class="meal-badge time">
							<span class="material-symbols-outlined" aria-hidden="true">schedule</span>
							{generatedMeal.prep_time_minutes} min
						</span>
					</div>

					<div class="meal-section">
						<h3>Ingredientes</h3>
						<ul class="meal-ingredients">
							{#each generatedMeal.ingredients as ing, idx (idx)}
								<li>
									<span>{ing.name}</span>
									<span class="ing-qty">{ing.quantity} {ing.unit}</span>
								</li>
							{/each}
						</ul>
					</div>

					<div class="meal-section">
						<h3>Preparación</h3>
						<ol class="meal-steps">
							{#each generatedMeal.instructions as step, idx (idx)}
								<li>{step}</li>
							{/each}
						</ol>
					</div>

					<div class="meal-actions">
						<button
							type="button"
							class="secondary-pill-btn"
							onclick={startAnotherMeal}
						>
							Generar otro
						</button>
						<button type="button" class="md-btn-filled" onclick={closeMealModal}>
							Listo
						</button>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.meal-status:not(.meal-wait) {
		position: absolute;
	}

	.meal-wait {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 1rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 14px;
		background: var(--color-surface-subtle);
	}

	.meal-wait-icon {
		display: grid;
		flex: 0 0 2.5rem;
		height: 2.5rem;
		place-items: center;
		border-radius: 50%;
		background: var(--palette-navy);
		color: var(--palette-cream);
	}

	.meal-wait-title {
		margin: 0 0 0.25rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.meal-wait-description,
	.meal-wait-actions p {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}

	.meal-wait-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
	}

	.meal-wait-actions p {
		flex: 1 1 15rem;
	}

	@media (prefers-reduced-motion: no-preference) {
		.meal-wait-icon .material-symbols-outlined {
			animation: meal-hourglass 2.4s ease-in-out 2;
		}
	}

	@keyframes meal-hourglass {
		0%, 65% { transform: rotate(0); }
		90%, 100% { transform: rotate(180deg); }
	}
</style>
