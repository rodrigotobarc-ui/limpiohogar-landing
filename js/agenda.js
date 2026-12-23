/**
 * LimpioHogar - Agenda de visitas (solo clientes con sesión iniciada)
 * Inserta en solicitudes_visita y lista las solicitudes del cliente.
 * Los datos del usuario se muestran siempre con textContent (nunca innerHTML).
 */

(function () {
  const sb = window.lhSupabase;

  const SERVICIOS = {
    aseo: 'Aseo',
    nana: 'Nana',
    techumbre: 'Arreglos de techumbre',
    gasfiteria: 'Gasfitería',
    pintura: 'Pintura',
    piscinas: 'Limpieza de piscinas',
    jardineria: 'Jardinería',
    lavado_autos: 'Lavado de autos'
  };
  const FRANJAS = { manana: 'Mañana', tarde: 'Tarde', todo_el_dia: 'Todo el día' };
  const ESTADOS = { pendiente: 'Pendiente', confirmada: 'Confirmada', rechazada: 'Rechazada', cancelada: 'Cancelada' };
  const DIAS_SEMANA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  const form = document.getElementById('agenda-form');
  if (!form) return;

  const feedback = document.getElementById('agenda-feedback');
  const panelSueltos = document.getElementById('agenda-sueltos');
  const panelRecurrente = document.getElementById('agenda-recurrente');
  const calTitle = document.getElementById('agenda-cal-title');
  const calGrid = document.getElementById('agenda-cal-grid');
  const calPrev = document.getElementById('agenda-cal-prev');
  const calNext = document.getElementById('agenda-cal-next');
  const calCount = document.getElementById('agenda-cal-count');
  const fechaInicio = document.getElementById('agenda-fecha-inicio');
  const lista = document.getElementById('agenda-lista');

  /* ─── Fechas ─── */
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromISO(s) {
    const p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

  function rango() {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return { min: addDays(hoy, 1), max: addDays(hoy, 90) };
  }

  /* ─── Calendario (días sueltos) ─── */
  const seleccion = new Set();
  let vista = null; // { y, m }

  function resetVista() {
    const { min } = rango();
    vista = { y: min.getFullYear(), m: min.getMonth() };
  }

  function actualizarContador() {
    const n = seleccion.size;
    calCount.textContent = n === 0
      ? 'No has elegido días.'
      : (n === 1 ? '1 día elegido.' : n + ' días elegidos.');
  }

  function renderCalendario() {
    const { min, max } = rango();
    calTitle.textContent = MESES[vista.m] + ' ' + vista.y;

    const vistaIdx = vista.y * 12 + vista.m;
    calPrev.disabled = vistaIdx <= min.getFullYear() * 12 + min.getMonth();
    calNext.disabled = vistaIdx >= max.getFullYear() * 12 + max.getMonth();

    while (calGrid.firstChild) calGrid.removeChild(calGrid.firstChild);

    const primero = new Date(vista.y, vista.m, 1);
    const desfase = (primero.getDay() + 6) % 7; // semana parte en lunes
    const diasMes = new Date(vista.y, vista.m + 1, 0).getDate();

    for (let i = 0; i < desfase; i++) {
      const vacio = document.createElement('span');
      vacio.className = 'cal__day cal__day--empty';
      calGrid.appendChild(vacio);
    }

    for (let d = 1; d <= diasMes; d++) {
      const fecha = new Date(vista.y, vista.m, d);
      const iso = toISO(fecha);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal__day';
      btn.textContent = String(d);
      btn.setAttribute('data-fecha', iso);
      const fueraDeRango = fecha < min || fecha > max;
      if (fueraDeRango) {
        btn.disabled = true;
      } else {
        const elegido = seleccion.has(iso);
        btn.classList.toggle('is-selected', elegido);
        btn.setAttribute('aria-pressed', elegido ? 'true' : 'false');
        btn.setAttribute('aria-label', fecha.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }));
      }
      calGrid.appendChild(btn);
    }
    actualizarContador();
  }

  calGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-fecha]');
    if (!btn || btn.disabled) return;
    const iso = btn.getAttribute('data-fecha');
    if (seleccion.has(iso)) seleccion.delete(iso); else seleccion.add(iso);
    btn.classList.toggle('is-selected', seleccion.has(iso));
    btn.setAttribute('aria-pressed', seleccion.has(iso) ? 'true' : 'false');
    actualizarContador();
  });

  calPrev.addEventListener('click', () => {
    vista.m -= 1;
    if (vista.m < 0) { vista.m = 11; vista.y -= 1; }
    renderCalendario();
  });
  calNext.addEventListener('click', () => {
    vista.m += 1;
    if (vista.m > 11) { vista.m = 0; vista.y += 1; }
    renderCalendario();
  });

  /* ─── Tipo de solicitud ─── */
  function tipoActual() {
    const r = form.querySelector('input[name="agenda-tipo"]:checked');
    return r ? r.value : 'dias_sueltos';
  }

  function aplicarTipo() {
    const recurrente = tipoActual() === 'recurrente';
    panelSueltos.hidden = recurrente;
    panelRecurrente.hidden = !recurrente;
  }

  form.querySelectorAll('input[name="agenda-tipo"]').forEach(r => r.addEventListener('change', aplicarTipo));

  function prepararFormulario() {
    seleccion.clear();
    resetVista();
    form.reset();
    const minISO = toISO(rango().min);
    fechaInicio.min = minISO;
    fechaInicio.value = '';
    aplicarTipo();
    renderCalendario();
  }

  /* ─── Mensajes ─── */
  function showFeedback(text, type) {
    feedback.textContent = text;
    feedback.className = 'form-feedback form-feedback--' + type;
    feedback.style.display = 'block';
  }
  function hideFeedback() {
    feedback.textContent = '';
    feedback.style.display = 'none';
  }

  /* ─── Envío ─── */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFeedback();

    if (!sb || !window.lhSession) {
      showFeedback('Ingresa a tu cuenta para agendar una visita.', 'error');
      return;
    }

    const servicio = form.querySelector('#agenda-servicio').value;
    const tipo = tipoActual();
    const franjaInput = form.querySelector('input[name="agenda-franja"]:checked');
    const notas = form.querySelector('#agenda-notas').value.trim();

    if (!SERVICIOS[servicio]) {
      showFeedback('Elige el servicio que necesitas.', 'error');
      return;
    }
    if (!franjaInput || !FRANJAS[franjaInput.value]) {
      showFeedback('Elige un horario.', 'error');
      return;
    }

    const payload = { servicio, tipo, franja: franjaInput.value, notas: notas || null };

    if (tipo === 'dias_sueltos') {
      if (seleccion.size === 0) {
        showFeedback('Marca al menos un día en el calendario.', 'error');
        return;
      }
      payload.fechas = Array.from(seleccion).sort();
      payload.dias_semana = [];
    } else {
      const dias = Array.from(form.querySelectorAll('input[name="agenda-dia"]:checked'))
        .map(c => parseInt(c.value, 10))
        .filter(n => n >= 1 && n <= 7)
        .sort((a, b) => a - b);
      if (dias.length === 0) {
        showFeedback('Marca al menos un día de la semana.', 'error');
        return;
      }
      const inicio = fechaInicio.value;
      if (!inicio) {
        showFeedback('Elige la fecha de inicio.', 'error');
        return;
      }
      if (inicio < toISO(rango().min)) {
        showFeedback('La fecha de inicio debe ser desde mañana.', 'error');
        return;
      }
      payload.fechas = [];
      payload.dias_semana = dias;
      payload.fecha_inicio = inicio;
    }

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Enviando...';
    try {
      const { error } = await sb.from('solicitudes_visita').insert(payload);
      if (error) throw error;
      prepararFormulario();
      showFeedback('Recibimos tu solicitud. Nos pondremos en contacto contigo para confirmarla.', 'success');
      cargarSolicitudes();
    } catch (err) {
      showFeedback('No pudimos enviar tu solicitud. Revisa los datos e intenta nuevamente.', 'error');
    }
    btn.disabled = false;
    btn.textContent = 'Enviar solicitud';
  });

  /* ─── Mis solicitudes ─── */
  function limpiarLista() {
    while (lista.firstChild) lista.removeChild(lista.firstChild);
  }

  function mensajeLista(texto) {
    limpiarLista();
    const p = document.createElement('p');
    p.className = 'agenda__empty';
    p.textContent = texto;
    lista.appendChild(p);
  }

  function formatoFecha(iso, conAnio) {
    const opts = { weekday: 'short', day: 'numeric', month: 'short' };
    if (conAnio) opts.year = 'numeric';
    return fromISO(iso).toLocaleDateString('es-CL', opts);
  }

  function detalleDias(s) {
    if (s.tipo === 'recurrente') {
      const dias = (s.dias_semana || []).map(n => DIAS_SEMANA[n] || String(n)).join(', ');
      const desde = s.fecha_inicio ? ', desde el ' + formatoFecha(s.fecha_inicio, true) : '';
      return 'Recurrente: ' + dias + desde;
    }
    const fechas = (s.fechas || []).slice().sort().map(f => formatoFecha(f, false)).join(' · ');
    return 'Días: ' + fechas;
  }

  function linea(etiqueta, valor) {
    const p = document.createElement('p');
    p.className = 'solicitud__line';
    const b = document.createElement('strong');
    b.textContent = etiqueta + ' ';
    p.appendChild(b);
    p.appendChild(document.createTextNode(valor));
    return p;
  }

  function renderSolicitudes(rows) {
    limpiarLista();
    if (!rows || rows.length === 0) {
      mensajeLista('Aún no tienes solicitudes.');
      return;
    }
    rows.forEach(s => {
      const card = document.createElement('article');
      card.className = 'solicitud';

      const head = document.createElement('div');
      head.className = 'solicitud__head';
      const title = document.createElement('h4');
      title.className = 'solicitud__title';
      title.textContent = SERVICIOS[s.servicio] || String(s.servicio || '');
      const estado = String(s.estado || 'pendiente');
      const badge = document.createElement('span');
      badge.className = 'estado estado--' + (ESTADOS[estado] ? estado : 'otro');
      badge.textContent = ESTADOS[estado] || estado;
      head.appendChild(title);
      head.appendChild(badge);
      card.appendChild(head);

      const detalle = detalleDias(s);
      const sep = detalle.indexOf(': ');
      card.appendChild(linea(detalle.slice(0, sep + 1), detalle.slice(sep + 2)));
      card.appendChild(linea('Horario:', FRANJAS[s.franja] || String(s.franja || '')));
      if (s.notas) card.appendChild(linea('Notas:', String(s.notas)));

      lista.appendChild(card);
    });
  }

  async function cargarSolicitudes() {
    if (!sb || !window.lhSession) return;
    mensajeLista('Cargando tus solicitudes...');
    try {
      const { data, error } = await sb
        .from('solicitudes_visita')
        .select('*')
        .order('creado_en', { ascending: false });
      if (error) throw error;
      renderSolicitudes(data);
    } catch (err) {
      mensajeLista('No pudimos cargar tus solicitudes. Recarga la página para intentarlo de nuevo.');
    }
  }

  /* ─── Sesión ─── */
  let usuarioActual = null;
  document.addEventListener('lh:auth', (e) => {
    const session = e.detail && e.detail.session;
    const uid = session && session.user ? session.user.id : null;
    if (uid === usuarioActual) return;
    usuarioActual = uid;
    hideFeedback();
    prepararFormulario();
    if (uid) {
      cargarSolicitudes();
    } else {
      limpiarLista();
    }
  });

  prepararFormulario();
})();
