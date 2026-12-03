# Acceso y registro con Supabase · AST-004 / AST-005

La pantalla de acceso inicia sesión con correo y contraseña mediante `signInWithPassword`. La aplicación mantiene la exportación estática de Next.js: sirve el estado de comprobación inicial y monta las pantallas privadas después de verificar el usuario con `getUser` en Supabase Auth. Los datos del servidor están protegidos por RLS de AST-006.

## Configuración pública

Configurar estas dos variables al ejecutar/desplegar la aplicación:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://fwsbpmswvlgvqaccfisc.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=CLAVE_PUBLICABLE_DEL_PROYECTO
```

Se admiten los nombres `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` como alias de compilación. Solo esos dos valores se exportan explícitamente al navegador. La clave publicable forma parte del cliente por diseño; los permisos efectivos dependen de la sesión y RLS. Las claves `sb_secret_…` y los JWT con rol `service_role` se rechazan en la configuración pública antes de compilar. `SUPABASE_SECRET_KEY` y `SUPABASE_JWKS_URL` no se usan en este flujo.

Para esta implementación se creó un archivo local ignorado con la URL y la clave publicable suministradas por Iván. No se abrió un archivo de entorno existente; las claves privilegiadas quedan fuera de la configuración del cliente. Si falta configuración válida, la aplicación muestra acceso no disponible y mantiene bloqueadas las pantallas privadas.

Los valores `NEXT_PUBLIC_…` se fijan al compilar. Después de cambiarlos, reiniciar desarrollo o volver a ejecutar `npm run build`. Vercel y el dominio final se configuran en #53.

## Sesión y aislamiento

- El SDK guarda y renueva sus tokens de sesión; la contraseña solo se usa durante la petición de acceso y se limpia del formulario al terminar.
- `onAuthStateChange` sincroniza inicio, renovación y cierre entre pestañas. Las llamadas de comprobación se difieren fuera del callback para evitar el bloqueo de sesión del SDK.
- Antes de abrir la UI se consulta `getUser`. Una respuesta anterior a un cierre/cambio de cuenta no puede volver a abrirla. Si la identidad persistida no coincide con la respuesta del servidor, se rechaza.
- Al vencer la sesión se solicita su restauración/renovación. Un refresh rechazado conduce al formulario de acceso; un fallo de conexión bloquea la UI y permite reintentar.
- Cerrar sesión utiliza el alcance `local`: retira la sesión del navegador y solicita la revocación de su refresh token. Si la confirmación del servidor falla, el acceso local y la caché privada quedan retirados y se informa del resultado. Los access tokens de Supabase conservan su vigencia hasta expirar, según el comportamiento del proveedor.
- El estado de ejemplo del wireframe se separa por ID de usuario, conserva la recarga de esa cuenta y se elimina al salir/cambiar de cuenta. Se descarta la antigua caché compartida de la demo. Los diálogos, búsquedas y filtros se desmontan con la cuenta.
- Antes de activar una cuenta se lee su fila de `profiles` con la sesión verificada y RLS. El nombre/@usuario provienen de esa fila, incluso si los metadatos de Auth están desactualizados. Un perfil ausente o una consulta fallida mantienen bloqueada la UI y muestran un error específico con reintento y cierre de sesión (AST-030). No se confunden con credenciales inválidas ni se muestran errores SQL. La edición continúa en #31. Catálogo, notas y listas siguen siendo ejemplos hasta sus issues de datos reales.

Referencias oficiales: [verificar usuario](https://supabase.com/docs/reference/javascript/auth-getuser), [eventos de sesión](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [alcance del cierre y tokens](https://supabase.com/docs/reference/javascript/auth-signout).

## Ejecutar las pruebas reales

```sh
npm run db:stop
npm run auth:start
npx playwright install chromium
npm run test:auth
```

`auth:start` inicia Auth, Kong, PostgREST, correo local y Postgres. `test:auth` exige que el destino devuelto por el CLI sea local, crea tres cuentas temporales con el administrador **local**, compila con la configuración pública local y ejecuta Playwright en móvil y escritorio. Los registros de prueba usan un prefijo aleatorio exclusivo de la ejecución; al terminar se eliminan esos usuarios y las tres cuentas iniciales, también si falla una prueba. Las peticiones de limpieza se reintentan ante fallos transitorios. No usa claves privilegiadas del proyecto alojado. Para ejecutar únicamente perfil: `npm run test:auth -- tests/auth/profile.spec.ts`.

La compilación de E2E apunta a Supabase local. Para volver a la configuración pública de desarrollo/alojada, ejecutar después `npm run build` o `npm run dev`. `npm test` cubre la lógica de sesión/caché; CI ejecuta además las pruebas HTTP reales. Resultados y capturas: `docs/qa/ast-004-auth.md`.

## Registro y confirmación · AST-005

`#registro` solicita nombre, @usuario, correo y contraseña de 8–128 caracteres. El handle se normaliza a minúsculas y admite 3–20 letras ASCII, números o guiones bajos. Se valida antes de enviar y las restricciones de Postgres siguen vigentes al saltarse el cliente.

