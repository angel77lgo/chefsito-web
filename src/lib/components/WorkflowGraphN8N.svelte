<script lang="ts">
	import { onMount } from 'svelte';
	import { getWorkflowRuns, getWorkflowRunDetail } from '../api/services';
	import type { WorkflowRunSummary, WorkflowRunDetail, WorkflowNode } from '../api/types';

	let runs = $state<WorkflowRunSummary[]>([]);
	let selectedRunId = $state<string | null>(null);
	let currentDetail = $state<WorkflowRunDetail | null>(null);
	let selectedNode = $state<WorkflowNode | null>(null);
	let isLoadingRuns = $state(true);
	let isLoadingDetail = $state(false);
	let errorMessage = $state<string | null>(null);

	// Canvas pan/zoom
	let pan = $state({ x: 40, y: 40 });
	let zoom = $state(1);
	let isPanning = $state(false);
	let panStart = $state({ x: 0, y: 0 });

	const NODE_W = 220;
	const NODE_H = 88;
	const HORIZONTAL_GAP = 90;

	async function loadRuns() {
		isLoadingRuns = true;
		errorMessage = null;
		try {
			const token = localStorage.getItem('token') || '';
			runs = await getWorkflowRuns(token);
			if (runs.length > 0 && !selectedRunId) {
				await selectRun(runs[0].id);
			}
		} catch (err: any) {
			errorMessage = err?.message || 'Error al cargar los workflows ejecutados.';
		} finally {
			isLoadingRuns = false;
		}
	}

	async function selectRun(runId: string) {
		selectedRunId = runId;
		isLoadingDetail = true;
		selectedNode = null;
		try {
			const token = localStorage.getItem('token') || '';
			currentDetail = await getWorkflowRunDetail(runId, token);
			if (currentDetail.nodes.length > 0) {
				selectedNode = currentDetail.nodes[0];
			}
			// Center view
			pan = { x: 50, y: 120 };
			zoom = 1;
		} catch (err: any) {
			errorMessage = err?.message || 'Error al obtener detalle del workflow.';
		} finally {
			isLoadingDetail = false;
		}
	}

	onMount(() => {
		loadRuns();
	});

	function handleMouseDown(e: MouseEvent) {
		if ((e.target as HTMLElement).closest('.n8n-node')) return;
		isPanning = true;
		panStart = { x: e.clientX - pan.x, y: e.clientY - pan.y };
	}

	function handleMouseMove(e: MouseEvent) {
		if (!isPanning) return;
		pan = { x: e.clientX - panStart.x, y: e.clientY - panStart.y };
	}

	function handleMouseUp() {
		isPanning = false;
	}

	function handleWheel(e: WheelEvent) {
		e.preventDefault();
		const factor = e.deltaY < 0 ? 1.08 : 0.92;
		zoom = Math.min(Math.max(zoom * factor, 0.4), 2.2);
	}

	// Layout nodes in a clean pipeline (n8n horizontal flow layout)
	function getNodePosition(index: number) {
		return {
			x: index * (NODE_W + HORIZONTAL_GAP) + 30,
			y: 60
		};
	}

	function getNodeColor(type: string) {
		switch (type) {
			case 'trigger':
				return '#ff6d00';
			case 'perception':
				return '#00b4d8';
			case 'planning':
				return '#9d4edd';
			case 'verification':
				return '#06d6a0';
			case 'action':
				return '#2ec4b6';
			case 'error':
				return '#e63946';
			default:
				return '#4a5568';
		}
	}
</script>

