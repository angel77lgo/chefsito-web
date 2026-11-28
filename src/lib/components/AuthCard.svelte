<script lang="ts">
	import { goto } from '$app/navigation';
	import { ApiRequestError, authStore, loginUser, registerUser } from '#lib';

	type AuthMode = 'login' | 'register';

	interface Props {
		initialMode?: AuthMode;
	}

	let { initialMode = 'login' }: Props = $props();

	let modeOverride = $state<AuthMode | null>(null);
	let mode = $derived<AuthMode>(modeOverride ?? initialMode);
	let name = $state('');
	let email = $state('');
	let password = $state('');
	let confirmPassword = $state('');
	let rememberMe = $state(true);
	let acceptTerms = $state(false);
	let showPassword = $state(false);
	let showConfirmPassword = $state(false);
	let isSubmitting = $state(false);
	let statusMessage = $state('');
	let statusIsError = $state(false);

	let errors = $state<{
		name?: string;
		email?: string;
		password?: string;
		confirmPassword?: string;
		acceptTerms?: string;
	}>({});

	function switchMode(nextMode: AuthMode) {
		if (mode === nextMode) return;
		modeOverride = nextMode;
		errors = {};
		statusMessage = '';
		statusIsError = false;
	}

	function validate(): boolean {
		const nextErrors: typeof errors = {};
		const trimmedEmail = email.trim();

		if (mode === 'register') {
			const trimmedName = name.trim();
			if (trimmedName.length < 1 || trimmedName.length > 120) {
				nextErrors.name = 'Ingresa tu nombre completo (1 a 120 caracteres).';
			}
		}

		if (!trimmedEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
			nextErrors.email = 'Ingresa un correo electrónico válido.';
		}

		if (mode === 'login' && password.length < 1) {
			nextErrors.password = 'Ingresa tu contraseña.';
		} else if (mode === 'register' && (password.length < 8 || password.length > 128)) {
			nextErrors.password = 'La contraseña debe tener entre 8 y 128 caracteres.';
		}

		if (mode === 'register') {
			if (confirmPassword !== password) {
				nextErrors.confirmPassword = 'Las contraseñas no coinciden.';
			}
			if (!acceptTerms) {
				nextErrors.acceptTerms = 'Debes aceptar los términos y condiciones.';
			}
		}

		errors = nextErrors;
		return Object.keys(nextErrors).length === 0;
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		statusMessage = '';
		statusIsError = false;

		if (!validate()) return;

		isSubmitting = true;
		const trimmedEmail = email.trim();

		try {
			if (mode === 'register') {
				await registerUser({
					email: trimmedEmail,
					name: name.trim(),
					password
				});
			}

			const tokenOut = await loginUser({
				email: trimmedEmail,
				password
			});

			authStore.setFromToken(tokenOut, mode === 'login' ? rememberMe : true);
			statusMessage =
				mode === 'login'
					? `Sesión iniciada correctamente como ${tokenOut.user.name}.`
					: `Cuenta creada e iniciada correctamente para ${tokenOut.user.name}.`;

			await goto('/home');
		} catch (error) {
			statusIsError = true;
			if (error instanceof ApiRequestError) {
				statusMessage = error.message;
			} else {
				statusMessage = 'No se pudo conectar con el servidor de Chefsito (http://127.0.0.1:8000).';
			}
		} finally {
			isSubmitting = false;
		}
	}
</script>

