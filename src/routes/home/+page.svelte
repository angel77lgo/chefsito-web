<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		ApiRequestError,
		addPantryText,
		authStore,
		getPantry,
		type StructuredPantryOut
	} from '#lib';

	let isPantryModalOpen = $state(false);
	let pantryInput = $state('');
	let pantryFeedback = $state('');
	let pantryFeedbackIsError = $state(false);
	let pantryModalError = $state('');

	let isMyPantryModalOpen = $state(false);
	let isLoadingPantry = $state(false);
	let myPantryError = $state('');
	let includeEmpty = $state(false);
	let pantryData = $state<StructuredPantryOut | null>(null);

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

	async function loadMyPantry() {
		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		isLoadingPantry = true;
		myPantryError = '';
		try {
			pantryData = await getPantry(token, { include_empty: includeEmpty });
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			myPantryError =
				error instanceof ApiRequestError
					? error.message
					: 'No se pudo obtener la despensa.';
		} finally {
			isLoadingPantry = false;
		}
	}

	function openMyPantryModal() {
		isMyPantryModalOpen = true;
		void loadMyPantry();
	}

	function closeMyPantryModal() {
		isMyPantryModalOpen = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			if (isPantryModalOpen) closePantryModal();
			if (isMyPantryModalOpen) closeMyPantryModal();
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

			<button type="button" class="md-card action-btn action-dark">
				<span class="action-icon" aria-hidden="true">
					<span class="material-symbols-outlined">restaurant_menu</span>
				</span>
				<span class="action-title">Generar platillos</span>
				<span class="action-desc">Obtén ideas con lo que tienes en casa</span>
			</button>

				<button type="button" class="md-card action-btn action-slate" onclick={openMyPantryModal}>
					<span class="action-icon" aria-hidden="true">
						<span class="material-symbols-outlined">inventory_2</span>
					</span>
					<span class="action-title">Mi despensa</span>
					<span class="action-desc">Consulta y organiza tus ingredientes</span>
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

{#if isMyPantryModalOpen}
	<div
		class="md-modal-backdrop"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) closeMyPantryModal();
		}}
	>
		<div
			class="md-card md-modal pantry-view-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="my-pantry-modal-title"
		>
			<div class="md-modal-header">
				<h2 id="my-pantry-modal-title">Mi despensa</h2>
				<div class="modal-header-actions">
					<button
						type="button"
						class="icon-btn"
						onclick={loadMyPantry}
						disabled={isLoadingPantry}
						aria-label="Actualizar despensa"
					>
						<span class="material-symbols-outlined" aria-hidden="true">refresh</span>
					</button>
					<button
						type="button"
						class="icon-btn"
						onclick={closeMyPantryModal}
						aria-label="Cerrar modal"
					>
						<span class="material-symbols-outlined" aria-hidden="true">close</span>
					</button>
				</div>
			</div>

			<div class="pantry-toolbar">
				<label class="md-checkbox">
					<input
						type="checkbox"
						bind:checked={includeEmpty}
						onchange={loadMyPantry}
					/>
					<span>Incluir agotados</span>
				</label>

				{#if pantryData}
					<div class="pantry-stats">
						<span class="stat-pill">{pantryData.total_items} productos</span>
						{#if pantryData.low_stock_count > 0}
							<span class="stat-pill warn">{pantryData.low_stock_count} por agotarse</span>
						{/if}
						{#if pantryData.expired_count > 0}
							<span class="stat-pill danger">{pantryData.expired_count} caducados</span>
						{/if}
					</div>
				{/if}
			</div>

			{#if myPantryError}
				<div class="snackbar is-error" role="alert">
					<span class="material-symbols-outlined" aria-hidden="true">error</span>
					<span>{myPantryError}</span>
				</div>
			{:else if isLoadingPantry && !pantryData}
				<p class="pantry-empty">Cargando despensa...</p>
			{:else if !pantryData || pantryData.categories.length === 0}
				<p class="pantry-empty">Tu despensa está vacía por ahora.</p>
			{:else}
				<div class="pantry-categories">
					{#each pantryData.categories as group (group.category)}
						<section class="category-group">
							<header class="category-header">
								<h3>{group.label}</h3>
								<span class="category-count">{group.count}</span>
							</header>
							<ul class="category-items">
								{#each group.items as item (item.id)}
									<li class="pantry-item-row">
										<div class="pantry-item-main">
											<strong>{item.name}</strong>
											<div class="pantry-item-flags">
												{#if item.is_low_stock}
													<span class="flag warn">Poco stock</span>
												{/if}
												{#if item.is_expired}
													<span class="flag danger">Caducado</span>
												{/if}
											</div>
										</div>
										<span class="pantry-item-qty">{item.quantity} {item.unit}</span>
									</li>
								{/each}
							</ul>
						</section>
					{/each}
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

	.pantry-view-modal {
		max-width: 680px;
		max-height: 85dvh;
	}

	.modal-header-actions {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	.pantry-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.pantry-stats {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.stat-pill {
		font-size: 0.78rem;
		font-weight: 700;
		padding: 0.25rem 0.65rem;
		border-radius: 9999px;
		background-color: var(--color-surface-subtle);
		color: var(--color-text-primary);
	}

	.stat-pill.warn,
	.flag.warn {
		background-color: color-mix(in srgb, var(--palette-orange) 18%, transparent);
		color: var(--palette-navy);
	}

	.stat-pill.danger,
	.flag.danger {
		background-color: color-mix(in srgb, var(--palette-coral) 18%, transparent);
		color: var(--palette-coral);
	}

	.pantry-empty {
		margin: 0;
		padding: 1.5rem 0;
		text-align: center;
		color: var(--color-text-secondary);
		font-size: 0.95rem;
	}

	.pantry-categories {
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
		padding-right: 0.25rem;
	}

	.category-group {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}

	.category-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.category-header h3 {
		margin: 0;
		font-size: 0.92rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--color-text-secondary);
	}

	.category-count {
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--color-text-secondary);
	}

	.category-items {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.pantry-item-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.7rem 0.95rem;
		border-radius: 12px;
		background-color: var(--palette-cream);
		border: 1px solid var(--color-border);
	}

	.pantry-item-main {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
	}

	.pantry-item-flags {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}

	.flag {
		font-size: 0.72rem;
		font-weight: 700;
		padding: 0.15rem 0.5rem;
		border-radius: 9999px;
	}

	.pantry-item-qty {
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--palette-navy);
		white-space: nowrap;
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
</style>
