const rol = document.querySelector('#rol');
const panel = document.querySelector('#panel');
const aviso = document.querySelector('#aviso');
const storage = document.querySelector('#storage');
const navegacion = [...document.querySelectorAll('[data-view]')];
const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' }).format(new Date());
const fechaHora = new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Guayaquil' });
let vista = 'catalogo';
let datos;
let lectura = 0;
let guardando = false;
const entidades = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
const esc = valor => String(valor).replace(/[&<>"']/g, signo => entidades[signo]);

function informar(texto, error = false) {
  aviso.hidden = !texto;
  aviso.textContent = texto;
  aviso.classList.toggle('error', error);
}
async function api(opciones = {}) {
  const respuesta = await fetch('/api?rol=' + encodeURIComponent(rol.value), opciones);
  const resultado = await respuesta.json();
  if (!respuesta.ok) throw new Error(resultado.error);
  return resultado;
}
async function cargar() {
  const actual = ++lectura;
  panel.setAttribute('aria-busy', 'true');
  try {
    const resultado = await api();
    if (actual !== lectura) return;
    datos = resultado;
    storage.textContent = 'Almacenamiento: ' + datos.almacenamiento;
    mostrar();
  } finally {
    if (actual === lectura) panel.setAttribute('aria-busy', 'false');
  }
}
const lista = items => '<ul>' + items.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>';
const turno = hora => '<option>' + esc(hora) + '</option>';
const formulario = (accion, id, contenido) =>
  '<form data-action="' + esc(accion) + '" data-id="' + esc(id) + '">' + contenido + '</form>';

function fichaKit(kit) {
  const prestar = formulario('reservar', kit.id,
    '<div class="fields"><label>Fecha<input type="date" name="fecha" required min="' + hoy +
    '" value="' + hoy + '"></label><label>Turno<select name="hora">' + datos.turnos.map(turno).join('') +
    '</select></label></div><button>Reservar turno</button>');
  const habilitar = formulario('habilitar', kit.id, '<button>Registrar reposición y habilitar</button>');
  const enPrestamo = datos.prestamos.some(p => p.kitId === kit.id && p.estado === 'Entregado');
  return '<article class="card"><span class="tag ' + (kit.revision ? 'warn' : '') + '">' +
    (kit.revision ? 'En revisión' : enPrestamo ? 'En préstamo' : 'Operativo') +
    '</span><h3>' + esc(kit.nombre) + '</h3><details open><summary>Componentes</summary>' + lista(kit.componentes) +
    '</details>' + (rol.value === 'estudiante' && !kit.revision ? prestar : '') +
    (rol.value === 'administrador' && kit.revision ? habilitar : '') + '</article>';
}

function controlesPrestamo(p) {
  if (p.estado === 'Reservado' && rol.value === 'estudiante') {
    return '<p>Código de retiro <strong>' + esc(p.codigo) + '</strong></p>' +
      formulario('cancelar', p.id, '<button>Cancelar reserva</button>');
  }
  if (p.estado === 'Reservado' && rol.value === 'encargado') {
    return formulario('retirar', p.id, '<label>Método de verificación <select name="metodo">' +
      '<option value="codigo">Código de reserva</option><option value="identificacion">Identificación institucional</option></select></label>' +
      '<label data-code>Código<input name="codigo" required maxlength="6" autocomplete="off"></label>' +
      '<label data-identity hidden><input type="checkbox" name="identidad"> Identidad institucional verificada</label>' +
      '<button>Registrar entrega</button>');
  }
  if (p.estado === 'Entregado' && rol.value === 'encargado') {
    return formulario('devolver', p.id, '<strong>Marca los componentes recibidos</strong>' +
      p.componentes.map(pieza => '<label><input type="checkbox" name="recibidos" checked value="' + esc(pieza) + '"> ' +
        esc(pieza) + '</label>').join('') + '<button>Registrar devolución</button>');
  }
  return '';
}

function mostrar() {
  navegacion.forEach(boton => boton.setAttribute('aria-current', String(boton.dataset.view === vista)));
  if (!datos) return;
  if (vista === 'catalogo') {
    const alta = rol.value === 'administrador' ? '<details class="card"><summary>Agregar kit</summary>' +
      formulario('agregarKit', '', '<label>Nombre<input name="nombre" maxlength="80" required></label>' +
        '<label>Componentes (uno por línea)<textarea name="componentes" rows="4" required></textarea></label><button>Guardar kit</button>') +
      '</details>' : '';
    panel.innerHTML = '<h2>Inventario</h2>' + alta + '<div class="grid">' + datos.kits.map(fichaKit).join('') + '</div>';
    return;
  }
  const fichas = datos.prestamos.map(p => {
    const kit = datos.kits.find(kit => kit.id === p.kitId);
    return '<article class="card"><div class="card-head"><h3>' + esc(kit?.nombre ?? 'Kit') +
      '</h3><span class="tag">' + esc(p.estado) + '</span></div><p>' + esc(p.fecha) + ' · ' + esc(p.hora) + '</p>' +
      (p.faltantes.length ? '<p><strong>Faltantes:</strong> ' + esc(p.faltantes.join(', ')) + '</p>' : '') +
      controlesPrestamo(p) + '<details><summary>Historial</summary>' + lista(p.historial.map(evento =>
        fechaHora.format(new Date(evento.fecha)) + ' · ' + evento.usuario + ' · ' + evento.estado + ' · ' + evento.detalle)) +
      '</details></article>';
  }).join('');
  panel.innerHTML = '<h2>Préstamos</h2>' + (fichas || '<p>Todavía no hay reservas registradas.</p>');
}
navegacion.forEach(boton => boton.addEventListener('click', () => {
  vista = boton.dataset.view;
  informar('');
  mostrar();
}));
rol.addEventListener('change', async () => {
  informar('');
  datos = null;
  vista = rol.value === 'encargado' ? 'prestamos' : 'catalogo';
  panel.textContent = 'Cargando datos…';
  await cargar().catch(error => informar(error.message, true));
});
panel.addEventListener('change', evento => {
  const campo = evento.target;
  if (campo.name !== 'metodo') return;
  const usarCodigo = campo.value === 'codigo';
  campo.form.querySelector('[data-code]').hidden = !usarCodigo;
  campo.form.querySelector('[data-identity]').hidden = usarCodigo;
  campo.form.elements.codigo.required = usarCodigo;
  campo.form.elements.identidad.required = !usarCodigo;
});
panel.addEventListener('submit', async evento => {
  evento.preventDefault();
  if (guardando) return;
  const form = evento.target;
  const campos = new FormData(form);
  const accion = form.dataset.action;
  const datos = Object.fromEntries(campos);
  if (accion === 'reservar' || accion === 'habilitar') datos.kitId = form.dataset.id;
  else datos.prestamoId = form.dataset.id;
  if (accion === 'retirar') {
    datos.codigo = datos.codigo.trim().toUpperCase();
    datos.identidadConfirmada = campos.has('identidad');
  }
  if (accion === 'devolver') datos.recibidos = campos.getAll('recibidos');
  if (accion === 'agregarKit') datos.componentes = datos.componentes.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  guardando = true;
  rol.disabled = true;
  if (evento.submitter) evento.submitter.disabled = true;
  try {
    await api({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rol:rol.value,accion,datos})});
    if (accion === 'reservar') vista = 'prestamos';
    await cargar();
    informar('Operación registrada.');
  } catch (error) { informar(error.message, true); }
  finally {
    rol.disabled = false;
    guardando = false;
    if (evento.submitter) evento.submitter.disabled = false;
  }
});
cargar().catch(error => informar(error.message, true));
