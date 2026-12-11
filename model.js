import { randomBytes, randomUUID } from 'node:crypto';

class Usuario {
  constructor(id, nombre) { this.id = id; this.nombre = nombre; }
  accionesPermitidas() { return []; }
}
class Estudiante extends Usuario {
  accionesPermitidas() { return ['reservar', 'cancelar']; }
}
class Encargado extends Usuario {
  accionesPermitidas() { return ['retirar', 'devolver']; }
}
class Administrador extends Usuario {
  accionesPermitidas() { return ['habilitar', 'agregarKit']; }
}
export const usuarios = {
  estudiante: new Estudiante('estudiante', 'Estudiante demo'),
  encargado: new Encargado('encargado', 'Encargado demo'),
  administrador: new Administrador('administrador', 'Administrador demo')
};

export const inicial = {
  kits: [
    { id: 'arduino', nombre: 'Kit Arduino', componentes: ['Placa Arduino', 'Protoboard', 'Cable USB', 'Juego de cables'], revision: false },
    { id: 'sensores', nombre: 'Kit de sensores', componentes: ['Sensor de temperatura', 'Sensor de luz', 'Cables de conexión'], revision: false },
    { id: 'medicion', nombre: 'Kit de medición', componentes: ['Multímetro', 'Punta roja', 'Punta negra'], revision: false }
  ],
  prestamos: []
};

function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

class Reservado {
  retirar(prestamo, datos) {
    const estrategia = estrategias[datos.metodo];
    exigir(estrategia?.validarRetiro(prestamo, datos), 'La verificación del retiro no es válida.');
    prestamo.metodo = datos.metodo;
    prestamo.estado = 'Entregado';
  }

  cancelar(prestamo) { prestamo.estado = 'Cancelado'; }
}
class Entregado {
  devolver(prestamo, datos, kit) {
    exigir(Array.isArray(datos.recibidos) && datos.recibidos.every(pieza => prestamo.componentes.includes(pieza)),
      'La lista de componentes recibidos no es válida.');
    prestamo.faltantes = prestamo.componentes.filter(pieza => !datos.recibidos.includes(pieza));
    prestamo.estado = 'Devuelto';
    if (prestamo.faltantes.length) kit.revision = true;
  }
}
const estados = new Map([
  ['Reservado', new Reservado()], ['Entregado', new Entregado()]
]);

class PorCodigo {
  validarRetiro(prestamo, datos) {
    const fechaEcuador = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Guayaquil' });
    return prestamo.fecha >= fechaEcuador && datos.codigo === prestamo.codigo;
  }
}
class PorIdentificacion {
  validarRetiro(_prestamo, datos) { return datos.identidadConfirmada === true; }
}
const estrategias = Object.assign(Object.create(null), {
  codigo: new PorCodigo(),
  identificacion: new PorIdentificacion()
});

export const turnos = ['08:00', '10:00', '14:00', '16:00'];

function registrar(prestamo, usuario, detalle) {
  prestamo.historial.push({ estado: prestamo.estado, usuario: usuario.nombre, fecha: new Date().toISOString(), detalle });
}

export function ejecutar(data, rol, accion, datos) {
  const usuario = Object.hasOwn(usuarios, rol) && usuarios[rol];
  exigir(usuario && usuario.accionesPermitidas().includes(accion), 'Este perfil no puede realizar la acción.');
  if (accion === 'agregarKit') {
    const nombre = typeof datos.nombre === 'string' ? datos.nombre.trim() : '';
    const componentes = Array.isArray(datos.componentes) ? [...new Set(datos.componentes)] : [];
    exigir(nombre && nombre.length <= 80 && componentes.length && componentes.length <= 20 &&
      componentes.every(pieza => typeof pieza === 'string' && pieza.trim() && pieza.length <= 80),
      'Escribe un nombre y hasta 20 componentes de máximo 80 caracteres.');
    data.kits.push({ id: randomUUID(), nombre, componentes, revision: false });
    return;
  }
  const prestamo = data.prestamos.find(item => item.id === datos.prestamoId);
  const kit = data.kits.find(item => item.id === (prestamo?.kitId ?? datos.kitId));
  exigir(kit, 'El kit no existe.');
  if (accion === 'habilitar') {
    exigir(kit.revision, 'El kit ya está disponible.');
    kit.revision = false;
    return;
  }
  if (accion === 'reservar') {
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Guayaquil' });
    const fecha = datos.fecha;
    exigir(typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
      Number.isFinite(Date.parse(fecha)) && new Date(fecha).toISOString().slice(0, 10) === fecha &&
      fecha >= hoy && turnos.includes(datos.hora), 'Selecciona una fecha válida y un turno disponible.');
    exigir(!kit.revision, 'El kit se encuentra en revisión.');
    exigir(!data.prestamos.some(item => item.kitId === kit.id && item.fecha === fecha &&
      item.hora === datos.hora && ['Reservado', 'Entregado'].includes(item.estado)), 'El turno ya está ocupado.');
    const nuevo = { id: randomUUID(), kitId: kit.id, estudianteId: usuario.id, fecha, hora: datos.hora,
      componentes: [...kit.componentes], codigo: randomBytes(3).toString('hex').toUpperCase(),
      estado: 'Reservado', faltantes: [], historial: [] };
    registrar(nuevo, usuario, 'Reserva creada');
    data.prestamos.unshift(nuevo);
    return;
  }
  exigir(prestamo, 'El préstamo no existe.');
  if (accion === 'cancelar') exigir(prestamo.estudianteId === usuario.id, 'El préstamo pertenece a otro estudiante.');
  if (accion === 'retirar') {
    exigir(!kit.revision, 'El kit está en revisión y no puede entregarse.');
    exigir(!data.prestamos.some(item => item.kitId === kit.id && item.estado === 'Entregado'), 'El kit todavía está prestado.');
  }
  const estado = estados.get(prestamo.estado);
  exigir(estado && typeof estado[accion] === 'function', 'El estado actual no permite esa acción.');
  estado[accion](prestamo, datos, kit);
  registrar(prestamo, usuario, accion === 'devolver' && prestamo.faltantes.length
    ? 'Piezas faltantes: ' + prestamo.faltantes.join(', ') : 'Operación registrada');
}
