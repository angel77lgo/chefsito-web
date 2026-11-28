<script lang="ts">
	import '../app.css';
	import { PALETTE } from '#lib';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content={PALETTE.navy} />
</svelte:head>

{@render children()}
