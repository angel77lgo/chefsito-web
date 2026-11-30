<script lang="ts">
	import {
		FLOW_SIMULATIONS,
		INITIAL_EDGES,
		INITIAL_NODES,
		LAYERS,
		type FlowSimulation,
		type GraphEdge,
		type GraphNode,
		type LayerId
	} from '../data/architectureGraph';

	const NODE_WIDTH = 196;
	const NODE_HEIGHT = 76;

	let nodes = $state<GraphNode[]>(INITIAL_NODES.map((n) => ({ ...n })));
	const edges: GraphEdge[] = INITIAL_EDGES;

	let activeLayers = $state<Record<LayerId, boolean>>({
		channels: true,
		web: true,
		api: true,
		ai: true,
		tools: true,
		data: true
	});

	let searchQuery = $state('');
	let selectedNodeId = $state<string | null>('ai-agent');
	let activeSimulationId = $state<string | null>(null);

	// Pan & Zoom state
	let pan = $state({ x: 30, y: 30 });
	let zoom = $state(0.88);
	let isPanning = $state(false);
	let panStart = $state({ x: 0, y: 0 });
	let draggingNodeId = $state<string | null>(null);
	let dragOffset = $state({ x: 0, y: 0 });
	let svgEl: SVGSVGElement | undefined = $state();

	const activeSimulation = $derived<FlowSimulation | null>(
		FLOW_SIMULATIONS.find((s) => s.id === activeSimulationId) ?? null
	);

	const visibleNodes = $derived(
		nodes.filter((n) => {
			if (!activeLayers[n.layer]) return false;
			if (!searchQuery.trim()) return true;
			const q = searchQuery.toLowerCase();
			return (
				n.label.toLowerCase().includes(q) ||
				n.subtitle.toLowerCase().includes(q) ||
				n.tech.toLowerCase().includes(q) ||
				LAYERS[n.layer].label.toLowerCase().includes(q)
			);
		})
	);

	const visibleNodeIds = $derived(new Set(visibleNodes.map((n) => n.id)));

	const visibleEdges = $derived(
		edges.filter((e) => visibleNodeIds.has(e.from) && visibleNodeIds.has(e.to))
	);

	const selectedNode = $derived(nodes.find((n) => n.id === selectedNodeId) ?? null);

	const selectedConnections = $derived.by(() => {
		if (!selectedNode) return { incoming: [], outgoing: [] };
		const incoming = edges
			.filter((e) => e.to === selectedNode.id)
			.map((e) => ({ edge: e, node: nodes.find((n) => n.id === e.from) }))
			.filter((x) => x.node);
		const outgoing = edges
			.filter((e) => e.from === selectedNode.id)
			.map((e) => ({ edge: e, node: nodes.find((n) => n.id === e.to) }))
			.filter((x) => x.node);
		return { incoming, outgoing };
	});

	function getNodeCenter(nodeId: string) {
		const n = nodes.find((item) => item.id === nodeId);
		if (!n) return { x: 0, y: 0 };
		return { x: n.x + NODE_WIDTH / 2, y: n.y + NODE_HEIGHT / 2 };
	}

	function buildEdgePath(edge: GraphEdge): string {
		const from = getNodeCenter(edge.from);
		const to = getNodeCenter(edge.to);
		const dx = Math.abs(to.x - from.x) * 0.55;
		const c1x = from.x + (to.x >= from.x ? dx : -dx);
		const c2x = to.x - (to.x >= from.x ? dx : -dx);
		return `M ${from.x} ${from.y} C ${c1x} ${from.y}, ${c2x} ${to.y}, ${to.x} ${to.y}`;
	}

	function isEdgeHighlighted(edge: GraphEdge): boolean {
		if (activeSimulation) {
			return activeSimulation.edgeIds.includes(edge.id);
		}
		if (selectedNodeId) {
			return edge.from === selectedNodeId || edge.to === selectedNodeId;
		}
		return false;
	}

	function isNodeDimmed(node: GraphNode): boolean {
		if (activeSimulation) {
			return !activeSimulation.nodeIds.includes(node.id);
		}
		return false;
	}

	function toggleLayer(layer: LayerId) {
		activeLayers[layer] = !activeLayers[layer];
	}

	function toggleSimulation(simId: string) {
		activeSimulationId = activeSimulationId === simId ? null : simId;
	}

	function resetView() {
		pan = { x: 30, y: 30 };
		zoom = 0.88;
		nodes = INITIAL_NODES.map((n) => ({ ...n }));
		activeSimulationId = null;
	}

	function handleWheel(e: WheelEvent) {
		e.preventDefault();
		const delta = e.deltaY > 0 ? -0.08 : 0.08;
		zoom = Math.min(1.8, Math.max(0.42, Number((zoom + delta).toFixed(2))));
	}

	function canvasPoint(e: PointerEvent) {
		const matrix = svgEl?.getScreenCTM();
		return matrix
			? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
			: { x: e.clientX, y: e.clientY };
	}

	function handleCanvasPointerDown(e: PointerEvent) {
		if ((e.target as HTMLElement).closest('[data-node-id]')) return;
		isPanning = true;
		const point = canvasPoint(e);
		panStart = { x: point.x - pan.x, y: point.y - pan.y };
	}

	function handleNodePointerDown(e: PointerEvent, node: GraphNode) {
		e.stopPropagation();
		selectedNodeId = node.id;
		if (!svgEl) return;
		const point = canvasPoint(e);
		const worldX = (point.x - pan.x) / zoom;
		const worldY = (point.y - pan.y) / zoom;
		draggingNodeId = node.id;
		dragOffset = { x: worldX - node.x, y: worldY - node.y };
	}

	function handlePointerMove(e: PointerEvent) {
		if (draggingNodeId && svgEl) {
			const point = canvasPoint(e);
			const worldX = (point.x - pan.x) / zoom;
			const worldY = (point.y - pan.y) / zoom;
			const target = nodes.find((n) => n.id === draggingNodeId);
			if (target) {
				target.x = Math.round(worldX - dragOffset.x);
				target.y = Math.round(worldY - dragOffset.y);
			}
			return;
		}
		if (isPanning) {
			const point = canvasPoint(e);
			pan = { x: point.x - panStart.x, y: point.y - panStart.y };
		}
	}

	function handlePointerUp() {
		isPanning = false;
		draggingNodeId = null;
	}
