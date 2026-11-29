<script lang="ts">
	import ArchitectureGraph from '#lib/components/ArchitectureGraph.svelte';
	import ArchitectureGraph3D from '#lib/components/ArchitectureGraph3D.svelte';
	import WorkflowGraphN8N from '#lib/components/WorkflowGraphN8N.svelte';

	let mode = $state<'n8n' | '3d' | '2d'>('n8n');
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
					{mode === 'n8n' ? 'Workflows en Vivo (Tipo n8n)' : mode === '3d' ? 'Chefsito System Graph 3D' : 'Chefsito Mapa 2D'}
				</h1>
				<p>
					{mode === 'n8n' ? 'Trazabilidad interactiva de ejecuciones reales de IA' : 'Canales · Web · API · IA · Tools · Crons'}
				</p>
			</div>
		</div>
		<div class="mode-switch" role="group" aria-label="Modo de visualización">
			<button type="button" class:active={mode === 'n8n'} onclick={() => (mode = 'n8n')}>
				Workflows n8n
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
		{#if mode === 'n8n'}
			<WorkflowGraphN8N />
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
		background: #061121;
		color: #f9f5eb;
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
		background: #002b5b;
		border-bottom: 1px solid rgba(249, 245, 235, 0.12);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.back-link {
		color: #f9f5eb;
		text-decoration: none;
		font-size: 0.85rem;
		font-weight: 600;
		padding: 0.4rem 0.75rem;
		border-radius: 8px;
		background: rgba(249, 245, 235, 0.1);
	}

	h1 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 700;
	}

	.brand p {
		margin: 0;
		font-size: 0.76rem;
		color: rgba(249, 245, 235, 0.72);
	}

	.mode-switch {
		display: inline-flex;
		background: rgba(6, 17, 33, 0.55);
		padding: 0.25rem;
		border-radius: 10px;
		border: 1px solid rgba(249, 245, 235, 0.15);
		gap: 0.25rem;
	}

	.mode-switch button {
		border: none;
		background: transparent;
		color: rgba(249, 245, 235, 0.75);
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
