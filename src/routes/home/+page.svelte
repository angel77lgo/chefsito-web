<script lang="ts">
	import { goto } from '$app/navigation';
	import { authStore } from '#lib';

	$effect(() => {
		if (!authStore.isAuthenticated) {
			goto('/');
		}
	});

	async function handleLogout() {
		authStore.clear();
		await goto('/');
	}
</script>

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
		<div class="actions-grid" role="group" aria-label="Acciones principales">
			<button type="button" class="md-card action-btn action-primary">
				<span class="action-icon" aria-hidden="true">
					<span class="material-symbols-outlined">receipt_long</span>
				</span>
				<span class="action-title">Cargar Ticket</span>
				<span class="action-desc">Escanea o sube tu ticket de compra</span>
			</button>

			<button type="button" class="md-card action-btn action-secondary">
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

			<button type="button" class="md-card action-btn action-slate">
				<span class="action-icon" aria-hidden="true">
					<span class="material-symbols-outlined">inventory_2</span>
				</span>
				<span class="action-title">Mi despensa</span>
				<span class="action-desc">Consulta y organiza tus ingredientes</span>
			</button>
		</div>
	</main>
</div>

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

	.actions-grid {
		width: 100%;
		max-width: 780px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.5rem;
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
