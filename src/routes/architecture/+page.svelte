<script lang="ts">
	import ArchitectureGraph from '#lib/components/ArchitectureGraph.svelte';
	import ArchitectureGraph3D from '#lib/components/ArchitectureGraph3D.svelte';
	import WorkflowGraph from '#lib/components/WorkflowGraph.svelte';

	let mode = $state<'workflows' | '3d' | '2d'>('workflows');
</script>

<svelte:head>
	<title>Workflows y Arquitectura · Chefsito</title>
</svelte:head>

<div class="arch-page">
	<header class="arch-topbar">
		<div class="brand">
			<a href="/home" class="back-link">← Home</a>
			<div>
				<h1>
					{mode === 'workflows' ? 'Flujos de Ejecución en Vivo' : mode === '3d' ? 'Chefsito System Graph 3D' : 'Chefsito Mapa 2D'}
				</h1>
				<p>
					{mode === 'workflows' ? 'Trazabilidad interactiva de workflows reales ejecutados por el usuario' : 'Canales · Web · API · IA · Tools · Crons'}
				</p>
			</div>
		</div>
		<div class="mode-switch" role="group" aria-label="Modo de visualización">
			<button type="button" class:active={mode === 'workflows'} onclick={() => (mode = 'workflows')}>
				Workflows
			</button>
			<button type="button" class:active={mode === '3d'} onclick={() => (mode = '3d')}>
				3D WebGL
			</button>
			<button type="button" class:active={mode === '2d'} onclick={() => (mode = '2d')}>
				2D Mapa
			</button>
		</div>
	</header>

	<div class="content-body">
		{#if mode === 'workflows'}
			<WorkflowGraph />
		{:else if mode === '3d'}
			<ArchitectureGraph3D />
		{:else}
			<ArchitectureGraph />
		{/if}
	</div>
</div>

<style>
	.arch-page {
		display: flex;
		flex-direction: column;
		height: 100vh;
		background: var(--color-bg, #f9f5eb);
		color: var(--color-text-primary, #002b5b);
		font-family: system-ui, -apple-system, sans-serif;
		overflow: hidden;
	}

	.content-body {
		flex: 1;
		height: calc(100vh - 65px);
		position: relative;
		overflow: hidden;
	}

	.arch-topbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.7rem 1.25rem;
		background: var(--color-surface, #ffffff);
		border-bottom: 1px solid var(--color-border, rgba(0, 43, 91, 0.12));
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.back-link {
		color: var(--color-text-primary, #002b5b);
		text-decoration: none;
		font-size: 0.85rem;
		font-weight: 600;
		padding: 0.4rem 0.75rem;
		border-radius: 8px;
		background: var(--color-surface-subtle, rgba(0, 43, 91, 0.06));
		border: 1px solid var(--color-border, rgba(0, 43, 91, 0.12));
	}

	h1 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 700;
		color: var(--color-text-primary, #002b5b);
	}

	.brand p {
		margin: 0;
		font-size: 0.76rem;
		color: var(--color-text-secondary, #2d4059);
	}

	.mode-switch {
		display: inline-flex;
		background: var(--color-bg, #f9f5eb);
		padding: 0.25rem;
		border-radius: 10px;
		border: 1px solid var(--color-border, rgba(0, 43, 91, 0.14));
		gap: 0.25rem;
	}

	.mode-switch button {
		border: none;
		background: transparent;
		color: var(--color-text-secondary, #2d4059);
		padding: 0.35rem 0.8rem;
		border-radius: 7px;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
	}

	.mode-switch button.active {
		background: #ea5455;
		color: #f9f5eb;
	}

	.floating-switch {
		position: fixed;
		bottom: 14px;
		right: 326px;
		z-index: 30;
	}

	.floating-switch button {
		border: 1px solid rgba(234, 84, 85, 0.6);
		background: #002b5b;
		color: #f9f5eb;
		padding: 0.4rem 0.85rem;
		border-radius: 999px;
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
	}
</style>