<section class="auth-shell" aria-label="Autenticación">
	<aside class="brand-panel">
		<div class="brand-top">
			<span class="brand-badge">Chefsito</span>
			<h1>Tu cocina organizada, paso a paso.</h1>
			<p>
				Guarda tus recetas favoritas, planifica menús semanales y administra tus ingredientes en un
				solo lugar.
			</p>
		</div>

		<ul class="brand-highlights">
			<li>
				<span class="dot dot-coral" aria-hidden="true"></span>
				<span>Recetario personal siempre disponible</span>
			</li>
			<li>
				<span class="dot dot-orange" aria-hidden="true"></span>
				<span>Listas de compras automáticas</span>
			</li>
			<li>
				<span class="dot dot-cream" aria-hidden="true"></span>
				<span>Modo cocina claro y sin distracciones</span>
			</li>
		</ul>
	</aside>

	<div class="form-panel">
		<div class="form-container">
			<div class="card-header">
			<div class="segmented-tabs" role="tablist" aria-label="Modo de autenticación">
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'login'}
					class="tab-btn"
					class:active={mode === 'login'}
					onclick={() => switchMode('login')}
				>
					Iniciar sesión
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'register'}
					class="tab-btn"
					class:active={mode === 'register'}
					onclick={() => switchMode('register')}
				>
					Crear cuenta
				</button>
			</div>

			<h2>{mode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}</h2>
			<p class="subtitle">
				{mode === 'login'
					? 'Ingresa tus credenciales para continuar.'
					: 'Completa tus datos para comenzar en Chefsito.'}
			</p>
		</div>

		{#if statusMessage}
			<div class="snackbar" class:is-error={statusIsError} role="status" aria-live="polite">
				<span class="material-symbols-outlined" aria-hidden="true">
					{statusIsError ? 'error' : 'check_circle'}
				</span>
				<span>{statusMessage}</span>
			</div>
		{/if}

		<form class="auth-form" onsubmit={handleSubmit} novalidate>
			{#if mode === 'register'}
				<div class="field-group">
					<label class="md-field" class:has-error={Boolean(errors.name)}>
						<span class="md-label">Nombre completo</span>
						<span class="md-input-wrap">
							<span class="material-symbols-outlined leading-icon" aria-hidden="true">person</span>
							<input
								type="text"
								name="name"
								autocomplete="name"
								placeholder="Ej. María García"
								bind:value={name}
								aria-invalid={Boolean(errors.name)}
							/>
						</span>
					</label>
					{#if errors.name}
						<p class="error-text">{errors.name}</p>
					{/if}
				</div>
			{/if}

			<div class="field-group">
				<label class="md-field" class:has-error={Boolean(errors.email)}>
					<span class="md-label">Correo electrónico</span>
					<span class="md-input-wrap">
						<span class="material-symbols-outlined leading-icon" aria-hidden="true">mail</span>
						<input
							type="email"
							name="email"
							autocomplete="email"
							placeholder="tu@correo.com"
							bind:value={email}
							aria-invalid={Boolean(errors.email)}
						/>
					</span>
				</label>
				{#if errors.email}
					<p class="error-text">{errors.email}</p>
				{/if}
			</div>

			<div class="field-group">
				<label class="md-field" class:has-error={Boolean(errors.password)}>
					<span class="md-label">Contraseña</span>
					<span class="md-input-wrap">
						<span class="material-symbols-outlined leading-icon" aria-hidden="true">lock</span>
						<input
							type={showPassword ? 'text' : 'password'}
							name="password"
							autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
							placeholder="Mínimo 8 caracteres"
							bind:value={password}
							aria-invalid={Boolean(errors.password)}
						/>
						<button
							type="button"
							class="icon-btn"
							onclick={() => (showPassword = !showPassword)}
							aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
						>
							<span class="material-symbols-outlined" aria-hidden="true">
								{showPassword ? 'visibility_off' : 'visibility'}
							</span>
						</button>
					</span>
				</label>
				{#if errors.password}
					<p class="error-text">{errors.password}</p>
				{/if}
			</div>

			{#if mode === 'register'}
				<div class="field-group">
					<label class="md-field" class:has-error={Boolean(errors.confirmPassword)}>
						<span class="md-label">Confirmar contraseña</span>
						<span class="md-input-wrap">
							<span class="material-symbols-outlined leading-icon" aria-hidden="true">
								enhanced_encryption
							</span>
							<input
								type={showConfirmPassword ? 'text' : 'password'}
								name="confirmPassword"
								autocomplete="new-password"
								placeholder="Repite tu contraseña"
								bind:value={confirmPassword}
								aria-invalid={Boolean(errors.confirmPassword)}
							/>
							<button
								type="button"
								class="icon-btn"
								onclick={() => (showConfirmPassword = !showConfirmPassword)}
								aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'}
							>
								<span class="material-symbols-outlined" aria-hidden="true">
									{showConfirmPassword ? 'visibility_off' : 'visibility'}
								</span>
							</button>
						</span>
					</label>
					{#if errors.confirmPassword}
						<p class="error-text">{errors.confirmPassword}</p>
					{/if}
				</div>
			{/if}

			{#if mode === 'login'}
				<div class="form-row">
					<label class="md-checkbox">
						<input type="checkbox" bind:checked={rememberMe} />
						<span>Recordarme</span>
					</label>
					<button
						type="button"
						class="text-btn"
						onclick={() => (statusMessage = 'Te enviaremos instrucciones si olvidaste tu contraseña.')}
					>
						¿Olvidaste tu contraseña?
					</button>
				</div>
			{:else}
				<div class="field-group">
					<label class="md-checkbox">
						<input type="checkbox" bind:checked={acceptTerms} />
						<span>Acepto los términos de uso y la política de privacidad.</span>
					</label>
					{#if errors.acceptTerms}
						<p class="error-text">{errors.acceptTerms}</p>
					{/if}
				</div>
			{/if}

			<button type="submit" class="md-btn-filled" disabled={isSubmitting}>
				{#if isSubmitting}
					Procesando...
				{:else}
					{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
				{/if}
			</button>
		</form>

		<div class="card-footer">
			<span>
				{mode === 'login' ? '¿Aún no tienes cuenta?' : '¿Ya tienes una cuenta?'}
			</span>
			<button
				type="button"
				class="text-btn accent"
				onclick={() => switchMode(mode === 'login' ? 'register' : 'login')}
			>
				{mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
			</button>
		</div>
		</div>
	</div>
</section>

<style>
	.auth-shell {
		width: 100%;
		min-height: 100dvh;
		display: grid;
		grid-template-columns: minmax(340px, 45%) 1fr;
	}

	/* Left Material Surface Panel (solid primary #EA5455, no gradients) */
	.brand-panel {
		background-color: var(--color-primary);
		color: var(--color-text-on-accent);
		padding: clamp(2.5rem, 5vw, 5rem) clamp(2rem, 4.5vw, 4.5rem);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 2.5rem;
	}

	.brand-badge {
		display: inline-block;
		background-color: var(--palette-navy);
		color: var(--palette-cream);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		padding: 0.4rem 0.95rem;
		border-radius: 9999px;
		margin-bottom: 1.5rem;
	}

	.brand-panel h1 {
		margin: 0 0 1.25rem;
		font-size: clamp(1.9rem, 3vw, 2.75rem);
		line-height: 1.15;
		font-weight: 700;
		color: var(--palette-cream);
		max-width: 16ch;
	}

	.brand-panel p {
		margin: 0;
		font-size: 1.05rem;
		line-height: 1.65;
		max-width: 42ch;
		color: color-mix(in srgb, var(--palette-cream) 92%, var(--palette-navy));
	}

	.brand-highlights {
		list-style: none;
		margin: 0;
		padding: 1.5rem 0 0;
		border-top: 1px solid color-mix(in srgb, var(--palette-cream) 28%, transparent);
		display: flex;
		flex-direction: column;
		gap: 1rem;
		font-size: 0.95rem;
	}

	.brand-highlights li {
		display: flex;
		align-items: center;
		gap: 0.85rem;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 9999px;
		flex-shrink: 0;
	}

	.dot-coral {
		background-color: var(--palette-navy);
	}

	.dot-orange {
		background-color: var(--palette-slate);
	}

	.dot-cream {
		background-color: var(--palette-cream);
	}

	/* Right Material Form Panel */
	.form-panel {
		padding: clamp(2rem, 4vw, 4rem) clamp(1.5rem, 4vw, 3.5rem);
		background-color: var(--color-bg);
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.form-container {
		width: 100%;
		max-width: 440px;
		display: flex;
		flex-direction: column;
		gap: 1.35rem;
	}

	.card-header h2 {
		margin: 1.35rem 0 0.35rem;
		font-size: 1.7rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.subtitle {
		margin: 0;
		font-size: 0.94rem;
		color: var(--color-text-secondary);
	}

	.auth-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.auth-form .md-btn-filled {
		margin-top: 0.35rem;
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.form-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.card-footer {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		padding-top: 0.85rem;
		border-top: 1px solid var(--color-border);
		font-size: 0.88rem;
		color: var(--color-text-secondary);
	}

	@media (max-width: 820px) {
		.auth-shell {
			grid-template-columns: 1fr;
			grid-template-rows: auto 1fr;
		}

		.brand-panel {
			padding: 2rem 1.5rem;
			gap: 1.5rem;
		}

		.brand-panel h1 {
			font-size: 1.65rem;
			max-width: none;
		}

		.form-panel {
			padding: 2rem 1.5rem 2.5rem;
			align-items: flex-start;
		}
	}
</style>
