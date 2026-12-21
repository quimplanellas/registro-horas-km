# Registro de horas y km

App web para técnicos de campo: apunta cada visita en tres toques (laboratorio, horas de viaje y horas en el laboratorio) y saca los kilómetros de tu propia lista de destinos. Exporta a Excel (.xlsx) por mes o por periodo.

**Abrir la app:** https://quimplanellas.github.io/registro-horas-km/

## Privacidad

- Los datos se guardan **solo en el navegador del dispositivo** (`localStorage`). No hay servidor, cuentas, cookies, analítica ni fuentes o scripts de terceros.
- La política de seguridad de contenido (`connect-src 'self'`) impide que la página envíe datos a otros dominios.
- Cada técnico escribe sus propios destinos: el código no incluye nombres de clientes ni de personas.
- Como los datos solo están en el dispositivo, la app ofrece **copia de seguridad** (.json) y recuperarla.
- No apuntes datos de pacientes ni de otras personas en las notas.

## Funciones

- Registro en tres toques, con fecha editable y "Deshacer".
- Historial por mes con totales; editar o borrar cualquier día.
- Lista de laboratorios con km de ida y vuelta.
- Exportación a .xlsx (fecha dd/mm/aaaa, fila de totales con fórmulas), generado en el propio navegador.
- Copia de seguridad y restauración sin duplicados.
- Importación de los CSV del registro anterior.
- Funciona sin conexión y se instala en la pantalla de inicio (Android: Chrome → Instalar aplicación; iPhone: Safari → Compartir → Añadir a pantalla de inicio).

## Estructura

| Archivo | Qué hace |
|---|---|
| `index.html` | Pantallas y paneles |
| `styles.css` | Estilos (claro y oscuro) |
| `app.js` | Lógica y almacenamiento local |
| `xlsx.js` | Generador mínimo de .xlsx sin dependencias |
| `sw.js` | Caché para usarla sin conexión |

Sin dependencias ni paso de compilación. Para probarla en local: `python3 -m http.server` y abrir `http://localhost:8000`.

Es una herramienta personal de apoyo; no sustituye al sistema oficial de registro de cada empresa.

## Licencia

MIT
