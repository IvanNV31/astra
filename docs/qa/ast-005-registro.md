# AST-005 · Registro, confirmación y perfil

Fecha: 3 de diciembre de 2026, Panamá. Rama `5-supabase-registro`, sobre AST-004 (#63), que depende de AST-006 (#62). Ningún PR integrado por el agente.

## Validación ejecutada

| Comprobación | Resultado local |
|---|---|
| `npm test` | 29 pruebas correctas, incluidas validación de registro y perfil pendiente/fallido frente a cierre/reintento |
| `npm run lint` | Correcto, sin advertencias |
| `npm run typecheck` y build de E2E | Correctos |
| `npm run db:reset` / `db:types` | Tres migraciones reconstruidas desde cero; tipos generados |
| `npm run db:lint` | Sin errores ni advertencias SQL |
| `npm run db:test` | 104 aserciones correctas: 94 existentes y 10 de disponibilidad/permisos |
| `npm run test:auth` | 26 recorridos correctos: 13 escritorio y 13 móvil, Auth/PostgREST/correo locales reales |

## Recorridos añadidos

1. Registro desde teclado con @usuario en mayúsculas: normalización, progreso deshabilitado durante petición real, perfil asociado y ausencia de sesión mientras el correo está pendiente. Se abre el enlace realmente enviado a Mailpit y el SDK completa la sesión. La prueba cambia el nombre de la fila mediante administrador local antes de confirmar: la UI muestra ese nombre actualizado, no el metadato de Auth. Recargar mantiene el perfil real. Cerrar sesión y reutilizar el enlace provoca rechazo del proveedor y aviso traducido con URL limpia.
2. @usuario ocupado: conflicto en español, contraseña borrada y ninguna cuenta creada. Un registro directo que omite la comprobación del cliente tampoco puede crear usuarios huérfanos con handle duplicado o inválido. Validación nativa impide campos inválidos.
3. Sin conexión: conserva nombre/@usuario/correo, limpia contraseña, informa del error y admite reintento al volver la red. Se corrigió el desmontaje del borrador que producía la comprobación automática de sesión al recuperar conexión.
4. Dos peticiones HTTP concurrentes de registro con el mismo handle: exactamente una tiene éxito; hay una cuenta Auth y un perfil, ambos asociados.
5. Correo existente: la configuración local devuelve conflicto explícito; se muestra sin detalle interno y no aparece otro perfil. El cliente también contempla la respuesta opaca sin sesión que Supabase puede devolver con otras configuraciones; no se probó esa configuración alternativa ni la sesión inmediata con confirmación desactivada.

Los ocho casos de AST-004 por dispositivo siguen pasando, incluidos expiración/revocación, aislamiento entre cuentas, múltiples pestañas y cierre sin conexión. Las cuentas de esta ejecución se eliminan mediante un prefijo aleatorio exclusivo y los IDs de las dos cuentas iniciales, incluso al fallar pruebas. No se sustituyen respuestas de Auth/PostgREST; el retraso de carga solo difiere el envío al proveedor real.

## Permisos y límites

`username_available` expone solo un booleano sobre un handle válido, sin correo, UUID ni otros atributos. El wrapper público es invoker y el helper definer tiene `search_path` vacío en `private`. El rol anónimo conserva prohibida la lectura de `profiles` y la ejecución de los helpers anteriores. La comprobación no reserva un nombre: manda la restricción única de la transacción Auth/perfil.

El reenvío está conectado a `auth.resend` y muestra los errores/límites del proveedor, pero no se ha probado el reenvío exitoso de un segundo correo. Las capturas inspeccionadas y los recorridos completos corresponden a Supabase local. La migración adicional y los redirects del proyecto alojado siguen pendientes de aplicación; no se crearon cuentas allí ni se usaron claves privilegiadas alojadas. Configuración exacta: [Acceso y registro](../auth.md).

Nombre/@usuario se leen de datos reales. Edición del perfil (#30), recuperación de contraseña (#7), catálogo, notas y listas reales conservan sus issues. Las estadísticas y contenidos del wireframe siguen siendo ejemplos.

## Capturas

| Superficie | Escritorio | Móvil |
|---|---|---|
| Formulario | [Registro](ast-005-registration-desktop.png) | [Registro](ast-005-registration-mobile.png) |
| Confirmación pendiente | [Correo](ast-005-confirmation-desktop.png) | [Correo](ast-005-confirmation-mobile.png) |
| Identidad desde profiles | [Perfil](ast-005-profile-desktop.png) | [Perfil](ast-005-profile-mobile.png) |