<div class="n8n-wrapper">
	<!-- Sidebar: Runs List -->
	<aside class="runs-sidebar">
		<div class="sidebar-header">
			<h3>Historial de Workflows</h3>
			<button class="refresh-btn" onclick={loadRuns} title="Recargar">↻</button>
		</div>

		{#if isLoadingRuns}
			<div class="sidebar-loading">Cargando workflows...</div>
		{:else if runs.length === 0}
			<div class="sidebar-empty">
				<p>Aún no hay ejecuciones registradas.</p>
				<span class="hint">Pide una receta o ejecuta una acción para ver el grafo aquí.</span>
			</div>
		{:else}
			<div class="runs-list">
				{#each runs as run}
					<button
						type="button"
						class="run-item"
						class:active={selectedRunId === run.id}
						onclick={() => selectRun(run.id)}
					>
						<div class="run-item-top">
							<span class="run-badge {run.status}">{run.status}</span>
							<span class="run-date">{new Date(run.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
						</div>
						<strong class="run-title">
							{run.meal_title || run.run_type}
						</strong>
						<div class="run-meta">
							<span>{run.transitions_count} pasos</span>
							<span>•</span>
							<span>{run.total_tokens} tokens</span>
							<span>•</span>
							<span>{run.total_latency_ms}ms</span>
						</div>
					</button>
				{/each}
			</div>
		{/if}
	</aside>

	<!-- Main Canvas Workspace -->
	<section
		class="canvas-area"
		onmousedown={handleMouseDown}
		onmousemove={handleMouseMove}
		onmouseup={handleMouseUp}
		onwheel={handleWheel}
		role="region"
		aria-label="Lienzo de visualización tipo n8n"
	>
		<!-- Canvas Overlay Stats -->
		{#if currentDetail}
			<div class="canvas-header-info">
				<span class="pulse-indicator {currentDetail.status}"></span>
				<strong>Run: {currentDetail.run_type}</strong>
				<span class="meta-pill">{currentDetail.current_state}</span>
				<span class="meta-pill">{currentDetail.nodes.length} nodos</span>
			</div>
		{/if}

		<div class="canvas-zoom-controls">
			<button onclick={() => (zoom = Math.min(zoom * 1.15, 2.2))}>+</button>
			<button onclick={() => (zoom = Math.max(zoom * 0.85, 0.4))}>-</button>
			<button onclick={() => { zoom = 1; pan = { x: 50, y: 120 }; }}>Reset</button>
		</div>

		<!-- Interactive Graph (SVG + HTML Nodes) -->
		{#if isLoadingDetail}
			<div class="canvas-loader">Generando grafo de ejecución...</div>
		{:else if currentDetail}
			<div
				class="canvas-world"
				style="transform: translate({pan.x}px, {pan.y}px) scale({zoom}); transform-origin: 0 0;"
			>
				<!-- SVG Curved Edges -->
				<svg class="edges-svg" width="3000" height="600">
					<defs>
						<linearGradient id="edgeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
							<stop offset="0%" stop-color="#ff9e00" />
							<stop offset="100%" stop-color="#00b4d8" />
						</linearGradient>
					</defs>
					{#each currentDetail.edges as edge}
						{@const sourceIndex = currentDetail.nodes.findIndex((n: WorkflowNode) => n.id === edge.source)}
						{@const targetIndex = currentDetail.nodes.findIndex((n: WorkflowNode) => n.id === edge.target)}
						{#if sourceIndex !== -1 && targetIndex !== -1}
							{@const sPos = getNodePosition(sourceIndex)}
							{@const tPos = getNodePosition(targetIndex)}
							{@const x1 = sPos.x + NODE_W}
							{@const y1 = sPos.y + NODE_H / 2}
							{@const x2 = tPos.x}
							{@const y2 = tPos.y + NODE_H / 2}
							{@const cx = (x1 + x2) / 2}
							<path
								d="M {x1} {y1} C {cx} {y1}, {cx} {y2}, {x2} {y2}"
								class="edge-path"
							/>
							{#if edge.label}
								<rect x={cx - 24} y={(y1 + y2) / 2 - 10} width="48" height="20" rx="6" fill="#132337" />
								<text x={cx} y={(y1 + y2) / 2 + 4} text-anchor="middle" class="edge-text">{edge.label}</text>
							{/if}
						{/if}
					{/each}
				</svg>

				<!-- Nodes -->
				{#each currentDetail.nodes as node, index}
					{@const pos = getNodePosition(index)}
					<div
						class="n8n-node"
						class:selected={selectedNode?.id === node.id}
						style="left: {pos.x}px; top: {pos.y}px; width: {NODE_W}px; border-left: 5px solid {getNodeColor(node.type)};"
						onclick={() => (selectedNode = node)}
						onkeydown={(e) => e.key === 'Enter' && (selectedNode = node)}
						role="button"
						tabindex="0"
					>
						<!-- Input port -->
						{#if index > 0}
							<div class="node-port port-in"></div>
						{/if}

						<div class="node-header">
							<span class="node-icon" style="background: {getNodeColor(node.type)}22; color: {getNodeColor(node.type)};">
								{node.type.substring(0, 2).toUpperCase()}
							</span>
							<div class="node-title-group">
								<span class="node-type">{node.type}</span>
								<h4 class="node-label">{node.label}</h4>
							</div>
						</div>

						<p class="node-summary">{node.summary}</p>

						<div class="node-footer">
							<span class="node-status-pill {node.status}">{node.status}</span>
							{#if node.latency_ms > 0}
								<span class="node-latency">{node.latency_ms}ms</span>
							{/if}
						</div>

						<!-- Output port -->
						{#if index < currentDetail.nodes.length - 1}
							<div class="node-port port-out"></div>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</section>

	<!-- Inspector Panel: Details for selected node -->
	{#if selectedNode}
		<aside class="node-inspector">
			<div class="inspector-header">
				<h3>Detalle del Nodo</h3>
				<button class="close-btn" onclick={() => (selectedNode = null)}>×</button>
			</div>

			<div class="inspector-body">
				<div class="info-group">
					<label>Nombre</label>
					<strong>{selectedNode.label}</strong>
				</div>

				<div class="info-group">
					<label>Tipo de Nodo</label>
					<span class="badge" style="background: {getNodeColor(selectedNode.type)}33; color: {getNodeColor(selectedNode.type)};">
						{selectedNode.type}
					</span>
				</div>

				<div class="info-group">
					<label>Estado</label>
					<span class="badge {selectedNode.status}">{selectedNode.status} ({selectedNode.state})</span>
				</div>

				<div class="info-row">
					<div>
						<label>Tokens</label>
						<span>{selectedNode.tokens_used}</span>
					</div>
					<div>
						<label>Latencia</label>
						<span>{selectedNode.latency_ms} ms</span>
					</div>
				</div>

				<div class="info-group">
					<label>Razonamiento / Resumen</label>
					<p class="summary-text">{selectedNode.summary || 'Sin descripción adicional.'}</p>
				</div>

				<div class="info-group">
					<label>Metadata / Payload (JSON)</label>
					<pre class="json-box">{JSON.stringify(selectedNode.metadata, null, 2)}</pre>
				</div>
			</div>
		</aside>
	{/if}
</div>

<style>
	.n8n-wrapper {
		display: flex;
		height: 100%;
		width: 100%;
		background: #091424;
		color: #e2e8f0;
		position: relative;
		overflow: hidden;
		user-select: none;
	}

	/* Sidebar */
	.runs-sidebar {
		width: 290px;
		background: #0a192f;
		border-right: 1px solid rgba(255, 255, 255, 0.08);
		display: flex;
		flex-direction: column;
		z-index: 10;
	}

	.sidebar-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
	}

	.sidebar-header h3 {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 700;
		color: #f1f5f9;
	}

	.refresh-btn {
		background: rgba(255, 255, 255, 0.08);
		border: none;
		color: #cbd5e1;
		font-size: 1.1rem;
		border-radius: 6px;
		cursor: pointer;
		padding: 0.2rem 0.5rem;
	}

	.runs-list {
		flex: 1;
		overflow-y: auto;
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.run-item {
		background: #112240;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 8px;
		padding: 0.75rem;
		text-align: left;
		cursor: pointer;
		transition: all 0.15s ease;
		color: inherit;
	}

	.run-item:hover {
		border-color: #38bdf8;
		background: #162b4d;
	}

	.run-item.active {
		border-color: #0ea5e9;
		background: #1e3a68;
		box-shadow: 0 0 12px rgba(14, 165, 233, 0.25);
	}

	.run-item-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 0.4rem;
	}

	.run-badge {
		font-size: 0.65rem;
		text-transform: uppercase;
		padding: 0.15rem 0.4rem;
		border-radius: 4px;
		font-weight: 700;
	}

	.run-badge.completed, .run-badge.success {
		background: rgba(34, 197, 94, 0.2);
		color: #4ade80;
	}

	.run-badge.failed {
		background: rgba(239, 68, 68, 0.2);
		color: #f87171;
	}

	.run-badge.running {
		background: rgba(245, 158, 11, 0.2);
		color: #fbbf24;
	}

	.run-date {
		font-size: 0.72rem;
		color: #94a3b8;
	}

	.run-title {
		display: block;
		font-size: 0.85rem;
		margin-bottom: 0.35rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: #f8fafc;
	}

	.run-meta {
		display: flex;
		gap: 0.4rem;
		font-size: 0.7rem;
		color: #94a3b8;
	}

	.sidebar-loading, .sidebar-empty {
		padding: 2rem 1.5rem;
		text-align: center;
		color: #94a3b8;
		font-size: 0.85rem;
	}

	.hint {
		display: block;
		margin-top: 0.5rem;
		font-size: 0.75rem;
		color: #64748b;
	}

	/* Canvas Area */
	.canvas-area {
		flex: 1;
		position: relative;
		overflow: hidden;
		background-image: radial-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px);
		background-size: 24px 24px;
		cursor: grab;
	}

	.canvas-area:active {
		cursor: grabbing;
	}

	.canvas-header-info {
		position: absolute;
		top: 1rem;
		left: 1rem;
		background: rgba(15, 23, 42, 0.85);
		backdrop-filter: blur(8px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		padding: 0.5rem 0.9rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.82rem;
		z-index: 5;
	}

	.meta-pill {
		background: rgba(255, 255, 255, 0.08);
		padding: 0.2rem 0.5rem;
		border-radius: 4px;
		font-size: 0.72rem;
		color: #94a3b8;
	}

	.pulse-indicator {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}

	.pulse-indicator.completed { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
	.pulse-indicator.failed { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
	.pulse-indicator.running { background: #f59e0b; box-shadow: 0 0 8px #f59e0b; }

	.canvas-zoom-controls {
		position: absolute;
		bottom: 1.5rem;
		left: 1.5rem;
		display: flex;
		gap: 0.4rem;
		background: rgba(15, 23, 42, 0.85);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		padding: 0.3rem;
		z-index: 5;
	}

	.canvas-zoom-controls button {
		background: transparent;
		border: none;
		color: #e2e8f0;
		font-weight: 700;
		padding: 0.35rem 0.65rem;
		border-radius: 4px;
		cursor: pointer;
	}

	.canvas-zoom-controls button:hover {
		background: rgba(255, 255, 255, 0.1);
	}

	.canvas-world {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
	}

	/* Edges */
	.edges-svg {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: none;
		overflow: visible;
	}

	.edge-path {
		fill: none;
		stroke: #38bdf8;
		stroke-width: 2.5;
		stroke-dasharray: 6 3;
		animation: dash 1s linear infinite;
	}

	@keyframes dash {
		to {
			stroke-dashoffset: -9;
		}
	}

	.edge-text {
		fill: #94a3b8;
		font-size: 10px;
		font-family: monospace;
	}

	/* N8N Node Card */
	.n8n-node {
		position: absolute;
		background: #0f233f;
		border-radius: 10px;
		padding: 0.75rem;
		box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
		border: 1px solid rgba(255, 255, 255, 0.1);
		box-sizing: border-box;
		cursor: pointer;
		transition: transform 0.15s ease, box-shadow 0.15s ease;
	}

	.n8n-node:hover {
		transform: translateY(-2px);
		box-shadow: 0 12px 24px rgba(14, 165, 233, 0.2);
	}

	.n8n-node.selected {
		box-shadow: 0 0 0 2px #38bdf8, 0 12px 28px rgba(14, 165, 233, 0.3);
	}

	.node-port {
		position: absolute;
		top: 50%;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: #38bdf8;
		border: 2px solid #091424;
		transform: translateY(-50%);
	}

	.port-in { left: -6px; }
	.port-out { right: -6px; }

	.node-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.4rem;
	}

	.node-icon {
		width: 24px;
		height: 24px;
		border-radius: 6px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.65rem;
		font-weight: 800;
	}

	.node-title-group {
		overflow: hidden;
	}

	.node-type {
		font-size: 0.62rem;
		text-transform: uppercase;
		color: #94a3b8;
		display: block;
	}

	.node-label {
		margin: 0;
		font-size: 0.8rem;
		font-weight: 700;
		color: #f8fafc;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.node-summary {
		margin: 0 0 0.5rem 0;
		font-size: 0.68rem;
		color: #cbd5e1;
		line-height: 1.25;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.node-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		border-top: 1px solid rgba(255, 255, 255, 0.05);
		padding-top: 0.35rem;
		font-size: 0.65rem;
	}

	.node-status-pill {
		text-transform: uppercase;
		font-weight: 700;
	}

	.node-status-pill.success { color: #4ade80; }
	.node-status-pill.failed { color: #f87171; }
	.node-status-pill.in_progress { color: #fbbf24; }
	.node-status-pill.pending { color: #94a3b8; }

	.node-latency {
		color: #94a3b8;
	}

	/* Node Inspector */
	.node-inspector {
		width: 320px;
		background: #0a192f;
		border-left: 1px solid rgba(255, 255, 255, 0.08);
		display: flex;
		flex-direction: column;
		z-index: 10;
		animation: slideIn 0.2s ease;
	}

	@keyframes slideIn {
		from { transform: translateX(100%); }
		to { transform: translateX(0); }
	}

	.inspector-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
	}

	.inspector-header h3 {
		margin: 0;
		font-size: 0.95rem;
		color: #f1f5f9;
	}

	.close-btn {
		background: transparent;
		border: none;
		color: #94a3b8;
		font-size: 1.2rem;
		cursor: pointer;
	}

	.inspector-body {
		padding: 1.25rem;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.info-group label {
		display: block;
		font-size: 0.7rem;
		text-transform: uppercase;
		color: #64748b;
		margin-bottom: 0.25rem;
		font-weight: 700;
	}

	.info-row {
		display: flex;
		gap: 1.5rem;
	}

	.badge {
		display: inline-block;
		padding: 0.2rem 0.5rem;
		border-radius: 4px;
		font-size: 0.72rem;
		font-weight: 700;
	}

	.summary-text {
		margin: 0;
		font-size: 0.8rem;
		color: #cbd5e1;
		line-height: 1.4;
	}

	.json-box {
		background: #050d1a;
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 6px;
		padding: 0.75rem;
		font-size: 0.7rem;
		color: #38bdf8;
		overflow-x: auto;
		max-height: 220px;
	}

	.canvas-loader {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: #94a3b8;
		font-size: 0.9rem;
	}
</style>
