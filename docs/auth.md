# Acceso con Supabase · AST-004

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
- El nombre/@usuario de este corte proviene de la identidad autenticada; su edición está pendiente de las integraciones de perfil. El catálogo, las notas y las listas siguen siendo ejemplos hasta sus issues de datos reales.

Referencias oficiales: [verificar usuario](https://supabase.com/docs/reference/javascript/auth-getuser), [eventos de sesión](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [alcance del cierre y tokens](https://supabase.com/docs/reference/javascript/auth-signout).

## Ejecutar las pruebas reales

```sh
npm run db:stop
npm run auth:start
npx playwright install chromium
npm run test:auth
```

`auth:start` inicia Auth, Kong, PostgREST, correo local y Postgres. `test:auth` exige que el destino devuelto por el CLI sea local, crea dos cuentas temporales con el administrador **local**, compila con la configuración pública local y ejecuta Playwright en móvil y escritorio. Al terminar elimina únicamente esas cuentas. No usa claves privilegiadas del proyecto alojado.

La compilación de E2E apunta a Supabase local. Para volver a la configuración pública de desarrollo/alojada, ejecutar después `npm run build` o `npm run dev`. `npm test` cubre la lógica de sesión/caché; CI ejecuta además las pruebas HTTP reales. Resultados y capturas: `docs/qa/ast-004-auth.md`.

Registro, confirmación de correo y creación de perfil desde la UI se implementan en #5. Este issue permite acceder a cuentas existentes; el acceso simulado y el botón para saltar la autenticación se retiraron.
