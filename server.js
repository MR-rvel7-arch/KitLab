import http from 'node:http';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { ejecutar, inicial, turnos, usuarios } from './model.js';

const dir = new URL('./data/', import.meta.url);
const archivo = new URL('kitlab.json', dir);
let firestore;
if (process.env.KITLAB_FIRESTORE_PROJECT) {
  const { initializeApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  firestore = getFirestore(initializeApp({projectId: process.env.KITLAB_FIRESTORE_PROJECT}))
    .collection('kitlab').doc('demostracion');
}

async function leerLocal() {
  try { return JSON.parse(await readFile(archivo, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return structuredClone(inicial); }
}
async function leer() {
  return firestore ? (await firestore.get()).data() ?? structuredClone(inicial) : leerLocal();
}
let cola = Promise.resolve();
function modificar(rol, accion, datos) {
  if (firestore) return firestore.firestore.runTransaction(async tx => {
    const data = (await tx.get(firestore)).data() ?? structuredClone(inicial);
    ejecutar(data, rol, accion, datos);
    tx.set(firestore, data);
  });
  const tarea = cola.then(async () => {
    const data = await leerLocal();
    ejecutar(data, rol, accion, datos);
    await mkdir(dir, {recursive: true});
    const temporal = new URL('kitlab.tmp', dir);
    await writeFile(temporal, JSON.stringify(data, null, 2));
    await rename(temporal, archivo);
  });
  cola = tarea.catch(() => {});
  return tarea;
}

const archivos = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/kit.jpg': ['kit.jpg', 'image/jpeg']
};
function json(res, status, valor) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(valor));
}
const server = http.createServer(async (req, res) => {
  const {pathname, searchParams} = new URL(req.url, 'http://localhost');
  try {
    if (pathname === '/api' && req.method === 'GET') {
      const rol = searchParams.get('rol');
      if (!Object.hasOwn(usuarios, rol)) return json(res, 400, {error: 'Perfil inválido.'});
      const data = await leer();
      const prestamos = (rol === 'estudiante' ? data.prestamos.filter(p => p.estudianteId === usuarios[rol].id)
        : data.prestamos).map(({codigo, ...resto}) => rol === 'estudiante' ? {...resto, codigo} : resto);
      return json(res, 200, {kits: data.kits, prestamos, turnos, almacenamiento: firestore ? 'Firestore' : 'Local'});
    }
    if (pathname === '/api' && req.method === 'POST') {
      let cuerpo = '';
      for await (const trozo of req) {
        cuerpo += trozo;
        if (cuerpo.length > 16000) return json(res, 413, {error: 'Solicitud demasiado grande.'});
      }
      const {rol, accion, datos} = JSON.parse(cuerpo);
      if (!datos || typeof datos !== 'object') return json(res, 400, {error: 'Datos inválidos.'});
      await modificar(rol, accion, datos);
      return json(res, 200, {ok: true});
    }
    if (req.method === 'GET' && Object.hasOwn(archivos, pathname)) {
      const [archivo, tipo] = archivos[pathname];
      const contenido = await readFile(new URL('./public/' + archivo, import.meta.url));
      res.writeHead(200, {'Content-Type': tipo.startsWith('image/') ? tipo : tipo + '; charset=utf-8'});
      return res.end(contenido);
    }
    return json(res, 404, {error: 'Página no encontrada.'});
  } catch (error) {
    if (req.method === 'POST' && !error.code) return json(res, 400, {error: error.message});
    console.error(error);
    return json(res, 500, {error: 'El servidor no pudo completar la operación.'});
  }
});
const port = Number(process.env.PORT || 3000);
const host = process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1';
server.listen(port, host, () => console.log('KitLab disponible en el puerto ' + port));
