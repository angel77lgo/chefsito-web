<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		ApiRequestError,
		authStore,
		confirmDishCooked,
		getMealHistory,
		type MealSuggestionOut
	} from '#lib';

	const MEAL_TYPE_FILTERS = [
		{ value: '', label: 'Todas' },
		{ value: 'desayuno', label: 'Desayuno' },
		{ value: 'comida', label: 'Comida' },
		{ value: 'cena', label: 'Cena' },
		{ value: 'snack', label: 'Snack' }
	] as const;

	let isLoading = $state(true);
	let errorMessage = $state('');
	let selectedMealType = $state('');
	let searchQuery = $state('');
	let meals = $state<MealSuggestionOut[]>([]);
	let activeMeal = $state<MealSuggestionOut | null>(null);
	let confirmingMealId = $state<string | null>(null);
	let feedbackMessage = $state('');
	let feedbackIsError = $state(false);

	$effect(() => {
		if (!authStore.isAuthenticated) {
			goto('/');
			return;
		}
		void loadHistory();
	});

	async function loadHistory() {
		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		isLoading = true;
		errorMessage = '';
		try {
			meals = await getMealHistory(token, {
				...(selectedMealType ? { meal_type: selectedMealType } : {})
			});
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			errorMessage =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudo obtener el historial de recetas.';
		} finally {
			isLoading = false;
		}
	}

	let filteredMeals = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return meals;
		return meals.filter(
			(meal) =>
				meal.title.toLowerCase().includes(q) ||
				meal.ingredients.some((ing) => ing.name.toLowerCase().includes(q))
		);
	});

	function formatDate(raw: string): string {
		if (!raw) return '';
		const parsed = new Date(raw);
		if (Number.isNaN(parsed.getTime())) return raw;
		return parsed.toLocaleDateString('es-MX', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && activeMeal) {
			activeMeal = null;
		}
	}

	async function handleConfirmCooked(meal: MealSuggestionOut) {
		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		confirmingMealId = meal.id;
		feedbackMessage = '';
		feedbackIsError = false;

		try {
			await confirmDishCooked(meal.id, token);
			meals = meals.map((item) => (item.id === meal.id ? { ...item, status: 'cooked' } : item));
			if (activeMeal?.id === meal.id) {
				activeMeal = { ...activeMeal, status: 'cooked' };
			}
			feedbackMessage = `"${meal.title}" marcada como realizada y stock actualizado.`;
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			feedbackIsError = true;
			feedbackMessage =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudo confirmar el platillo.';
		} finally {
			confirmingMealId = null;
		}
	}

	async function handleLogout() {
		authStore.clear();
		await goto('/');
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Historial de recetas | Chefsito</title>
</svelte:head>

<div class="meals-shell">
	<header class="topbar">
		<div class="topbar-left">
			<button
				type="button"
				class="back-btn"
				onclick={() => goto('/home')}
				aria-label="Volver al inicio"
			>
				<span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
				<span>Inicio</span>
			</button>
			<div class="topbar-title">
				<h1>Historial de recetas</h1>
			</div>
		</div>

		<button type="button" class="logout-btn" onclick={handleLogout}>Cerrar sesión</button>
	</header>

	<main class="meals-main">
		<section class="md-card toolbar-card" aria-label="Filtros de recetas">
			<div class="toolbar-top">
				<label class="md-input-wrap search-box">
					<span class="material-symbols-outlined leading-icon" aria-hidden="true">search</span>
					<input
						type="search"
						placeholder="Buscar por receta o ingrediente..."
						bind:value={searchQuery}
					/>
				</label>

				<button type="button" class="refresh-btn" onclick={loadHistory} disabled={isLoading}>
					<span class="material-symbols-outlined" aria-hidden="true">refresh</span>
					<span>{isLoading ? 'Actualizando...' : 'Actualizar'}</span>
				</button>
			</div>

			<div class="filter-chips" role="tablist" aria-label="Filtrar por tipo de platillo">
				{#each MEAL_TYPE_FILTERS as filter (filter.value)}
					<button
						type="button"
						role="tab"
						aria-selected={selectedMealType === filter.value}
						class="chip-btn"
						class:active={selectedMealType === filter.value}
						onclick={() => {
							selectedMealType = filter.value;
							void loadHistory();
						}}
					>
						{filter.label}
					</button>
				{/each}
			</div>
		</section>

		{#if errorMessage}
			<div class="snackbar is-error" role="alert">
				<span class="material-symbols-outlined" aria-hidden="true">error</span>
				<span>{errorMessage}</span>
			</div>
		{:else if isLoading && meals.length === 0}
			<div class="md-card empty-state">
				<span class="material-symbols-outlined empty-icon" aria-hidden="true">hourglass_top</span>
				<p>Cargando historial de recetas...</p>
			</div>
		{:else if filteredMeals.length === 0}
			<div class="md-card empty-state">
				<span class="material-symbols-outlined empty-icon" aria-hidden="true">menu_book</span>
				<p>
					{searchQuery.trim()
						? `No se encontraron recetas para "${searchQuery.trim()}".`
						: 'Aún no tienes recetas en tu historial.'}
				</p>
			</div>
		{:else}
			<div class="meals-grid">
				{#each filteredMeals as meal (meal.id)}
					<article class="md-card meal-card">
						<button
							type="button"
							class="meal-card-body"
							onclick={() => (activeMeal = meal)}
						>
							<div class="meal-card-top">
								<span class="meal-type-pill">{meal.meal_type}</span>
								<span class="meal-time-pill">
									<span class="material-symbols-outlined" aria-hidden="true">schedule</span>
									{meal.prep_time_minutes} min
								</span>
							</div>

							<h2 class="meal-title">{meal.title}</h2>

							<div class="meal-card-meta">
								<span>{meal.ingredients.length} ingredientes</span>
								{#if meal.created_at}
									<span>{formatDate(meal.created_at)}</span>
								{/if}
							</div>
						</button>

						<div class="meal-card-actions">
							{#if meal.status.toLowerCase() === 'cooked'}
								<span class="cooked-badge">
									<span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
									Ya realizada
								</span>
							{:else}
								<button
									type="button"
									class="cooked-btn"
									disabled={confirmingMealId === meal.id}
									onclick={() => handleConfirmCooked(meal)}
								>
									<span class="material-symbols-outlined" aria-hidden="true">task_alt</span>
									{confirmingMealId === meal.id ? 'Actualizando...' : 'Ya se realizó'}
								</button>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</main>
</div>

{#if activeMeal}
	<div
		class="md-modal-backdrop"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) activeMeal = null;
		}}
	>
		<div
			class="md-card md-modal meal-detail-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="meal-detail-title"
		>
			<div class="md-modal-header">
				<h2 id="meal-detail-title">{activeMeal.title}</h2>
				<button
					type="button"
					class="icon-btn"
					onclick={() => (activeMeal = null)}
					aria-label="Cerrar receta"
				>
					<span class="material-symbols-outlined" aria-hidden="true">close</span>
				</button>
			</div>

			<div class="meal-meta-badges">
				<span class="meal-type-pill">{activeMeal.meal_type}</span>
				<span class="meal-time-pill">
					<span class="material-symbols-outlined" aria-hidden="true">schedule</span>
					{activeMeal.prep_time_minutes} min
				</span>
			</div>

			<div class="detail-section">
				<h3>Ingredientes</h3>
				<ul class="detail-ingredients">
					{#each activeMeal.ingredients as ing, idx (idx)}
						<li>
							<span>{ing.name}</span>
							<span class="ing-qty">{ing.quantity} {ing.unit}</span>
						</li>
					{/each}
				</ul>
			</div>

			<div class="detail-section">
				<h3>Preparación</h3>
				<ol class="detail-steps">
					{#each activeMeal.instructions as step, idx (idx)}
						<li>{step}</li>
					{/each}
				</ol>
			</div>

			{#if activeMeal.status.toLowerCase() !== 'cooked'}
				<button
					type="button"
					class="md-btn-filled"
					disabled={confirmingMealId === activeMeal.id}
					onclick={() => activeMeal && handleConfirmCooked(activeMeal)}
				>
					{confirmingMealId === activeMeal.id
						? 'Reduciendo stock...'
						: 'Ya se realizó (reducir stock)'}
				</button>
			{/if}
		</div>
	</div>
{/if}

{#if feedbackMessage}
	<div
		class="snackbar floating-snackbar"
		class:is-error={feedbackIsError}
		role="status"
		aria-live="polite"
	>
		<span class="material-symbols-outlined" aria-hidden="true">
			{feedbackIsError ? 'error' : 'check_circle'}
		</span>
		<span>{feedbackMessage}</span>
		<button
			type="button"
			class="snackbar-close"
			onclick={() => (feedbackMessage = '')}
			aria-label="Cerrar notificación"
		>
			<span class="material-symbols-outlined" aria-hidden="true">close</span>
		</button>
	</div>
{/if}

<style>
	.meals-shell {
		min-height: 100dvh;
		width: 100%;
		display: flex;
		flex-direction: column;
		background-color: var(--color-bg);
	}

	.topbar {
		background-color: var(--color-primary);
		color: var(--color-text-on-accent);
		padding: 0.95rem clamp(1.25rem, 4vw, 3rem);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.topbar-left {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.back-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		border: none;
		background-color: var(--palette-navy);
		color: var(--palette-cream);
		padding: 0.45rem 0.95rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
	}

	.back-btn .material-symbols-outlined {
		font-size: 18px;
	}

	.back-btn:hover {
		background-color: var(--palette-slate);
	}

	.topbar-title h1 {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--palette-cream);
	}

	.logout-btn {
		border: 1.5px solid var(--palette-cream);
		background-color: transparent;
		color: var(--palette-cream);
		padding: 0.48rem 1.1rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
	}

	.logout-btn:hover {
		background-color: var(--palette-navy);
		border-color: var(--palette-navy);
	}

	.meals-main {
		width: 100%;
		max-width: 1120px;
		margin: 0 auto;
		padding: clamp(1.25rem, 3.5vw, 2.5rem);
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.toolbar-card {
		padding: 1.15rem 1.25rem;
		border-radius: 18px;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.toolbar-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.search-box {
		flex: 1 1 260px;
	}

	.refresh-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		border: 1.5px solid var(--palette-navy);
		background-color: transparent;
		color: var(--palette-navy);
		padding: 0.5rem 1rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
	}

	.refresh-btn .material-symbols-outlined {
		font-size: 18px;
	}

	.refresh-btn:hover:not(:disabled) {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.refresh-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.filter-chips {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.chip-btn {
		border: 1px solid var(--color-border-strong);
		background-color: var(--palette-cream);
		color: var(--color-text-secondary);
		padding: 0.4rem 0.9rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
	}

	.chip-btn:hover:not(.active) {
		border-color: var(--palette-navy);
		color: var(--color-text-primary);
	}

	.chip-btn.active {
		background-color: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--palette-cream);
	}

	.empty-state {
		padding: 3rem 1.5rem;
		border-radius: 20px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.75rem;
		text-align: center;
		color: var(--color-text-secondary);
	}

	.empty-icon {
		font-size: 40px;
		color: var(--palette-slate);
	}

	.empty-state p {
		margin: 0;
		font-size: 1rem;
	}

	.meals-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 1.15rem;
	}

	.meal-card {
		padding: 1.25rem;
		border-radius: 18px;
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
		transition:
			transform 0.14s ease,
			border-color 0.16s ease,
			box-shadow 0.18s ease;
	}

	.meal-card:hover {
		transform: translateY(-2px);
		border-color: var(--color-primary);
	}

	.meal-card-body {
		border: none;
		background: transparent;
		padding: 0;
		text-align: left;
		font-family: inherit;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		cursor: pointer;
		flex: 1;
	}

	.meal-card-meta {
		margin-top: auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: 0.82rem;
		color: var(--color-text-secondary);
	}

	.meal-card-actions {
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-border);
		display: flex;
		align-items: center;
		justify-content: flex-end;
	}

	.cooked-btn {
		width: 100%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.45rem;
		border: 1.5px solid var(--palette-navy);
		background-color: transparent;
		color: var(--palette-navy);
		padding: 0.55rem 1rem;
		border-radius: 9999px;
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			color 0.15s ease;
	}

	.cooked-btn .material-symbols-outlined {
		font-size: 18px;
	}

	.cooked-btn:hover:not(:disabled) {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
	}

	.cooked-btn:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}

	.cooked-badge {
		width: 100%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		padding: 0.5rem 1rem;
		border-radius: 9999px;
		background-color: var(--color-surface-subtle);
		color: var(--palette-navy);
		font-size: 0.84rem;
		font-weight: 700;
	}

	.cooked-badge .material-symbols-outlined {
		font-size: 18px;
		color: var(--color-secondary);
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

	.meal-card-top,
	.meal-meta-badges {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.meal-meta-badges {
		justify-content: flex-start;
	}

	.meal-type-pill {
		padding: 0.25rem 0.7rem;
		border-radius: 9999px;
		background-color: var(--color-primary);
		color: var(--palette-cream);
		font-size: 0.76rem;
		font-weight: 700;
		text-transform: capitalize;
	}

	.meal-time-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.25rem 0.65rem;
		border-radius: 9999px;
		background-color: var(--palette-navy);
		color: var(--palette-cream);
		font-size: 0.76rem;
		font-weight: 700;
	}

	.meal-time-pill .material-symbols-outlined {
		font-size: 15px;
	}

	.meal-title {
		margin: 0;
		font-size: 1.12rem;
		font-weight: 700;
		color: var(--color-text-primary);
		line-height: 1.3;
	}

	.meal-detail-modal {
		max-width: 620px;
		max-height: 88dvh;
		overflow-y: auto;
	}

	.detail-section {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.detail-section h3 {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.detail-ingredients {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.detail-ingredients li {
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

	.detail-steps {
		margin: 0;
		padding-left: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.92rem;
		line-height: 1.5;
		color: var(--color-text-secondary);
	}
</style>
