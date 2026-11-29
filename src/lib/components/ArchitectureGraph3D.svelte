<script lang="ts">
	import { onMount } from 'svelte';
	import {
		FLOW_SIMULATIONS,
		INITIAL_EDGES,
		INITIAL_NODES,
		LAYERS,
		type FlowSimulation,
		type GraphNode,
		type LayerId
	} from '../data/architectureGraph';

	let containerEl: HTMLDivElement | undefined = $state();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let graphInstance: any = null;

	let activeLayers = $state<Record<LayerId, boolean>>({
		channels: true,
		web: true,
		api: true,
		ai: true,
		tools: true,
		crons: true
	});

	let selectedNodeId = $state<string | null>('ai-agent');
	let activeSimulationId = $state<string | null>(null);

	const activeSimulation = $derived<FlowSimulation | null>(
		FLOW_SIMULATIONS.find((s) => s.id === activeSimulationId) ?? null
	);

	const selectedNode = $derived<GraphNode | null>(
		INITIAL_NODES.find((n) => n.id === selectedNodeId) ?? null
	);

	const selectedConnections = $derived.by(() => {
		if (!selectedNode) return { incoming: [], outgoing: [] };
		const incoming = INITIAL_EDGES.filter((e) => e.to === selectedNode.id)
			.map((e) => ({ edge: e, node: INITIAL_NODES.find((n) => n.id === e.from) }))
			.filter((x) => x.node);
		const outgoing = INITIAL_EDGES.filter((e) => e.from === selectedNode.id)
			.map((e) => ({ edge: e, node: INITIAL_NODES.find((n) => n.id === e.to) }))
			.filter((x) => x.node);
		return { incoming, outgoing };
	});

	function buildGraphData() {
		const nodes = INITIAL_NODES.filter((n) => activeLayers[n.layer]).map((n) => ({
			...n,
			val: n.layer === 'api' || n.layer === 'ai' ? 14 : 9
		}));
		const nodeIds = new Set(nodes.map((n) => n.id));
		const links = INITIAL_EDGES.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to)).map((e) => ({
			...e,
			source: e.from,
			target: e.to
		}));
		return { nodes, links };
	}

	function refreshGraph() {
		if (!graphInstance) return;
		graphInstance.graphData(buildGraphData());
	}

	function toggleLayer(layer: LayerId) {
		activeLayers[layer] = !activeLayers[layer];
		refreshGraph();
	}

	function toggleSimulation(simId: string) {
		activeSimulationId = activeSimulationId === simId ? null : simId;
		if (graphInstance) {
			graphInstance
				.linkDirectionalParticles((link: { id: string }) =>
					activeSimulation?.edgeIds.includes(link.id) ? 5 : 2
				)
				.linkDirectionalParticleSpeed((link: { id: string }) =>
					activeSimulation?.edgeIds.includes(link.id) ? 0.014 : 0.005
				)
				.linkWidth((link: { id: string }) =>
					activeSimulation?.edgeIds.includes(link.id) ? 2.6 : 1.1
				);
		}
	}

	function resetCamera() {
		if (!graphInstance) return;
		graphInstance.cameraPosition({ x: 0, y: 0, z: 360 }, { x: 0, y: 0, z: 0 }, 800);
	}

	onMount(() => {
		let resizeObserver: ResizeObserver | null = null;

		(async () => {
			if (!containerEl) return;
			const [{ default: ForceGraph3D }, THREE] = await Promise.all([
				import('3d-force-graph'),
				import('three')
			]);

			function createLabelSprite(text: string, color: string) {
				const canvas = document.createElement('canvas');
				const ctx = canvas.getContext('2d');
				canvas.width = 256;
				canvas.height = 64;
				if (ctx) {
					ctx.clearRect(0, 0, canvas.width, canvas.height);
					ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
					ctx.strokeStyle = color;
					ctx.lineWidth = 2.5;
					ctx.beginPath();
					ctx.roundRect(12, 10, 232, 42, 12);
					ctx.fill();
					ctx.stroke();

					ctx.fillStyle = '#002B5B';
					ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
					ctx.textAlign = 'center';
					ctx.textBaseline = 'middle';
					ctx.fillText(text, 128, 32);
				}
				const texture = new THREE.CanvasTexture(canvas);
				const material = new THREE.SpriteMaterial({
					map: texture,
					transparent: true,
					opacity: 0.92,
					depthWrite: false
				});
				const sprite = new THREE.Sprite(material);
				sprite.scale.set(34, 8.5, 1);
				sprite.position.set(0, 12, 0);
				return sprite;
			}

			const fg = new ForceGraph3D(containerEl)
				.backgroundColor('#F9F5EB')
				.showNavInfo(false)
				.graphData(buildGraphData())
				.nodeLabel((node: object) => {
					const n = node as GraphNode;
					return `<div style="background:#FFFFFF;color:#002B5B;padding:6px 10px;border-radius:8px;border:1px solid ${LAYERS[n.layer].color};box-shadow:0 4px 12px rgba(0,43,91,0.12);font-family:system-ui;font-size:12px;">
						<strong>${n.label}</strong><br/>
						<span style="color:#2D4059">${LAYERS[n.layer].label} · ${n.tech}</span>
					</div>`;
				})
				.nodeColor((node: object) => LAYERS[(node as GraphNode).layer].color)
				.nodeOpacity(0.52)
				.nodeResolution(16)
				.nodeThreeObjectExtend(true)
				.nodeThreeObject((node: object) => {
					const n = node as GraphNode;
					return createLabelSprite(n.label, LAYERS[n.layer].color);
				})
				.linkColor((link: object) => {
					const l = link as { from: string };
					const src = INITIAL_NODES.find((n) => n.id === l.from);
					return src ? LAYERS[src.layer].color : '#F07B3F';
				})
				.linkOpacity(0.32)
				.linkWidth(1.2)
				.linkDirectionalParticles(2)
				.linkDirectionalParticleWidth(2.4)
				.linkDirectionalParticleSpeed(0.005)
				.onNodeClick((node: object) => {
					const n = node as GraphNode & { x?: number; y?: number; z?: number };
					selectedNodeId = n.id;
					const distance = 140;
					const distRatio = 1 + distance / Math.hypot(n.x ?? 0, n.y ?? 0, n.z ?? 1);
					fg.cameraPosition(
						{
							x: (n.x ?? 0) * distRatio,
							y: (n.y ?? 0) * distRatio,
							z: (n.z ?? 0) * distRatio
						},
						{ x: n.x ?? 0, y: n.y ?? 0, z: n.z ?? 0 },
						900
					);
				});

			fg.width(containerEl.clientWidth);
			fg.height(containerEl.clientHeight);
			graphInstance = fg;

			resizeObserver = new ResizeObserver(() => {
				if (!containerEl || !graphInstance) return;
				graphInstance.width(containerEl.clientWidth);
				graphInstance.height(containerEl.clientHeight);
			});
			resizeObserver.observe(containerEl);
		})();

		return () => {
			resizeObserver?.disconnect();
			graphInstance?._destructor?.();
			graphInstance = null;
		};
	});
