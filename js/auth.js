/**
 * LimpioHogar - Registro e ingreso de clientes (Supabase Auth)
 * Emite el evento 'lh:auth' en document con { session } cada vez que cambia la sesión.
 */

(function () {
  const sb = window.lhSupabase;
  const cameFromEmailLink = /access_token|type=signup|code=/.test(window.location.hash + window.location.search);

  window.lhSession = null;

  const modal = document.getElementById('auth-modal');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');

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
    setTab(tab === 'signup' ? 'signup' : 'login');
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });

  /* ─── Interfaz según sesión ─── */
  function updateUI(session) {
    const loggedIn = !!session;
    document.querySelectorAll('[data-auth="out"]').forEach(el => { el.hidden = loggedIn; });
    document.querySelectorAll('[data-auth="in"]').forEach(el => { el.hidden = !loggedIn; });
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
    return;
  }

  sb.auth.onAuthStateChange((event, session) => {
    // Diferir para no llamar a Supabase dentro del callback.
    setTimeout(() => {
      emit(session);
      if (session && cameFromEmailLink && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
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
})();
