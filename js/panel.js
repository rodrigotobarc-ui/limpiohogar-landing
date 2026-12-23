/**
 * LimpioHogar - Panel de solicitudes de visita (equipo)
 * Solo se muestra a usuarios con app_metadata.role = "admin".
 * La seguridad real la aplica la base de datos (RLS).
 * Los datos se muestran siempre con textContent (nunca innerHTML).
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
  const TIPOS = { dias_sueltos: 'Días sueltos', recurrente: 'Servicio recurrente' };
  const DIAS_SEMANA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  // Acciones posibles según el estado actual
  const ACCIONES = {
    pendiente: [
      { estado: 'confirmada', texto: 'Confirmar', pregunta: '¿Confirmar esta solicitud?', clase: 'btn--accent', listo: 'Solicitud confirmada.' },
      { estado: 'rechazada', texto: 'Rechazar', pregunta: '¿Rechazar esta solicitud?', clase: 'panel-btn--danger', listo: 'Solicitud rechazada.' }
    ],
    confirmada: [
      { estado: 'cancelada', texto: 'Cancelar', pregunta: '¿Cancelar esta solicitud confirmada?', clase: 'panel-btn--danger', listo: 'Solicitud cancelada.' }
    ]
  };

  const vistas = {
    loading: document.getElementById('panel-loading'),
    login: document.getElementById('panel-login'),
    denied: document.getElementById('panel-denied'),
    app: document.getElementById('panel-app')
  };
  const btnRefresh = document.getElementById('panel-refresh');
  const lista = document.getElementById('panel-lista');
  const feedback = document.getElementById('panel-feedback');

  let solicitudes = [];
  let perfiles = {};
  let filtro = 'pendiente';
  let usuarioActual = undefined;

  /* ─── Vistas ─── */
  function mostrar(nombre) {
    Object.keys(vistas).forEach(k => { vistas[k].hidden = k !== nombre; });
    btnRefresh.hidden = nombre !== 'app';
  }

  function showFeedback(text, type) {
    feedback.textContent = text;
    feedback.className = 'form-feedback form-feedback--' + type;
    feedback.style.display = 'block';
  }
  function hideFeedback() {
    feedback.textContent = '';
    feedback.style.display = 'none';
  }

  function vaciar(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function esAdmin(session) {
    return !!(session && session.user && session.user.app_metadata && session.user.app_metadata.role === 'admin');
  }

  /* ─── Formatos ─── */
  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function fechaCorta(iso) {
    const p = String(iso).split('-');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : String(iso);
  }

  function fechaHora(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function telefonoInternacional(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('56')) return d;
    if (d.length === 9 && d.startsWith('9')) return '56' + d;
    if (d.length === 8) return '569' + d;
    return d;
  }

  /* ─── Elementos ─── */
  function el(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
  }

  function fila(etiqueta, valor) {
    const p = el('p', 'pcard__line');
    p.appendChild(el('strong', null, etiqueta + ' '));
    if (valor instanceof Node) p.appendChild(valor);
    else p.appendChild(document.createTextNode(valor || '—'));
    return p;
  }

  function telefonoNodo(tel) {
    const frag = document.createDocumentFragment();
    const intl = telefonoInternacional(tel);
    if (!tel || !intl) {
      frag.appendChild(document.createTextNode('—'));
      return frag;
    }
    const aTel = el('a', 'pcard__link', String(tel));
    aTel.href = 'tel:+' + intl;
    frag.appendChild(aTel);
    frag.appendChild(document.createTextNode(' · '));
    const aWa = el('a', 'pcard__link pcard__link--wa', 'WhatsApp');
    aWa.href = 'https://wa.me/' + intl;
    aWa.target = '_blank';
    aWa.rel = 'noopener noreferrer';
    frag.appendChild(aWa);
    return frag;
  }

  /* ─── Render ─── */
  function actualizarContadores() {
    const c = { pendiente: 0, confirmada: 0, rechazada: 0, cancelada: 0, todas: solicitudes.length };
    solicitudes.forEach(s => { if (c[s.estado] !== undefined) c[s.estado] += 1; });
    document.querySelectorAll('[data-count]').forEach(span => {
      span.textContent = String(c[span.getAttribute('data-count')] || 0);
    });
  }

  function tarjeta(s) {
    const perfil = perfiles[s.cliente_id] || {};
    const card = el('article', 'pcard');

    const head = el('div', 'pcard__head');
    const titulo = el('div');
    titulo.appendChild(el('h3', 'pcard__title', SERVICIOS[s.servicio] || String(s.servicio || '')));
    titulo.appendChild(el('p', 'pcard__date', 'Creada el ' + fechaHora(s.creado_en)));
    head.appendChild(titulo);
    const estado = String(s.estado || 'pendiente');
    head.appendChild(el('span', 'estado estado--' + (ESTADOS[estado] ? estado : 'otro'), ESTADOS[estado] || estado));
    card.appendChild(head);

    const cliente = el('div', 'pcard__section');
    cliente.appendChild(fila('Cliente:', perfil.nombre || 'Sin datos del perfil'));
    cliente.appendChild(fila('Teléfono:', telefonoNodo(perfil.telefono)));
    const dir = [perfil.direccion, perfil.comuna].filter(Boolean).join(', ');
    cliente.appendChild(fila('Dirección:', dir));
    cliente.appendChild(fila('Qué necesita:', perfil.que_necesita));
    card.appendChild(cliente);

    const visita = el('div', 'pcard__section');
    visita.appendChild(fila('Tipo:', TIPOS[s.tipo] || String(s.tipo || '')));
    if (s.tipo === 'recurrente') {
      const dias = (s.dias_semana || []).slice().sort((a, b) => a - b).map(n => DIAS_SEMANA[n] || String(n)).join(', ');
      visita.appendChild(fila('Días:', dias));
      visita.appendChild(fila('Desde:', s.fecha_inicio ? fechaCorta(s.fecha_inicio) : ''));
    } else {
      const fechas = (s.fechas || []).slice().sort().map(fechaCorta).join(', ');
      visita.appendChild(fila('Fechas:', fechas));
    }
    visita.appendChild(fila('Horario:', FRANJAS[s.franja] || String(s.franja || '')));
    visita.appendChild(fila('Notas:', s.notas ? String(s.notas) : ''));
    card.appendChild(visita);

    const acciones = ACCIONES[estado] || [];
    if (acciones.length) {
      const barra = el('div', 'pcard__actions');
      const confirmBox = el('div', 'pcard__confirm');
      confirmBox.hidden = true;

      acciones.forEach(a => {
        const b = el('button', 'btn ' + a.clase + ' panel-btn', a.texto);
        b.type = 'button';
        b.addEventListener('click', () => pedirConfirmacion(s, a, barra, confirmBox));
        barra.appendChild(b);
      });

      card.appendChild(barra);
      card.appendChild(confirmBox);
    }
    return card;
  }

  function pedirConfirmacion(s, accion, barra, box) {
    vaciar(box);
    box.appendChild(el('p', 'pcard__confirm-text', accion.pregunta));
    const botones = el('div', 'pcard__confirm-buttons');
    const si = el('button', 'btn ' + accion.clase + ' panel-btn', 'Sí, ' + accion.texto.toLowerCase());
    si.type = 'button';
    const no = el('button', 'btn btn--outline panel-btn', 'Volver');
    no.type = 'button';
    botones.appendChild(si);
    botones.appendChild(no);
    box.appendChild(botones);
    barra.hidden = true;
    box.hidden = false;

    no.addEventListener('click', () => {
      box.hidden = true;
      barra.hidden = false;
    });
    si.addEventListener('click', async () => {
      si.disabled = true;
      no.disabled = true;
      si.textContent = 'Guardando...';
      const ok = await cambiarEstado(s, accion.estado);
      if (ok) {
        showFeedback(accion.listo, 'success');
        render();
      } else {
        box.hidden = true;
        barra.hidden = false;
      }
    });
  }

  async function cambiarEstado(s, nuevoEstado) {
    hideFeedback();
    try {
      const { data, error } = await sb
        .from('solicitudes_visita')
        .update({ estado: nuevoEstado })
        .eq('id', s.id)
        .select();
      if (error) throw error;
      if (!data || data.length === 0) {
        showFeedback('No se pudo cambiar el estado: no tienes permiso o la solicitud ya no existe. Toca "Actualizar" e intenta de nuevo.', 'error');
        return false;
      }
      Object.assign(s, data[0]);
      return true;
    } catch (err) {
      showFeedback('No se pudo cambiar el estado de la solicitud. Revisa tu conexión e intenta nuevamente.', 'error');
      return false;
    }
  }

  function render() {
    actualizarContadores();
    document.querySelectorAll('[data-filtro]').forEach(b => {
      const activo = b.getAttribute('data-filtro') === filtro;
      b.classList.toggle('is-active', activo);
      b.setAttribute('aria-selected', activo ? 'true' : 'false');
    });

    vaciar(lista);
    const visibles = filtro === 'todas' ? solicitudes : solicitudes.filter(s => s.estado === filtro);
    if (visibles.length === 0) {
      lista.appendChild(el('p', 'panel__empty', 'No hay solicitudes en esta categoría.'));
      return;
    }
    visibles.forEach(s => lista.appendChild(tarjeta(s)));
  }

  /* ─── Datos ─── */
  async function cargar() {
    hideFeedback();
    btnRefresh.disabled = true;
    vaciar(lista);
    lista.appendChild(el('p', 'panel__empty', 'Cargando solicitudes...'));
    try {
      const { data, error } = await sb
        .from('solicitudes_visita')
        .select('*')
        .order('creado_en', { ascending: false });
      if (error) throw error;
      solicitudes = data || [];

      perfiles = {};
      const ids = Array.from(new Set(solicitudes.map(s => s.cliente_id).filter(Boolean)));
      if (ids.length) {
        const res = await sb
          .from('perfiles_cliente')
          .select('id, nombre, telefono, direccion, comuna, que_necesita')
          .in('id', ids);
        if (res.error) {
          showFeedback('Se cargaron las solicitudes, pero no los datos de los clientes. Toca "Actualizar" para reintentar.', 'error');
        } else {
          (res.data || []).forEach(p => { perfiles[p.id] = p; });
        }
      }
      render();
    } catch (err) {
      solicitudes = [];
      vaciar(lista);
      actualizarContadores();
      showFeedback('No pudimos cargar las solicitudes. Toca "Actualizar" para intentarlo de nuevo.', 'error');
    }
    btnRefresh.disabled = false;
  }

  document.querySelectorAll('[data-filtro]').forEach(b => {
    b.addEventListener('click', () => {
      filtro = b.getAttribute('data-filtro');
      hideFeedback();
      render();
    });
  });

  btnRefresh.addEventListener('click', cargar);

  /* ─── Sesión ─── */
  if (!sb) {
    mostrar('login');
    return;
  }

  sb.auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      const uid = session && session.user ? session.user.id : null;
      const admin = esAdmin(session);
      const clave = uid ? uid + (admin ? ':admin' : ':user') : null;
      if (clave === usuarioActual) return;
      usuarioActual = clave;

      if (!session) {
        solicitudes = [];
        perfiles = {};
        vaciar(lista);
        mostrar('login');
      } else if (!admin) {
        solicitudes = [];
        perfiles = {};
        vaciar(lista);
        mostrar('denied');
      } else {
        mostrar('app');
        cargar();
      }
    }, 0);
  });
})();
