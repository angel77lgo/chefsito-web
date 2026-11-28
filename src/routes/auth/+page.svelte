<script lang="ts">
	import AuthCard from '#lib/components/AuthCard.svelte';
</script>

<svelte:head>
	<title>Acceso | Chefsito</title>
</svelte:head>

<main class="auth-page">
	<AuthCard initialMode="login" />
</main>

<style>
	.auth-page {
		min-height: 100dvh;
		width: 100%;
		background-color: var(--color-bg);
	}
</style>
