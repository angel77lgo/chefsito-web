<script lang="ts">
	import { goto } from '$app/navigation';
	import { authStore } from '#lib';
	import AuthCard from '#lib/components/AuthCard.svelte';

	$effect(() => {
		if (authStore.isAuthenticated) {
			goto('/home');
		}
	});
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
