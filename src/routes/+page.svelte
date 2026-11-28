<script lang="ts">
	import AuthCard from '#lib/components/AuthCard.svelte';
</script>

<svelte:head>
	<title>Chefsito | Iniciar sesión o registrarse</title>
</svelte:head>

<main class="home-auth">
	<AuthCard initialMode="login" />
</main>

<style>
	.home-auth {
		min-height: 100dvh;
		width: 100%;
		background-color: var(--color-bg);
	}
</style>
