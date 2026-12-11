# KitLab ULEAM

Aplicación web de demostración para gestionar el inventario, las reservas por turno y los préstamos de kits de laboratorio.

## Ejecutar en Windows

1. Extrae el ZIP.
2. Abre la carpeta KitLab en Visual Studio Code.
3. En la terminal, ejecuta `npm start` o `node server.js`. Se requiere Node.js 20 o posterior. El modo local funciona sin instalar dependencias.
4. Abre http://localhost:3000. Deja la terminal abierta durante la demostración.

El servidor escucha en el equipo local y guarda las operaciones en `data/kitlab.json`. Si el puerto está ocupado, usa `$env:PORT="3001"; npm start` en PowerShell y abre http://localhost:3001.

## Demostración

1. Como **Estudiante**, elige Kit Arduino, fecha y turno. Guarda la reserva y copia el código que aparece en Préstamos.
2. Vuelve a Inventario y prueba reservar el mismo kit en el mismo turno. El sistema rechaza la segunda reserva.
3. Cambia a **Encargado** y registra la entrega con el código. También puedes simular una validación por identificación institucional.
4. En la devolución, desmarca **Cable USB** y guarda. El préstamo conserva el faltante en su historial y el kit pasa a revisión.
5. Cambia a **Administrador**, registra la reposición y comprueba que el kit vuelve a estar operativo.

El selector cambia entre perfiles simulados. Para un despliegue institucional se requiere autenticación real y asignación de roles autenticados. Usa datos ficticios.

## Código

- `model.js` contiene los usuarios y las reglas. Las subclases implementan `accionesPermitidas()`, los estados implementan sus transiciones y cada estrategia implementa `validarRetiro()`.
- `server.js` sirve la web y serializa las escrituras locales para evitar que dos solicitudes ocupen el mismo turno.
- `public/` contiene la interfaz en HTML, CSS y JavaScript.

## Firestore opcional

Con un proyecto de Firebase preparado y acceso desde Firebase Admin, instala la dependencia con `npm install`, configura las credenciales de aplicación (o un emulador mediante `FIRESTORE_EMULATOR_HOST`) y define `KITLAB_FIRESTORE_PROJECT` con el ID del proyecto antes de iniciar. El modo Firestore guarda el estado de la demo en `kitlab/demostracion` con transacciones. El documento único es una simplificación del modelo de colecciones planteado en las diapositivas. El modo local y Firestore usan conjuntos de datos separados.

## Desplegar en Render

Sube el contenido de esta carpeta a la raíz de un repositorio en GitHub. En Render crea un Blueprint conectado a ese repositorio para aplicar `render.yaml`. También puedes crear un Web Service con entorno Node, Build Command `npm install`, Start Command `node server.js` y el plan Free.

En el plan Free los datos del archivo local pueden perderse al reiniciar o desplegar. Para conservar registros entre reinicios, configura Firestore con credenciales administradas fuera del repositorio. La URL del servicio sirve para una demostración con datos ficticios.
