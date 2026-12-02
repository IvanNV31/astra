# AST-004 · Verificación de acceso

Fecha: 2 de diciembre de 2026 (Panamá). Cliente oficial Supabase JS 2.120.0, Playwright 1.65.2 y pila local de Supabase con Auth/PostgREST reales.

## Resultados

| Comprobación | Resultado |
|---|---|
| `npm test` | 25 pruebas correctas: lógica de Auth/caché/configuración y regresión del wireframe |
| `npm run lint` | Correcto, sin advertencias |
| `npm run typecheck` / `npm run build` | Correctos |
| `npm run test:auth` | 16 recorridos correctos, ocho en escritorio y ocho en móvil |
| Supabase alojado `fwsbpmswvlgvqaccfisc` | Envío por Enter desde la app, respuesta HTTP 400 `invalid_credentials`, error en español, contraseña limpiada y UI privada bloqueada |

## Recorridos contra Supabase local real

1. Abrir `#perfil`/`#listas` sin sesión muestra acceso; el HTML inicial no incluye la UI privada ni hay botón para omitir el acceso.
2. Credenciales inválidas muestran error genérico en español y vacían el campo de contraseña.
3. Una cuenta válida entra, restaura sesión al recargar y se sincroniza en una segunda pestaña. El cierre en una pestaña bloquea ambas. Los tokens se guardan por el SDK; la contraseña no aparece en almacenamiento.
4. Un envío retrasado llega al proveedor real y muestra carga con formulario deshabilitado mientras está pendiente; no se sustituyen respuestas del proveedor.
5. La lista de ejemplo creada por Ana se conserva en su recarga y no aparece al entrar Bruno. Los diálogos anteriores se desmontan y la caché de Ana se elimina.
6. El cierre sin conexión elimina el acceso y la caché locales. Un inicio sin conexión informa del fallo y admite reintento al recuperar conectividad.
7. Revocar el refresh token en Auth local y adelantar el reloj del navegador devuelve la sesión vencida al formulario.
8. Tokens obtenidos de Auth autorizan una consulta PostgREST del perfil propio; una consulta anónima se rechaza y modificar el perfil de la segunda cuenta afecta cero filas.

Se utilizaron dos cuentas temporales creadas y eliminadas por el runner local. Los casos ejecutan Auth y PostgREST por HTTP, no respuestas simuladas. La caché de catálogo/listas del wireframe continúa siendo de ejemplo; no se presenta como persistencia real de esas funciones.

## Alcance de la comprobación alojada

La compilación usa la URL y clave publicable proporcionadas por Iván. Se verificó el rechazo real de un correo/contraseña sintéticos inválidos en su proyecto, sin crear cuentas allí. El acceso válido, recarga, cierre y renovación se comprobaron en Supabase local; no se afirma haber probado una cuenta válida del proyecto alojado ni el despliegue web final.

## Capturas inspeccionadas

Las capturas muestran la pila local y una cuenta temporal de QA. La pantalla de acceso incluye el estado de cierre sin conexión.

- [Acceso móvil](ast-004-login-mobile.png)
- [Acceso escritorio](ast-004-login-desktop.png)
- [Sesión móvil](ast-004-session-mobile.png)
- [Sesión escritorio](ast-004-session-desktop.png)

Los tamaños de escritorio y móvil se comprobaron sin desbordamiento horizontal en Inicio. Los campos usan etiquetas y autocompletado de cuenta, el envío admite teclado y las preferencias de reducción de movimiento conservan su regla CSS.
