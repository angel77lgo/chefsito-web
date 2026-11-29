<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		ApiRequestError,
		addPantryText,
		authStore,
		createManualMeal,
		getPantry,
		type MealSuggestionOut,
		type StructuredPantryItemOut
	} from '#lib';

	const MEAL_TYPES = [
		{ value: 'desayuno', label: 'Desayuno', icon: 'bakery_dining' },
		{ value: 'comida', label: 'Comida', icon: 'lunch_dining' },
		{ value: 'cena', label: 'Cena', icon: 'dinner_dining' },
		{ value: 'snack', label: 'Snack', icon: 'local_cafe' }
	] as const;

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

	$effect(() => {
		if (!authStore.isAuthenticated) {
			goto('/');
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
		<button type="button" class="logout-btn" onclick={handleLogout}>Cerrar sesión</button>
	</header>

	<main class="home-main">
		<div class="home-content">
			<div class="actions-grid" role="group" aria-label="Acciones principales">
				<button type="button" class="md-card action-btn action-primary">
					<span class="action-icon" aria-hidden="true">
						<span class="material-symbols-outlined">receipt_long</span>
					</span>
					<span class="action-title">Cargar Ticket</span>
					<span class="action-desc">Escanea o sube tu ticket de compra</span>
				</button>

				<button type="button" class="md-card action-btn action-secondary" onclick={openPantryModal}>
					<span class="action-icon" aria-hidden="true">
						<span class="material-symbols-outlined">kitchen</span>
					</span>
					<span class="action-title">Introducir despensa</span>
					<span class="action-desc">Registra tus ingredientes disponibles</span>
				</button>

			<button type="button" class="md-card action-btn action-dark" onclick={openMealModal}>
				<span class="action-icon" aria-hidden="true">
					<span class="material-symbols-outlined">restaurant_menu</span>
				</span>
				<span class="action-title">Generar platillos</span>
				<span class="action-desc">Obtén ideas con lo que tienes en casa</span>
			</button>

				<button type="button" class="md-card action-btn action-slate" onclick={() => goto('/pantry')}>
					<span class="action-icon" aria-hidden="true">
						<span class="material-symbols-outlined">inventory_2</span>
					</span>
					<span class="action-title">Mi despensa</span>
					<span class="action-desc">Consulta y organiza tus ingredientes</span>
				</button>

				<button type="button" class="md-card action-btn action-primary" onclick={() => goto('/meals')}>
					<span class="action-icon" aria-hidden="true">
						<span class="material-symbols-outlined">menu_book</span>
					</span>
					<span class="action-title">Historial de recetas</span>
					<span class="action-desc">Consulta tus platillos generados</span>
				</button>
			</div>
		</div>
	</main>
</div>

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
		background-color: var(--color-primary);
		color: var(--color-text-on-accent);
		padding: 1rem clamp(1.25rem, 4vw, 3rem);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.topbar-brand {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.brand-pill {
		background-color: var(--palette-navy);
		color: var(--palette-cream);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		padding: 0.35rem 0.9rem;
		border-radius: 9999px;
	}

	.user-name {
		font-size: 0.95rem;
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
		transition:
			background-color 0.16s ease,
			border-color 0.16s ease;
	}

	.logout-btn:hover {
		background-color: var(--palette-navy);
		border-color: var(--palette-navy);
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
		max-width: 780px;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.actions-grid {
		width: 100%;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.5rem;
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
		padding: 2rem 1.5rem;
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
</style>