</script>

<div class="graph3d-shell">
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
			<button type="button" class="reset-cam-btn" onclick={resetCamera}>Centrar cámara</button>
		</div>
	</div>

	<div class="workspace">
		<div class="canvas-3d" bind:this={containerEl}>
			<div class="hint-pill">Arrastra para rotar · Rueda para zoom · Clic en nodo para enfocar</div>
		</div>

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
										<span>←</span>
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
										<span>→</span>
										<span>{item.node!.label}</span>
										<small>{item.edge.label}</small>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			{/if}
		</aside>
	</div>
</div>

<style>
	.graph3d-shell {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		background: var(--color-bg, #f9f5eb);
		color: var(--color-text-primary, #002b5b);
	}

	.subbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.6rem 1.25rem;
		background: var(--color-surface, #ffffff);
		border-bottom: 1px solid var(--color-border, rgba(0, 43, 91, 0.1));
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
	}

	.layer-pill.inactive {
		opacity: 0.38;
	}

	.sim-label {
		font-size: 0.78rem;
		color: var(--color-text-secondary, #2d4059);
	}

	.sim-pill,
	.reset-cam-btn {
		padding: 0.3rem 0.7rem;
		border-radius: 8px;
		border: 1px solid rgba(240, 123, 63, 0.45);
		background: rgba(240, 123, 63, 0.12);
		color: var(--color-text-primary, #002b5b);
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
	}

	.sim-pill.active {
		background: var(--color-primary, #ea5455);
		border-color: var(--color-primary, #ea5455);
		color: #f9f5eb;
	}

	.reset-cam-btn {
		border-color: var(--color-border, rgba(0, 43, 91, 0.18));
		background: var(--color-bg, #f9f5eb);
	}

	.workspace {
		display: grid;
		grid-template-columns: 1fr 310px;
		flex: 1;
		min-height: 0;
	}

	.canvas-3d {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 420px;
		overflow: hidden;
	}

	.hint-pill {
		position: absolute;
		bottom: 12px;
		left: 14px;
		z-index: 10;
		padding: 0.35rem 0.75rem;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.9);
		border: 1px solid var(--color-border, rgba(0, 43, 91, 0.14));
		font-size: 0.75rem;
		color: var(--color-text-secondary, #2d4059);
		pointer-events: none;
	}

	.inspector {
		background: var(--color-surface, #ffffff);
		border-left: 1px solid var(--color-border, rgba(0, 43, 91, 0.1));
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
		color: var(--color-text-primary, #002b5b);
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
		color: var(--color-text-muted, #64748b);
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
		border: 1px solid var(--color-border, rgba(0, 43, 91, 0.1));
		font-size: 0.76rem;
		color: var(--color-text-primary, #002b5b);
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
		border: 1px solid var(--color-border, rgba(0, 43, 91, 0.12));
		background: var(--color-bg, #f9f5eb);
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
		color: var(--color-text-muted, #64748b);
		margin: 0;
	}

	@media (max-width: 900px) {
		.workspace {
			grid-template-columns: 1fr;
			grid-template-rows: 1fr 240px;
		}
		.inspector {
			border-left: none;
			border-top: 1px solid rgba(249, 245, 235, 0.1);
		}
	}
</style>
