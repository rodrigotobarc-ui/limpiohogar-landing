/**
 * LimpioHogar - Registro e ingreso de clientes (Supabase Auth)
 * Emite el evento 'lh:auth' en document con { session } cada vez que cambia la sesión.
 */

(function () {
  const sb = window.lhSupabase;
  const cameFromEmailLink = /access_token|type=signup|code=/.test(window.location.hash + window.location.search);
  const cameFromRecoveryLink = /type=recovery/.test(window.location.hash + window.location.search);

  window.lhSession = null;

  const modal = document.getElementById('auth-modal');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const forgotForm = document.getElementById('forgot-form');
  const recoveryForm = document.getElementById('recovery-form');
  const modalTitle = document.getElementById('auth-modal-title');
  const tabsBar = modal.querySelector('.auth-tabs');

  /* ─── Utilidades ─── */
  function showFeedback(el, text, type) {
    el.textContent = text;
    el.className = 'form-feedback form-feedback--' + type;
    el.style.display = 'block';
  }

  function hideFeedback(el) {
    el.textContent = '';
    el.style.display = 'none';
  }

  function scrollToAgenda() {
    const target = document.getElementById('agenda');
    if (!target) return;
    const navbar = document.getElementById('navbar');
    const offset = navbar ? navbar.offsetHeight : 0;
    const top = target.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top, behavior: 'smooth' });
  }

  function closeMobileMenu() {
    const hamburger = document.getElementById('hamburger');
    const mobileMenu = document.getElementById('mobile-menu');
    if (hamburger) hamburger.classList.remove('is-active');
    if (mobileMenu) mobileMenu.classList.remove('is-open');
  }

  function translateError(error) {
    const msg = ((error && error.message) || '').toLowerCase();
    const code = (error && error.code) || '';
    if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
      return 'Tu correo aún no está confirmado. Revisa tu bandeja (y el spam) y toca el enlace que te enviamos.';
    }
    if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
      return 'El correo o la contraseña no son correctos.';
    }
    if (code === 'same_password' || msg.includes('different from the old password')) {
      return 'La nueva contraseña debe ser distinta de la anterior.';
    }
    if (code === 'session_not_found' || code === 'session_expired' || msg.includes('session missing') || msg.includes('expired')) {
      return 'El enlace venció o ya se usó. Pide uno nuevo desde "¿Olvidaste tu contraseña?".';
    }
    if (code === 'user_already_exists' || msg.includes('already registered')) {
      return 'Ya existe una cuenta con este correo. Ingresa con tu contraseña.';
    }
    if (code === 'weak_password' || msg.includes('password')) {
      return 'La contraseña no es válida. Usa al menos 8 caracteres.';
    }
    if (msg.includes('rate limit') || code.includes('rate_limit')) {
      return 'Hiciste demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
    }
    if (msg.includes('email') && msg.includes('invalid')) {
      return 'El correo no es válido.';
    }
    if (msg.includes('fetch') || msg.includes('network')) {
      return 'No pudimos conectarnos. Revisa tu conexión e intenta nuevamente.';
    }
    return 'Ocurrió un error. Intenta nuevamente en unos minutos.';
  }

  /* ─── Modal ─── */
  function setTab(tab) {
    const modoEspecial = tab === 'forgot' || tab === 'recovery';
    tabsBar.hidden = modoEspecial;
    modalTitle.textContent = tab === 'recovery' ? 'Nueva contraseña'
      : (tab === 'forgot' ? 'Recuperar contraseña' : 'Tu cuenta LimpioHogar');
    modal.querySelectorAll('.form-feedback').forEach(hideFeedback);
    modal.querySelectorAll('[data-auth-tab]').forEach(btn => {
      const active = btn.getAttribute('data-auth-tab') === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    modal.querySelectorAll('[data-auth-panel]').forEach(panel => {
      panel.hidden = panel.getAttribute('data-auth-panel') !== tab;
    });
  }

  function openModal(tab) {
    closeMobileMenu();
    setTab(['signup', 'forgot', 'recovery'].includes(tab) ? tab : 'login');
    modal.hidden = false;
    document.body.classList.add('auth-modal-open');
    const firstInput = modal.querySelector('[data-auth-panel]:not([hidden]) input');
    if (firstInput) firstInput.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('auth-modal-open');
  }

  document.querySelectorAll('[data-auth-open]').forEach(btn => {
    btn.addEventListener('click', () => openModal(btn.getAttribute('data-auth-open')));
  });

  modal.querySelectorAll('[data-auth-close]').forEach(el => el.addEventListener('click', closeModal));
  modal.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => setTab(btn.getAttribute('data-auth-tab')));
  });
  modal.querySelectorAll('[data-auth-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-auth-mode');
      if (mode === 'forgot') {
        const correo = loginForm.querySelector('#login-email').value.trim();
        if (correo) forgotForm.querySelector('#forgot-email').value = correo;
      }
      setTab(mode);
      const input = modal.querySelector('[data-auth-panel]:not([hidden]) input');
      if (input) input.focus();
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });

  /* ─── Interfaz según sesión ─── */
  function updateUI(session) {
    const loggedIn = !!session;
    document.querySelectorAll('[data-auth="out"]').forEach(el => { el.hidden = loggedIn; });
    document.querySelectorAll('[data-auth="in"]').forEach(el => { el.hidden = !loggedIn; });
    const isAdmin = !!(session && session.user && session.user.app_metadata && session.user.app_metadata.role === 'admin');
    document.querySelectorAll('[data-auth="admin"]').forEach(el => { el.hidden = !isAdmin; });
  }

  function emit(session) {
    window.lhSession = session || null;
    updateUI(window.lhSession);
    document.dispatchEvent(new CustomEvent('lh:auth', { detail: { session: window.lhSession } }));
  }

  document.querySelectorAll('[data-auth-goto-agenda]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      closeMobileMenu();
      scrollToAgenda();
    });
  });

  if (!sb) {
    updateUI(null);
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      showFeedback(document.getElementById('login-feedback'), 'No pudimos cargar el servicio de cuentas. Recarga la página.', 'error');
    });
    signupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      showFeedback(document.getElementById('signup-feedback'), 'No pudimos cargar el servicio de cuentas. Recarga la página.', 'error');
    });
    forgotForm.addEventListener('submit', (e) => {
      e.preventDefault();
      showFeedback(document.getElementById('forgot-feedback'), 'No pudimos cargar el servicio de cuentas. Recarga la página.', 'error');
    });
    return;
  }

  sb.auth.onAuthStateChange((event, session) => {
    // Diferir para no llamar a Supabase dentro del callback.
    setTimeout(() => {
      emit(session);
      if (event === 'PASSWORD_RECOVERY') {
        recoveryForm.reset();
        openModal('recovery');
        return;
      }
      if (session && cameFromEmailLink && !cameFromRecoveryLink && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
        scrollToAgenda();
      }
    }, 0);
  });

  /* ─── Cerrar sesión ─── */
  document.querySelectorAll('[data-auth-logout]').forEach(btn => {
    btn.addEventListener('click', async () => {
      closeMobileMenu();
      await sb.auth.signOut();
    });
  });

  /* ─── Ingresar ─── */
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('login-feedback');
    const btn = loginForm.querySelector('button[type="submit"]');
    const email = loginForm.querySelector('#login-email').value.trim();
    const password = loginForm.querySelector('#login-password').value;
    hideFeedback(feedback);

    if (!email || !password) {
      showFeedback(feedback, 'Ingresa tu correo y tu contraseña.', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Ingresando...';
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        showFeedback(feedback, translateError(error), 'error');
      } else {
        loginForm.reset();
        closeModal();
        scrollToAgenda();
      }
    } catch (err) {
      showFeedback(feedback, translateError(err), 'error');
    }
    btn.disabled = false;
    btn.textContent = 'Ingresar';
  });

  /* ─── Crear cuenta ─── */
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('signup-feedback');
    const btn = signupForm.querySelector('button[type="submit"]');
    const val = (id) => signupForm.querySelector(id).value.trim();

    const nombre = val('#signup-nombre');
    const email = val('#signup-email');
    const password = signupForm.querySelector('#signup-password').value;
    const telefono = val('#signup-telefono');
    const direccion = val('#signup-direccion');
    const comuna = val('#signup-comuna');
    const que_necesita = val('#signup-necesita');
    hideFeedback(feedback);

    if (!nombre || !email || !password || !telefono || !direccion || !comuna || !que_necesita) {
      showFeedback(feedback, 'Completa todos los campos.', 'error');
      return;
    }
    if (password.length < 8) {
      showFeedback(feedback, 'La contraseña debe tener al menos 8 caracteres.', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Creando cuenta...';
    try {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: 'https://limpiohogar.cl/#agenda',
          data: { nombre, telefono, direccion, comuna, que_necesita }
        }
      });
      if (error) {
        showFeedback(feedback, translateError(error), 'error');
      } else if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        showFeedback(feedback, 'Ya existe una cuenta con este correo. Ingresa con tu contraseña.', 'error');
      } else if (!data || !data.session) {
        signupForm.reset();
        showFeedback(feedback, 'Te enviamos un correo para confirmar tu cuenta. Revisa tu bandeja (y el spam) y toca el enlace.', 'success');
      } else {
        signupForm.reset();
        closeModal();
        scrollToAgenda();
      }
    } catch (err) {
      showFeedback(feedback, translateError(err), 'error');
    }
    btn.disabled = false;
    btn.textContent = 'Crear cuenta';
  });

  /* ─── Olvidé mi contraseña ─── */
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('forgot-feedback');
    const btn = forgotForm.querySelector('button[type="submit"]');
    const email = forgotForm.querySelector('#forgot-email').value.trim();
    hideFeedback(feedback);

    if (!email) {
      showFeedback(feedback, 'Escribe tu correo.', 'error');
      return;
    }

    const mensajeGenerico = 'Si el correo está registrado, te enviamos un enlace para cambiar tu contraseña. Revisa tu bandeja (y el spam).';
    btn.disabled = true;
    btn.textContent = 'Enviando...';
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: 'https://limpiohogar.cl/' });
      const msg = ((error && error.message) || '').toLowerCase();
      const code = (error && error.code) || '';
      if (error && (error.status === 429 || code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('security purposes'))) {
        showFeedback(feedback, 'Espera un momento antes de volver a intentarlo.', 'error');
      } else {
        showFeedback(feedback, mensajeGenerico, 'success');
      }
    } catch (err) {
      showFeedback(feedback, mensajeGenerico, 'success');
    }
    btn.disabled = false;
    btn.textContent = 'Enviar enlace';
  });

  /* ─── Nueva contraseña (desde el enlace del correo) ─── */
  recoveryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('recovery-feedback');
    const btn = recoveryForm.querySelector('button[type="submit"]');
    const password = recoveryForm.querySelector('#recovery-password').value;
    const password2 = recoveryForm.querySelector('#recovery-password2').value;
    hideFeedback(feedback);

    if (password.length < 8) {
      showFeedback(feedback, 'La contraseña debe tener al menos 8 caracteres.', 'error');
      return;
    }
    if (password !== password2) {
      showFeedback(feedback, 'Las contraseñas no coinciden.', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Guardando...';
    try {
      const { error } = await sb.auth.updateUser({ password });
      if (error) {
        showFeedback(feedback, translateError(error), 'error');
      } else {
        recoveryForm.reset();
        showFeedback(feedback, 'Contraseña actualizada', 'success');
        setTimeout(closeModal, 1500);
      }
    } catch (err) {
      showFeedback(feedback, translateError(err), 'error');
    }
    btn.disabled = false;
    btn.textContent = 'Guardar contraseña';
  });
})();