La migración `20261203000100_signup_username.sql` añade `username_available(candidate)`: devuelve únicamente un booleano. El wrapper público es `security invoker`; la consulta privilegiada permanece en `private` con `search_path` vacío y permisos limitados a esa función. No habilita lectura anónima de perfiles, correos ni IDs. Es una comprobación pública de existencia de handles, no un directorio ni una reserva. La unicidad de `profiles` y el trigger atómico de AST-006 deciden cualquier carrera. Si Auth devuelve un fallo de base, se vuelve a consultar la disponibilidad antes de presentar un conflicto específico.

`signUp` envía username/display_name como metadatos y solicita volver a la raíz del origen actual. Con confirmación activada, el usuario permanece fuera de la UI privada y ve una indicación de revisar su correo, con opción de reenviar. Se respetan los límites y errores del proveedor. Un correo que Supabase oculte como registro aparentemente correcto recibe un mensaje condicional; si el proveedor devuelve conflicto explícito, se ofrece iniciar sesión. No se interpreta una respuesta sin sesión como cuenta nueva confirmada.

La exportación estática utiliza el [flujo implícito oficial](https://supabase.com/docs/guides/auth/sessions/implicit-flow): el SDK procesa la sesión del enlace, retira sus tokens del fragmento y se verifican `getUser` y el perfil antes de abrir la app. Un enlace rechazado/reutilizado muestra un aviso en español y retira los parámetros de error de la URL. El flujo también admite que `signUp` entregue sesión inmediata cuando el proveedor tenga desactivada la confirmación; esa configuración alternativa no se ha probado contra un servidor.

En Supabase → Authentication → URL Configuration deben autorizarse los orígenes exactos usados por Astra (`http://127.0.0.1:3000/`, `http://localhost:3000/` y/o `http://127.0.0.1:4173/`). El entorno E2E local autoriza `http://127.0.0.1:4174/`. El dominio publicado se añade en #53. No desactivar confirmación para evitar configurar redirects. Mantener la plantilla estándar que utiliza `ConfirmationURL`; no hace falta modificarla para esta SPA. Referencia: [registro y sesión devuelta](https://supabase.com/docs/reference/javascript/auth-signup).

La migración nueva y las tres URL locales de retorno quedaron aplicadas al proyecto alojado el 3 de diciembre de 2026, con autorización de Iván. Se verificaron por HTTP anónimo la disponibilidad de un handle válido, el rechazo de valores inválidos/nulos y la prohibición de leer perfiles. Los recorridos completos de creación/confirmación siguen correspondiendo a Supabase local: [QA de AST-005](qa/ast-005-registro.md).

**Configuración actual del correo alojado:** Iván configuró y guardó Gmail SMTP con nombre remitente Astra y puerto 465. Se recargó el panel y se verificaron SMTP activado, remitente/usuario coincidentes y credencial almacenada sin leer su valor. Después del registro manual se observó su sesión autenticada y el perfil propio en la aplicación. La recepción en el buzón y la entrega a destinatarios externos no se inspeccionaron de forma independiente. Antes de esta configuración, SMTP propio estaba desactivado. El [servicio predeterminado de Supabase](https://supabase.com/docs/guides/auth/auth-smtp) entrega únicamente a miembros del equipo y tiene límites de prueba. La confirmación de correo se conserva activada. Gmail tiene límites propios de envío y el panel advierte que es un servicio personal, con posibles limitaciones de entregabilidad. Se revisó el AstraDB anterior sin modificarlo: también tiene SMTP propio desactivado y ningún hook configurado; no había un servicio de correo externo que reutilizar. La UI traduce `email_address_not_authorized` como imposibilidad de enviar la confirmación, sin presentar ese límite como un fallo de conexión ni exponer detalles de infraestructura.
