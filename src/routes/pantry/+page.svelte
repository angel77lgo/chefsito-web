<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		ApiRequestError,
		authStore,
		getPantry,
		type PantryCategoryGroupOut,
		type StructuredPantryOut
	} from '#lib';

	let isLoading = $state(true);
	let errorMessage = $state('');
	let includeEmpty = $state(false);
	let searchQuery = $state('');
	let selectedCategory = $state<string>('all');
	let pantryData = $state<StructuredPantryOut | null>(null);

	$effect(() => {
		if (!authStore.isAuthenticated) {
			goto('/');
			return;
		}
		void loadPantry();
	});

	async function loadPantry() {
		const token = authStore.accessToken;
		if (!token) {
			await goto('/');
			return;
		}

		isLoading = true;
		errorMessage = '';
		try {
			pantryData = await getPantry(token, { include_empty: includeEmpty });
			if (
				selectedCategory !== 'all' &&
				!pantryData.categories.some((group) => group.category === selectedCategory)
			) {
				selectedCategory = 'all';
			}
		} catch (error) {
			if (error instanceof ApiRequestError && error.status === 401) {
				authStore.clear();
				await goto('/');
				return;
			}
			errorMessage =
				error instanceof ApiRequestError ? error.message : 'No se pudo obtener la despensa.';
		} finally {
			isLoading = false;
		}
	}

	let filteredCategories = $derived.by<PantryCategoryGroupOut[]>(() => {
		if (!pantryData) return [];
		const q = searchQuery.trim().toLowerCase();

		return pantryData.categories
			.filter((group) => selectedCategory === 'all' || group.category === selectedCategory)
			.map((group) => {
				const items = q
					? group.items.filter(
							(item) =>
								item.name.toLowerCase().includes(q) ||
								item.normalized_name.toLowerCase().includes(q)
						)
					: group.items;
				return {
					...group,
					count: items.length,
					items
				};
			})
			.filter((group) => group.items.length > 0);
	});

	function formatDate(raw: string): string {
		if (!raw) return 'Sin fecha';
		const parsed = new Date(raw);
		if (Number.isNaN(parsed.getTime())) return raw;
		return parsed.toLocaleDateString('es-MX', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	async function handleLogout() {
		authStore.clear();
		await goto('/');
	}
</script>

<svelte:head>
	<title>Mi despensa | Chefsito</title>
</svelte:head>

<div class="pantry-shell">
	<header class="topbar">
		<div class="topbar-left">
			<button type="button" class="back-btn" onclick={() => goto('/home')} aria-label="Volver al inicio">
				<span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
				<span>Inicio</span>
			</button>
			<div class="topbar-title">
				<h1>Mi despensa</h1>
			</div>
		</div>

		<button type="button" class="logout-btn" onclick={handleLogout}>Cerrar sesión</button>
	</header>

	<main class="pantry-main">
		{#if pantryData}
			<section class="stats-grid" aria-label="Resumen de despensa">
				<div class="md-card stat-card">
					<span class="stat-icon icon-navy" aria-hidden="true">
						<span class="material-symbols-outlined">inventory_2</span>
					</span>
					<div class="stat-body">
						<span class="stat-value">{pantryData.total_items}</span>
						<span class="stat-label">Productos totales</span>
					</div>
				</div>

				<div class="md-card stat-card">
					<span class="stat-icon icon-orange" aria-hidden="true">
						<span class="material-symbols-outlined">warning</span>
					</span>
					<div class="stat-body">
						<span class="stat-value">{pantryData.low_stock_count}</span>
						<span class="stat-label">Con poco stock</span>
					</div>
				</div>

				<div class="md-card stat-card">
					<span class="stat-icon icon-coral" aria-hidden="true">
						<span class="material-symbols-outlined">event_busy</span>
					</span>
					<div class="stat-body">
						<span class="stat-value">{pantryData.expired_count}</span>
						<span class="stat-label">Caducados</span>
					</div>
				</div>
			</section>
		{/if}

		<section class="md-card toolbar-card" aria-label="Filtros de despensa">
			<div class="toolbar-top">
				<label class="md-input-wrap search-box">
					<span class="material-symbols-outlined leading-icon" aria-hidden="true">search</span>
					<input
						type="search"
						placeholder="Buscar ingrediente..."
						bind:value={searchQuery}
					/>
				</label>

				<div class="toolbar-controls">
					<label class="md-checkbox">
						<input type="checkbox" bind:checked={includeEmpty} onchange={loadPantry} />
						<span>Incluir agotados</span>
					</label>

					<button
						type="button"
						class="refresh-btn"
						onclick={loadPantry}
						disabled={isLoading}
					>
						<span class="material-symbols-outlined" aria-hidden="true">refresh</span>
						<span>{isLoading ? 'Actualizando...' : 'Actualizar'}</span>
					</button>
				</div>
			</div>

			{#if pantryData && pantryData.categories.length > 0}
				<div class="filter-chips" role="tablist" aria-label="Filtrar por categoría">
					<button
						type="button"
						role="tab"
						aria-selected={selectedCategory === 'all'}
						class="chip-btn"
						class:active={selectedCategory === 'all'}
						onclick={() => (selectedCategory = 'all')}
					>
						Todas ({pantryData.total_items})
					</button>
					{#each pantryData.categories as group (group.category)}
						<button
							type="button"
							role="tab"
							aria-selected={selectedCategory === group.category}
							class="chip-btn"
							class:active={selectedCategory === group.category}
							onclick={() => (selectedCategory = group.category)}
						>
							{group.label} ({group.count})
						</button>
					{/each}
				</div>
			{/if}
		</section>

		{#if errorMessage}
			<div class="snackbar is-error" role="alert">
				<span class="material-symbols-outlined" aria-hidden="true">error</span>
				<span>{errorMessage}</span>
			</div>
		{:else if isLoading && !pantryData}
			<div class="md-card empty-state">
				<span class="material-symbols-outlined empty-icon" aria-hidden="true">hourglass_top</span>
				<p>Cargando tu despensa...</p>
			</div>
		{:else if filteredCategories.length === 0}
			<div class="md-card empty-state">
				<span class="material-symbols-outlined empty-icon" aria-hidden="true">kitchen</span>
				<p>
					{searchQuery.trim()
						? `No se encontraron ingredientes para "${searchQuery.trim()}".`
						: 'Tu despensa está vacía por ahora.'}
				</p>
			</div>
		{:else}
			<div class="categories-stack">
				{#each filteredCategories as group (group.category)}
					<section class="category-section">
						<header class="category-head">
							<div class="category-title-wrap">
								<h2>{group.label}</h2>
								<span class="category-badge">{group.count}</span>
							</div>
						</header>

						<div class="items-grid">
							{#each group.items as item (item.id)}
								<article
									class="md-card item-card"
									class:is-expired={item.is_expired}
									class:is-low={item.is_low_stock && !item.is_expired}
								>
									<div class="item-top">
										<h3 class="item-name">{item.name}</h3>
										<div class="qty-badge" aria-label={`Cantidad: ${item.quantity} ${item.unit}`}>
											<span class="qty-value">{item.quantity}</span>
											{#if item.unit}
												<span class="qty-unit">{item.unit}</span>
											{/if}
										</div>
									</div>

									<div class="item-meta-row">
										<span class="expiry-text">
											<span class="material-symbols-outlined" aria-hidden="true">event</span>
											<span>Caduca: {formatDate(item.expires_at)}</span>
										</span>
									</div>

									{#if item.is_expired || item.is_low_stock}
										<div class="item-flags">
											{#if item.is_expired}
												<span class="flag-pill danger">
													<span class="material-symbols-outlined" aria-hidden="true">event_busy</span>
													Caducado
												</span>
											{/if}
											{#if item.is_low_stock}
												<span class="flag-pill warn">
													<span class="material-symbols-outlined" aria-hidden="true">warning</span>
													Poco stock
												</span>
											{/if}
										</div>
									{/if}
								</article>
							{/each}
						</div>
					</section>
				{/each}
			</div>
		{/if}
	</main>
</div>

<style>
	.pantry-shell {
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

	.pantry-main {
		width: 100%;
		max-width: 1120px;
		margin: 0 auto;
		padding: clamp(1.25rem, 3.5vw, 2.5rem);
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	/* KPI Cards */
	.stats-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1rem;
	}

	.stat-card {
		padding: 1.15rem 1.25rem;
		border-radius: 18px;
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.stat-icon {
		width: 46px;
		height: 46px;
		border-radius: 14px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--palette-cream);
		flex-shrink: 0;
	}

	.icon-navy {
		background-color: var(--palette-navy);
	}

	.icon-orange {
		background-color: var(--palette-orange);
	}

	.icon-coral {
		background-color: var(--palette-coral);
	}

	.stat-body {
		display: flex;
		flex-direction: column;
	}

	.stat-value {
		font-size: 1.45rem;
		font-weight: 700;
		line-height: 1.1;
		color: var(--color-text-primary);
	}

	.stat-label {
		font-size: 0.84rem;
		color: var(--color-text-secondary);
	}

	/* Toolbar */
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

	.toolbar-controls {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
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
		transition:
			background-color 0.15s ease,
			color 0.15s ease,
			border-color 0.15s ease;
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

	/* Empty & Loading */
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

	/* Categories & Item Cards */
	.categories-stack {
		display: flex;
		flex-direction: column;
		gap: 1.75rem;
	}

	.category-section {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.category-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.category-title-wrap {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}

	.category-title-wrap h2 {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.category-badge {
		font-size: 0.78rem;
		font-weight: 700;
		padding: 0.2rem 0.6rem;
		border-radius: 9999px;
		background-color: var(--palette-slate);
		color: var(--palette-cream);
	}

	.items-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
		gap: 1rem;
	}

	.item-card {
		padding: 1.15rem 1.25rem;
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
	}

	.item-card.is-expired {
		border-color: var(--palette-coral);
	}

	.item-card.is-low {
		border-color: var(--palette-orange);
	}

	.item-top {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.65rem;
	}

	.item-name {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 700;
		color: var(--color-text-primary);
		line-height: 1.3;
	}

	.qty-badge {
		flex-shrink: 0;
		display: inline-flex;
		align-items: stretch;
		border: 1.5px solid var(--palette-navy);
		border-radius: 9999px;
		overflow: hidden;
		white-space: nowrap;
	}

	.qty-value {
		padding: 0.22rem 0.6rem;
		background-color: var(--palette-navy);
		color: var(--palette-cream);
		font-size: 0.86rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.qty-unit {
		padding: 0.22rem 0.6rem 0.22rem 0.5rem;
		background-color: var(--palette-cream);
		color: var(--palette-navy);
		font-size: 0.76rem;
		font-weight: 700;
		letter-spacing: 0.03em;
		display: inline-flex;
		align-items: center;
	}

	.item-meta-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.84rem;
		color: var(--color-text-secondary);
	}

	.expiry-text {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.expiry-text .material-symbols-outlined {
		font-size: 16px;
	}

	.item-flags {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
	}

	.flag-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.75rem;
		font-weight: 700;
		padding: 0.22rem 0.6rem;
		border-radius: 9999px;
	}

	.flag-pill .material-symbols-outlined {
		font-size: 14px;
	}

	.flag-pill.warn {
		background-color: color-mix(in srgb, var(--palette-orange) 18%, transparent);
		color: var(--palette-navy);
	}

	.flag-pill.danger {
		background-color: color-mix(in srgb, var(--palette-coral) 16%, transparent);
		color: var(--palette-coral);
	}

	@media (max-width: 720px) {
		.stats-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