</script>

<div class="graph-shell">
	<!-- Layer Filters, Search & Flow Simulations -->
	<div class="subbar">
		<div class="layer-pills">
			{#each Object.values(LAYERS) as layer}
				<button
					type="button"
					class="layer-pill"
					class:inactive={!activeLayers[layer.id]}
					style="--layer-color: {layer.color}; --layer-bg: {layer.bg}"
					onclick={() => toggleLayer(layer.id)}
				>
					{layer.label}
				</button>
			{/each}
		</div>

		<div class="controls-group">
			<input
				type="search"
				class="search-input"
				placeholder="Buscar nodo, tech o endpoint..."
				bind:value={searchQuery}
			/>
			<div class="zoom-controls">
				<button type="button" onclick={() => (zoom = Math.max(0.42, Number((zoom - 0.1).toFixed(2))))}>
					−
				</button>
				<span>{Math.round(zoom * 100)}%</span>
				<button type="button" onclick={() => (zoom = Math.min(1.8, Number((zoom + 0.1).toFixed(2))))}>
					+
				</button>
				<button type="button" class="reset-btn" onclick={resetView}>Reset</button>
			</div>
		</div>
	</div>

	<!-- Flow Simulations -->
	<div class="subbar">
		<div class="sim-pills">
			<span class="sim-label">Simular flujo:</span>
			{#each FLOW_SIMULATIONS as sim}
				<button
					type="button"
					class="sim-pill"
					class:active={activeSimulationId === sim.id}
					onclick={() => toggleSimulation(sim.id)}
				>
					⚡ {sim.name}
				</button>
			{/each}
		</div>
	</div>

	{#if activeSimulation}
		<div class="sim-banner">
			<strong>{activeSimulation.name}:</strong>
			<span>{activeSimulation.description}</span>
			<button type="button" onclick={() => (activeSimulationId = null)}>Cerrar simulación</button>
		</div>
	{/if}

	<!-- Main Workspace: SVG Canvas + Inspector -->
	<div class="workspace">
		<div
			class="canvas-wrap"
			role="application"
			aria-label="Mapa interactivo de arquitectura"
			onwheel={handleWheel}
			onpointerdown={handleCanvasPointerDown}
			onpointermove={handlePointerMove}
			onpointerup={handlePointerUp}
			onpointerleave={handlePointerUp}
		>
			<svg bind:this={svgEl} class="graph-svg" viewBox="0 0 1400 820">
				<defs>
					<filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
						<feGaussianBlur stdDeviation="4" result="blur" />
						<feMerge>
							<feMergeNode in="blur" />
							<feMergeNode in="SourceGraphic" />
						</feMerge>
					</filter>
				</defs>

				<g transform="translate({pan.x}, {pan.y}) scale({zoom})">
					<!-- Edges -->
					{#each visibleEdges as edge (edge.id)}
						{@const highlighted = isEdgeHighlighted(edge)}
						{@const fromNode = nodes.find((n) => n.id === edge.from)}
						{@const edgeColor = fromNode ? LAYERS[fromNode.layer].color : '#F07B3F'}
						{@const pathD = buildEdgePath(edge)}
						<g class="edge-group" class:highlighted class:dimmed={activeSimulation && !highlighted}>
							<path
								d={pathD}
								fill="none"
								stroke={highlighted ? edgeColor : 'rgba(0, 43, 91, 0.22)'}
								stroke-width={highlighted ? 3 : 1.6}
								stroke-dasharray={edge.protocol === 'Cron' ? '6 5' : undefined}
								filter={highlighted ? 'url(#glow)' : undefined}
							/>

							{#if highlighted}
								<circle r="4.5" fill={edgeColor} filter="url(#glow)">
									<animateMotion dur="1.7s" repeatCount="indefinite" path={pathD} />
								</circle>
							{/if}
						</g>
					{/each}

					<!-- Nodes -->
					{#each visibleNodes as node (node.id)}
						{@const layer = LAYERS[node.layer]}
						{@const selected = selectedNodeId === node.id}
						{@const dimmed = isNodeDimmed(node)}
						<g
							role="button"
							tabindex="0"
							aria-label={node.label}
							data-node-id={node.id}
							transform="translate({node.x}, {node.y})"
							class="node-group"
							class:selected
							class:dimmed
							onpointerdown={(e) => handleNodePointerDown(e, node)}
						>
							<rect
								width={NODE_WIDTH}
								height={NODE_HEIGHT}
								rx="14"
								fill="#FFFFFF"
								stroke={selected ? layer.color : 'rgba(0, 43, 91, 0.16)'}
								stroke-width={selected ? 2.5 : 1.2}
								filter={selected ? 'url(#glow)' : undefined}
							/>
							<!-- Left accent bar -->
							<rect x="0" y="0" width="6" height={NODE_HEIGHT} rx="3" fill={layer.color} />

							<!-- Layer badge -->
							<rect x="16" y="12" width="42" height="18" rx="6" fill={layer.bg} />
							<text x="37" y="24" text-anchor="middle" fill={layer.color} font-size="10" font-weight="700">
								{layer.badge}
							</text>

							<!-- Title & subtitle -->
							<text x="16" y="47" fill="#002B5B" font-size="13.5" font-weight="700">
								{node.label}
							</text>
							<text x="16" y="64" fill="#2D4059" font-size="11">
								{node.subtitle}
							</text>
						</g>
					{/each}
				</g>
			</svg>

			<div class="canvas-stats">
				<span>{visibleNodes.length} nodos</span>
				<span>·</span>
				<span>{visibleEdges.length} conexiones</span>
				<span>·</span>
				<span>Arrastra nodos o el lienzo</span>
			</div>
		</div>

		<!-- Inspector Panel -->
		<aside class="inspector">
			{#if selectedNode}
				{@const layer = LAYERS[selectedNode.layer]}
				<div class="inspector-header" style="--layer-color: {layer.color}; --layer-bg: {layer.bg}">
					<span class="inspector-badge">{layer.label}</span>
					<h2>{selectedNode.label}</h2>
					<p class="inspector-tech">{selectedNode.tech}</p>
				</div>

				<p class="inspector-desc">{selectedNode.details}</p>

				{#if selectedNode.endpoints?.length}
					<div class="inspector-section">
						<h3>Endpoints / Rutas</h3>
						<ul class="endpoint-list">
							{#each selectedNode.endpoints as ep}
								<li><code>{ep}</code></li>
							{/each}
						</ul>
					</div>
				{/if}

				<div class="inspector-section">
					<h3>Entradas ({selectedConnections.incoming.length})</h3>
					{#if selectedConnections.incoming.length === 0}
						<p class="empty-note">Punto de entrada raíz</p>
					{:else}
						<ul class="conn-list">
							{#each selectedConnections.incoming as item}
								<li>
									<button type="button" onclick={() => (selectedNodeId = item.node!.id)}>
										<span class="conn-dir">←</span>
										<span>{item.node!.label}</span>
										<small>{item.edge.label}</small>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>

				<div class="inspector-section">
					<h3>Salidas ({selectedConnections.outgoing.length})</h3>
					{#if selectedConnections.outgoing.length === 0}
						<p class="empty-note">Nodo terminal de acción</p>
					{:else}
						<ul class="conn-list">
							{#each selectedConnections.outgoing as item}
								<li>
									<button type="button" onclick={() => (selectedNodeId = item.node!.id)}>
										<span class="conn-dir">→</span>
										<span>{item.node!.label}</span>
										<small>{item.edge.label}</small>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{:else}
				<p class="empty-note">Selecciona un nodo en el grafo para inspeccionar sus conexiones.</p>
			{/if}
		</aside>
	</div>
</div>

<style>
	.graph-shell {
		display: flex;
		flex-direction: column;
		height: 100vh;
		background: var(--color-bg, #f9f5eb);
		color: var(--color-text-primary, #002b5b);
		font-family: system-ui, -apple-system, sans-serif;
		overflow: hidden;
	}

	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 1.25rem;
		background: var(--color-surface, #ffffff);
		border-bottom: 1px solid rgba(0, 43, 91, 0.12);
	}

	.brand-group {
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
		background: rgba(0, 43, 91, 0.06);
		transition: background 0.15s;
	}

	.back-link:hover {
		background: rgba(0, 43, 91, 0.06);
	}

	h1 {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.subtitle {
		margin: 0;
		font-size: 0.78rem;
		color: var(--color-text-secondary, #2d4059);
	}

	.controls-group {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.search-input {
		background: var(--color-bg, #f9f5eb);
		border: 1px solid rgba(0, 43, 91, 0.12);
		color: var(--color-text-primary, #002b5b);
		padding: 0.45rem 0.8rem;
		border-radius: 8px;
		font-size: 0.85rem;
		width: 220px;
	}

	.zoom-controls {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		background: var(--color-bg, #f9f5eb);
		padding: 0.25rem 0.5rem;
		border-radius: 8px;
		border: 1px solid rgba(0, 43, 91, 0.12);
		font-size: 0.8rem;
	}

	.zoom-controls button {
		background: transparent;
		border: none;
		color: var(--color-text-primary, #002b5b);
		cursor: pointer;
		padding: 0.2rem 0.45rem;
		border-radius: 6px;
		font-weight: 600;
	}

	.zoom-controls button:hover {
		background: rgba(0, 43, 91, 0.06);
	}

	.subbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.6rem 1.25rem;
		background: var(--color-surface, #ffffff);
		border-bottom: 1px solid rgba(0, 43, 91, 0.12);
	}

	.layer-pills,
	.sim-pills {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}

	.layer-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.3rem 0.7rem;
		border-radius: 999px;
		border: 1px solid var(--layer-color);
		background: var(--layer-bg);
		color: var(--color-text-primary, #002b5b);
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
		transition: opacity 0.15s;
	}

	.layer-pill .dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--layer-color);
	}

	.layer-pill.inactive {
		opacity: 0.38;
	}

	.sim-label {
		font-size: 0.78rem;
		color: var(--color-text-secondary, #2d4059);
		margin-right: 0.25rem;
	}

	.sim-pill {
		padding: 0.3rem 0.7rem;
		border-radius: 8px;
		border: 1px solid rgba(240, 123, 63, 0.4);
		background: rgba(240, 123, 63, 0.1);
		color: var(--color-text-primary, #002b5b);
		font-size: 0.78rem;
		cursor: pointer;
	}

	.sim-pill.active {
		background: #ea5455;
		border-color: #ea5455;
		font-weight: 600;
	}

	.sim-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem 1.25rem;
		background: rgba(234, 84, 85, 0.18);
		border-bottom: 1px solid rgba(234, 84, 85, 0.4);
		font-size: 0.82rem;
	}

	.sim-banner button {
		background: rgba(0, 43, 91, 0.06);
		border: none;
		color: var(--color-text-primary, #002b5b);
		padding: 0.25rem 0.6rem;
		border-radius: 6px;
		cursor: pointer;
		font-size: 0.75rem;
	}

	.workspace {
		display: grid;
		grid-template-columns: 1fr 310px;
		flex: 1;
		min-height: 0;
	}

	.canvas-wrap {
		position: relative;
		overflow: hidden;
		cursor: grab;
		user-select: none;
	}

	.canvas-wrap:active {
		cursor: grabbing;
	}

	.graph-svg {
		width: 100%;
		height: 100%;
		display: block;
	}

	.node-group {
		cursor: pointer;
		transition: opacity 0.2s;
	}

	.node-group.dimmed,
	.edge-group.dimmed {
		opacity: 0.18;
	}

	.canvas-stats {
		position: absolute;
		bottom: 12px;
		left: 14px;
		display: flex;
		gap: 0.5rem;
		padding: 0.35rem 0.75rem;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.92);
		border: 1px solid rgba(0, 43, 91, 0.12);
		font-size: 0.75rem;
		color: var(--color-text-secondary, #2d4059);
		pointer-events: none;
	}

	.inspector {
		background: var(--color-surface, #ffffff);
		border-left: 1px solid rgba(0, 43, 91, 0.12);
		padding: 1.15rem;
		overflow-y: auto;
	}

	.inspector-header {
		margin-bottom: 0.9rem;
	}

	.inspector-badge {
		display: inline-block;
		padding: 0.2rem 0.55rem;
		border-radius: 6px;
		background: var(--layer-bg);
		color: var(--layer-color);
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		margin-bottom: 0.45rem;
	}

	.inspector-header h2 {
		margin: 0;
		font-size: 1.15rem;
	}

	.inspector-tech {
		margin: 0.2rem 0 0;
		font-size: 0.8rem;
		color: var(--color-text-secondary, #2d4059);
	}

	.inspector-desc {
		font-size: 0.85rem;
		line-height: 1.45;
		color: var(--color-text-secondary, #2d4059);
		margin-bottom: 1.1rem;
	}

	.inspector-section {
		margin-bottom: 1.1rem;
	}

	.inspector-section h3 {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--color-text-secondary, #2d4059);
		margin: 0 0 0.5rem;
	}

	.endpoint-list,
	.conn-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.endpoint-list code {
		display: block;
		padding: 0.35rem 0.55rem;
		border-radius: 6px;
		background: var(--color-bg, #f9f5eb);
		font-size: 0.76rem;
		color: #002b5b;
		word-break: break-all;
	}

	.conn-list button {
		width: 100%;
		text-align: left;
		display: grid;
		grid-template-columns: 16px 1fr;
		gap: 0.15rem 0.4rem;
		padding: 0.45rem 0.6rem;
		border-radius: 8px;
		border: 1px solid rgba(0, 43, 91, 0.12);
		background: rgba(0, 43, 91, 0.06);
		color: var(--color-text-primary, #002b5b);
		cursor: pointer;
		font-size: 0.82rem;
	}

	.conn-list button:hover {
		background: rgba(0, 43, 91, 0.06);
	}

	.conn-list small {
		grid-column: 2;
		color: var(--color-text-secondary, #2d4059);
		font-size: 0.72rem;
	}

	.empty-note {
		font-size: 0.8rem;
		color: var(--color-text-secondary, #2d4059);
		margin: 0;
	}

	@media (max-width: 900px) {
		.workspace {
			grid-template-columns: 1fr;
			grid-template-rows: 1fr 240px;
		}
		.inspector {
			border-left: none;
			border-top: 1px solid rgba(0, 43, 91, 0.12);
		}
	}
</style>
