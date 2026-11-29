<script lang="ts">
	import { goto } from '$app/navigation';
	import { fly, scale, fade } from 'svelte/transition';
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import {
		ApiRequestError,
		addPantryText,
		authStore,
		confirmDishCooked,
		createManualMeal,
		getMealHistory,
		getPantry,
		type MealSuggestionOut,
		type StructuredPantryItemOut,
		type StructuredPantryOut
	} from '#lib';
	import {
		getCategoryIcon,
		getFreshnessInfo,
		getQuantityPercent
	} from '../../lib/utils/gamification';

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
	let selectedMealType = $state<string>('comida');
	let pantryOptions = $state<StructuredPantryItemOut[]>([]);
	let selectedIngredients = $state<string[]>([]);
	let isLoadingMealPantry = $state(false);
	let isGeneratingMeal = $state(false);
	let mealModalError = $state('');
	let generatedMeal = $state<MealSuggestionOut | null>(null);

	// Command Center live state
	let pantrySummary = $state<StructuredPantryOut | null>(null);
	let mealHistory = $state<MealSuggestionOut[]>([]);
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
			const [pantryRes, mealsRes] = await Promise.all([
				getPantry(token),
				getMealHistory(token, { limit: 12, offset: 0 })
			]);
			pantrySummary = pantryRes;
			mealHistory = mealsRes;
			shieldTriggered = pantryRes.expired_count > 0 || pantryRes.low_stock_count > 0;
		} catch {
			// Silent fallback: modals still handle explicit errors
		} finally {
			isLoadingDashboard = false;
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
		if (!authStore.isAuthenticated) {
			goto('/');
		} else {
			loadDashboardState();
		}
	});

	function openPantryModal() {
		pantryModalError = '';
		isPantryModalOpen = true;
	}

	function closePantryModal() {
		isPantryModalOpen = false;
	}

	async function loadMealPantry() {
		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		isLoadingMealPantry = true;
		mealModalError = '';
		try {
			const pantry = await getPantry(token);
			pantryOptions = pantry.categories.flatMap((group) => group.items);
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			mealModalError =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudieron cargar los ingredientes de tu despensa.';
		} finally {
			isLoadingMealPantry = false;
		}
	}

	function openMealModal() {
		mealModalError = '';
		generatedMeal = null;
		selectedIngredients = [];
		isMealModalOpen = true;
		void loadMealPantry();
	}

	function toggleIngredient(name: string) {
		if (selectedIngredients.includes(name)) {
			selectedIngredients = selectedIngredients.filter((item) => item !== name);
		} else {
			selectedIngredients = [...selectedIngredients, name];
		}
	}

	function closeMealModal() {
		if (isGeneratingMeal) return;
		isMealModalOpen = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			if (isPantryModalOpen) closePantryModal();
			if (isMealModalOpen) closeMealModal();
		}
	}

	async function handleMealSubmit(event: SubmitEvent) {
		event.preventDefault();
		mealModalError = '';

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
		try {
			generatedMeal = await createManualMeal(
				{
					meal_type: selectedMealType,
					...(selectedIngredients.length >= 3 ? { ingredient_names: selectedIngredients } : {})
				},
				token
			);
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			mealModalError =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudo generar el platillo.';
		} finally {
			isGeneratingMeal = false;
		}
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
		authStore.clear();
		await goto('/');
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Inicio | Chefsito</title>
</svelte:head>

<div class="home-shell">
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
			<span class="hud-pill hud-pill--navy" title="Salud de la despensa">
				<span class="material-symbols-outlined" aria-hidden="true">favorite</span>
				<span>Salud:</span>
				<span class="hud-value">{Math.round(animatedHealth.current)}%</span>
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

					<button type="button" class="side-menu-item side-telegram tactile-btn" title="Conecta tu cuenta con el bot de Telegram">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">send</span>
						</span>
						<span class="side-title">Conectar Telegram</span>
					</button>

					<button type="button" class="side-menu-item side-slate tactile-btn" onclick={() => goto('/architecture')} title="Explora el mapa interactivo de arquitectura">
						<span class="side-icon" aria-hidden="true">
							<span class="material-symbols-outlined">hub</span>
						</span>
						<span class="side-title">Mapa de sistema</span>
					</button>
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
				<h2 id="meal-modal-title">
					{generatedMeal ? generatedMeal.title : 'Generar platillo'}
				</h2>
				<button
					type="button"
					class="icon-btn"
					onclick={closeMealModal}
					disabled={isGeneratingMeal}
					aria-label="Cerrar modal"
				>
					<span class="material-symbols-outlined" aria-hidden="true">close</span>
				</button>
			</div>

			{#if mealModalError}
				<div class="snackbar is-error" role="alert">
					<span class="material-symbols-outlined" aria-hidden="true">error</span>
					<span>{mealModalError}</span>
				</div>
			{/if}

			{#if !generatedMeal}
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
						{:else if pantryOptions.length === 0}
							<p class="pantry-hint">
								No tienes ingredientes disponibles en tu despensa. Agrega algunos primero.
							</p>
						{:else}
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

					<button
						type="submit"
						class="md-btn-filled"
						disabled={isGeneratingMeal ||
							isLoadingMealPantry ||
							(selectedIngredients.length > 0 && selectedIngredients.length < 3)}
					>
						{isGeneratingMeal ? 'Generando platillo...' : 'Generar platillo'}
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
							onclick={() => (generatedMeal = null)}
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
	.home-shell {
		min-height: 100dvh;
		width: 100%;
		display: flex;
		flex-direction: column;
		background-color: var(--color-bg);
	}

	.topbar {
		position: sticky;
		top: 0;
		z-index: 40;
		background-color: color-mix(in srgb, var(--color-surface) 90%, transparent);
		backdrop-filter: blur(10px);
		color: var(--color-text-primary);
		border-bottom: 1px solid var(--color-border);
		padding: 0.75rem clamp(1.25rem, 4vw, 3rem);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.topbar-brand {
		display: flex;
		align-items: center;
		gap: 0.85rem;
	}

	.brand-pill {
		background-color: var(--palette-coral);
		color: var(--palette-cream);
		font-size: 0.8rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		padding: 0.4rem 0.95rem;
		border-radius: 9999px;
		box-shadow: 0 3px 10px color-mix(in srgb, var(--palette-coral) 28%, transparent);
	}

	.user-name {
		font-size: 0.92rem;
		color: var(--color-text-secondary);
	}

	.logout-btn {
		border: 1px solid var(--color-border-strong);
		background-color: var(--color-bg);
		color: var(--color-text-primary);
		padding: 0.45rem 1rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.84rem;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color 0.16s ease,
			border-color 0.16s ease,
			color 0.16s ease;
	}

	.logout-btn:hover {
		background-color: var(--palette-navy);
		border-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.home-main {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: clamp(1.5rem, 4vw, 3.5rem);
	}

	.home-content {
		width: 100%;
		max-width: 1400px;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.home-workspace {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1.5rem;
		align-items: start;
	}

	@media (min-width: 1080px) {
		.home-workspace {
			grid-template-columns: 240px minmax(0, 1fr);
		}
	}

	.actions-sidebar {
		width: 100%;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.sidebar-label {
		font-size: 0.72rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--color-text-muted);
		padding: 0 0.4rem;
	}

	.actions-grid {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.side-menu-item {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.65rem 0.75rem;
		border: 1px solid transparent;
		border-radius: 14px;
		background-color: transparent;
		color: var(--color-text-primary);
		font-family: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		text-align: left;
		cursor: pointer;
	}

	.side-menu-item:hover {
		background-color: var(--color-bg);
		border-color: var(--color-border);
	}

	.side-icon {
		width: 34px;
		height: 34px;
		border-radius: 10px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		color: var(--palette-cream);
	}

	.side-icon .material-symbols-outlined {
		font-size: 19px;
	}

	.side-primary .side-icon {
		background-color: var(--palette-coral);
	}

	.side-secondary .side-icon {
		background-color: var(--palette-orange);
	}

	.side-dark .side-icon {
		background-color: var(--palette-navy);
	}

	.side-slate .side-icon {
		background-color: var(--palette-slate);
	}

	.side-telegram .side-icon {
		background-color: #229ED9;
	}

	.side-divider {
		border: none;
		border-top: 1px solid var(--color-border);
		margin: 0.25rem 0.4rem;
	}

	.side-title {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.modal-form {
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
	}

	.floating-snackbar {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 60;
		max-width: min(92vw, 560px);
		box-shadow: 0 8px 24px color-mix(in srgb, var(--palette-navy) 28%, transparent);
	}

	.snackbar-close {
		margin-left: auto;
		border: none;
		background: transparent;
		color: var(--palette-cream);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.2rem;
		border-radius: 9999px;
		cursor: pointer;
	}

	.snackbar-close:hover {
		background-color: color-mix(in srgb, var(--palette-cream) 16%, transparent);
	}

	.action-btn {
		padding: 0.95rem 1rem;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.85rem;
		text-align: left;
		font-family: inherit;
		cursor: pointer;
		transition:
			transform 0.14s ease,
			box-shadow 0.18s ease,
			border-color 0.18s ease;
	}

	.action-btn:hover {
		transform: translateY(-2px);
		box-shadow:
			0 12px 28px color-mix(in srgb, var(--palette-navy) 14%, transparent),
			0 4px 10px color-mix(in srgb, var(--palette-navy) 8%, transparent);
	}

	.action-btn:active {
		transform: translateY(0);
	}

	.action-icon {
		width: 52px;
		height: 52px;
		border-radius: 14px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--palette-cream);
	}

	.action-icon .material-symbols-outlined {
		font-size: 28px;
	}

	.action-primary .action-icon {
		background-color: var(--color-primary);
	}

	.action-primary:hover {
		border-color: var(--color-primary);
	}

	.action-secondary .action-icon {
		background-color: var(--color-secondary);
	}

	.action-secondary:hover {
		border-color: var(--color-secondary);
	}

	.action-dark .action-icon {
		background-color: var(--palette-navy);
	}

	.action-dark:hover {
		border-color: var(--palette-navy);
	}

	.action-slate .action-icon {
		background-color: var(--palette-slate);
	}

	.action-slate:hover {
		border-color: var(--palette-slate);
	}

	.action-title {
		font-size: 1.2rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.action-desc {
		font-size: 0.9rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}

	@media (max-width: 780px) {
		.actions-grid {
			grid-template-columns: 1fr;
			max-width: 440px;
		}
	}

	.meal-modal {
		max-width: 600px;
		max-height: 88dvh;
		overflow-y: auto;
	}

	.field-section {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.meal-type-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}

	.meal-type-btn {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.85rem 1rem;
		border-radius: 14px;
		border: 1.5px solid var(--color-border-strong);
		background-color: var(--palette-cream);
		color: var(--color-text-primary);
		font-family: inherit;
		font-size: 0.94rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			color 0.15s ease,
			border-color 0.15s ease;
	}

	.meal-type-btn:hover:not(.active) {
		border-color: var(--palette-navy);
	}

	.meal-type-btn.active {
		background-color: var(--palette-navy);
		border-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.ingredients-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.selection-counter {
		font-size: 0.78rem;
		font-weight: 700;
		padding: 0.22rem 0.65rem;
		border-radius: 9999px;
		background-color: var(--color-surface-subtle);
		color: var(--color-text-secondary);
	}

	.selection-counter.ready {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.pantry-hint {
		margin: 0;
		font-size: 0.88rem;
		color: var(--color-text-secondary);
		padding: 0.5rem 0;
	}

	.ingredients-picker {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
		max-height: 220px;
		overflow-y: auto;
		padding: 0.25rem 0.15rem;
	}

	.ing-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.45rem 0.8rem;
		border-radius: 9999px;
		border: 1.5px solid var(--color-border-strong);
		background-color: var(--palette-cream);
		color: var(--color-text-primary);
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			color 0.15s ease;
	}

	.ing-chip .material-symbols-outlined {
		font-size: 18px;
		color: var(--color-text-secondary);
	}

	.ing-chip:hover:not(.selected) {
		border-color: var(--palette-navy);
	}

	.ing-chip.selected {
		background-color: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--palette-cream);
	}

	.ing-chip.selected .material-symbols-outlined,
	.ing-chip.selected .ing-chip-qty {
		color: var(--palette-cream);
	}

	.ing-chip-qty {
		font-size: 0.76rem;
		font-weight: 500;
		color: var(--color-text-secondary);
	}

	.meal-result {
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
	}

	.meal-meta-badges {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.meal-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.3rem 0.75rem;
		border-radius: 9999px;
		font-size: 0.8rem;
		font-weight: 700;
		text-transform: capitalize;
	}

	.meal-badge .material-symbols-outlined {
		font-size: 16px;
	}

	.meal-badge.type {
		background-color: var(--color-primary);
		color: var(--palette-cream);
	}

	.meal-badge.time {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.meal-section {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.meal-section h3 {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.meal-ingredients {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.meal-ingredients li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.55rem 0.85rem;
		border-radius: 10px;
		background-color: var(--palette-cream);
		border: 1px solid var(--color-border);
		font-size: 0.9rem;
	}

	.ing-qty {
		font-weight: 700;
		color: var(--palette-navy);
		white-space: nowrap;
	}

	.meal-steps {
		margin: 0;
		padding-left: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.92rem;
		line-height: 1.5;
		color: var(--color-text-secondary);
	}

	.meal-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
		margin-top: 0.25rem;
	}

	.secondary-pill-btn {
		border: 1.5px solid var(--palette-navy);
		background-color: transparent;
		color: var(--palette-navy);
		border-radius: 9999px;
		padding: 0.85rem 1.25rem;
		font-family: inherit;
		font-size: 0.94rem;
		font-weight: 700;
		cursor: pointer;
	}

	.secondary-pill-btn:hover {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	/* Command Center 3-Column Grid */
	.command-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1.25rem;
		margin-top: 0;
		align-items: start;
	}

	@media (min-width: 1080px) {
		.command-grid {
			grid-template-columns: 1fr 1.15fr;
		}
	}

	.command-panel {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.panel-title-wrap {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	.panel-title-wrap h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 800;
		color: var(--color-text-primary);
	}

	.panel-icon {
		color: var(--palette-coral);
		font-size: 20px;
	}

	.panel-link {
		border: 1px solid var(--color-border-strong);
		background: var(--color-surface-subtle);
		color: var(--color-text-primary);
		border-radius: 9999px;
		padding: 0.3rem 0.75rem;
		font-size: 0.78rem;
		font-weight: 700;
		white-space: nowrap;
		flex-shrink: 0;
		cursor: pointer;
	}

	.panel-empty {
		margin: 0;
		font-size: 0.88rem;
		color: var(--color-text-muted);
		padding: 0.75rem 0;
	}

	/* Backpack / Inventory Slots */
	.slot-list {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}

	.slot-card {
		padding: 0.7rem 0.85rem;
		border-radius: 16px;
		background-color: var(--color-bg);
		border: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		transition: transform 160ms ease, border-color 160ms ease;
	}

	.slot-card:hover {
		transform: translateY(-1px);
		border-color: var(--color-border-strong);
	}

	.slot-card--urgent {
		border-color: color-mix(in srgb, var(--palette-coral) 55%, transparent);
	}

	.slot-top {
		display: flex;
		align-items: center;
		gap: 0.65rem;
	}

	.slot-icon {
		width: 34px;
		height: 34px;
		border-radius: 10px;
		background-color: var(--color-surface-subtle);
		color: var(--palette-navy);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.slot-icon .material-symbols-outlined {
		font-size: 19px;
	}

	.slot-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}

	.slot-name {
		font-size: 0.88rem;
		font-weight: 700;
		color: var(--color-text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.slot-qty {
		font-size: 0.76rem;
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}

	.fresh-badge {
		font-size: 0.7rem;
		font-weight: 700;
		padding: 0.2rem 0.5rem;
		border-radius: 9999px;
		white-space: nowrap;
	}

	.fresh-badge--fresh {
		background-color: color-mix(in srgb, var(--palette-navy) 10%, transparent);
		color: var(--palette-navy);
	}

	.fresh-badge--warn {
		background-color: color-mix(in srgb, var(--palette-orange) 18%, transparent);
		color: var(--palette-navy);
	}

	.fresh-badge--critical {
		background-color: color-mix(in srgb, var(--palette-coral) 18%, transparent);
		color: var(--palette-coral);
	}

	.slot-bars {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.45rem;
	}

	.mini-bar {
		height: 6px;
		border-radius: 9999px;
		background-color: color-mix(in srgb, var(--palette-slate) 14%, transparent);
		overflow: hidden;
	}

	.mini-bar-fill {
		height: 100%;
		border-radius: 9999px;
		transition: width 350ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}

	.mini-bar-fill--fresh {
		background-color: #2e8b57;
	}

	.mini-bar-fill--warn {
		background-color: var(--palette-orange);
	}

	.mini-bar-fill--critical {
		background-color: var(--palette-coral);
	}

	.mini-bar-fill--qty {
		background-color: var(--palette-navy);
	}

	/* Active Missions */
	.mission-list {
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
	}

	.mission-card {
		padding: 0.9rem 1rem;
		border-radius: 18px;
		background-color: var(--color-bg);
		border: 1px solid var(--color-border);
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.mission-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.mission-type {
		text-transform: uppercase;
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		padding: 0.2rem 0.55rem;
		border-radius: 9999px;
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.mission-time {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--color-text-secondary);
	}

	.mission-time .material-symbols-outlined {
		font-size: 16px;
		color: var(--palette-orange);
	}

	.mission-title {
		margin: 0;
		font-size: 0.98rem;
		font-weight: 800;
		color: var(--color-text-primary);
	}

	.mission-ings {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}

	.mission-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.cook-btn {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		border: none;
		border-radius: 9999px;
		padding: 0.55rem 0.9rem;
		background-color: var(--palette-coral);
		color: var(--palette-cream);
		font-size: 0.82rem;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}

	.cook-btn .material-symbols-outlined {
		font-size: 17px;
	}

	.alt-btn {
		border: 1px solid var(--color-border-strong);
		border-radius: 9999px;
		padding: 0.55rem 0.85rem;
		background: transparent;
		color: var(--color-text-primary);
		font-size: 0.8rem;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}

	/* Agent X-Ray Pipeline */
	.pipeline-list {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		position: relative;
	}

	.pipeline-node {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.6rem 0.75rem;
		border-radius: 14px;
		background-color: var(--color-bg);
		border: 1px solid var(--color-border);
		opacity: 0.55;
		transition: opacity 220ms ease, border-color 220ms ease, transform 220ms ease;
	}

	.pipeline-node.is-active {
		opacity: 1;
		border-color: color-mix(in srgb, var(--palette-navy) 35%, transparent);
	}

	.pipeline-node.is-current {
		border-color: var(--palette-orange);
		transform: translateX(3px);
	}

	.pipeline-node.is-shield {
		border-color: var(--palette-coral);
		background-color: color-mix(in srgb, var(--palette-coral) 8%, var(--color-bg));
	}

	.node-dot {
		width: 26px;
		height: 26px;
		border-radius: 9999px;
		background-color: var(--color-surface-subtle);
		color: var(--palette-navy);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.pipeline-node.is-active .node-dot {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.pipeline-node.is-shield .node-dot {
		background-color: var(--palette-coral);
		color: var(--palette-cream);
	}

	.node-dot .material-symbols-outlined {
		font-size: 15px;
	}

	.node-body {
		display: flex;
		flex-direction: column;
	}

	.node-title {
		font-size: 0.84rem;
		font-weight: 800;
		color: var(--color-text-primary);
	}

	.node-desc {
		font-size: 0.74rem;
		color: var(--color-text-secondary);
	}

	.shield-banner {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.65rem 0.85rem;
		border-radius: 14px;
		background-color: color-mix(in srgb, var(--palette-coral) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--palette-coral) 38%, transparent);
		color: var(--palette-coral);
		font-size: 0.78rem;
		font-weight: 700;
	}

	.shield-banner .material-symbols-outlined {
		font-size: 18px;
		flex-shrink: 0;
	}
</style>
