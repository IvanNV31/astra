# Acceso, registro y confirmación · AST-004/005/054

Astra usa Supabase Auth con correo/contraseña. Antes de abrir pantallas privadas verifica `getUser` y la fila propia de `profiles` bajo RLS. Perfil ausente o fallido mantiene el acceso cerrado y ofrece reintentar/salir.

## Variables públicas

`NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` se incorporan al compilar. Se admiten `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` como alias de compilación; el comando de publicación exige los nombres `NEXT_PUBLIC_`. Esos valores y la clave VAPID pública de notificaciones son configuración exportable; los secretos siguen en servidor.

La clave publicable está destinada al cliente. Las claves secretas y los JWT con rol `service_role` se rechazan antes del build. Los secretos de proveedores y administración permanecen en backend. Configuración incompleta mantiene la app bloqueada.

## Registro por código

Petición de Iván del 12 de diciembre de 2026, trabajada en [AST-054](https://github.com/IvanNV31/astra/issues/54).

1. Crear cuenta con nombre, @usuario, correo y contraseña de 8–128 caracteres. El handle se normaliza, se comprueba su disponibilidad y la unicidad de Postgres decide las carreras.
2. Si Auth requiere confirmación, abrir `#confirmar-correo` con el correo precargado y limpiar la contraseña. El mensaje de envío es condicional para conservar la privacidad ante respuestas que oculten cuentas existentes.
3. Introducir el código numérico de **ocho dígitos**. Se conservan ceros iniciales; se admiten espacios/guion al pegar. La entrada utiliza `autocomplete="one-time-code"` y teclado numérico.
4. `auth.verifyOtp({ email, token, type: "email" })` solicita la verificación real a Supabase. El SDK recibe la sesión; el controlador todavía verifica usuario/perfil antes de montar datos privados.
5. Un código incorrecto, consumido o caducado conserva el acceso cerrado. Los errores de transporte y límites se presentan sin detalles privados del proveedor.
6. `auth.resend({ type: "signup", email })` solicita otra confirmación. La UI impide repetir el envío durante 60 segundos después del registro/reenvío; los límites de Auth siguen vigentes en servidor.

La pantalla también se abre desde «Tengo un código de confirmación» en el acceso. Permite introducir el correo al confirmar desde otro navegador o después de recargar, sin crear otra cuenta. El código vive solo en el formulario y se limpia después del intento; no se guarda en localStorage/sessionStorage. La contraseña habitual sigue utilizándose para los accesos posteriores.

Los enlaces emitidos antes del cambio conservan el manejo del SDK y de errores de URL. La plantilla nueva no incluye un enlace de confirmación.

## Plantilla y publicación coordinada

`supabase/templates/confirmation.html` contiene el correo en español y `{{ .Token }}`. El config local fija `auth.email.otp_length = 8` y la plantilla de confirmación. Las pruebas reciben el mensaje real en Mailpit.

En el proyecto de entrega se conservan confirmación activada y longitud de ocho dígitos. Publicar primero el frontend validado y después configurar **solo** el asunto/cuerpo de «Confirm signup» con esta plantilla. Usar un config parcial y destino explícito `fwsbpmswvlgvqaccfisc`, revisar el diff y el plan de push; no publicar el config local completo. En CLI 3.5 el diff genérico muestra el asunto; revisar también el contenido leído desde `content_path` en el plan de publicación.

Mantener SMTP, límites, Site URL y redirects existentes. El dominio de entrega está documentado en [deployment.md](deployment.md). No desactivar confirmación ni activar un acceso anónimo para resolver errores de correo.

La captura aportada por Iván muestra un rebote por destinatario no encontrado. Cambiar a código evita depender de abrir un enlace, pero conserva el mismo transporte de correo. La entrega debe probarse a una dirección válida, verificando recepción efectiva, spam y respuesta del proveedor. No se presenta este cambio como solución acreditada de entregabilidad.

## Sesión y aislamiento

El SDK guarda/renueva tokens, procesa eventos de acceso y coordina pestañas. La contraseña se retira del formulario. Se aplazan las llamadas de Auth fuera de `onAuthStateChange` para evitar su bloqueo de sesión.

El controlador invalida respuestas anteriores al cerrar/cambiar de cuenta. Un refresh rechazado conduce al acceso; un fallo de red mantiene los datos bloqueados y permite reintentar. Las consultas y escrituras personales fijan el JWT original y se autorizan con RLS.

Salir utiliza alcance `local`: retira el acceso y estado privado del navegador y solicita revocar su refresh token. El access token conserva su vigencia hasta expirar según Supabase. El perfil se lee de `profiles`, no se confía en metadatos antiguos del JWT para mostrar identidad editable.

## Pruebas y límites

- Unitarias: validación de registro/código, ceros iniciales, códigos inválidos, caducidad, límites, fallo cerrado sin sesión y mensajes privados.
- `registration.spec.ts`: registro/correo real local, confirmación, perfil, sesión/restauración, rechazo de reutilización, otro navegador, código incorrecto, reenvío y pérdida de conexión.
- `delivery.spec.ts`: recorrido continuo con código real local y resto de servicios de prueba.
- `accessibility.spec.ts`: acceso, registro y confirmación con cielo de día/tarde/noche en móvil/escritorio.
- Evidencia: [AST-054](qa/ast-054-correo.md). Estas pruebas no acreditan recepción SMTP en un buzón externo. La activación alojada de Confirm signup fue registrada el 12 de diciembre; esta revisión documental no revalida la recepción externa ni el contenido remoto de Reset password.

Referencias: [verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp), [plantillas de correo](https://supabase.com/docs/guides/auth/auth-email-templates), [configuración de plantillas locales](https://supabase.com/docs/guides/local-development/customizing-email-templates).

## Recuperación de contraseña · AST-054

Desde «Olvidé mi contraseña» se abre `#recuperar-contrasena`. Se solicita un correo con `resetPasswordForEmail`; el aviso no revela si la cuenta existe. Tras el envío se muestran código de recuperación de ocho dígitos, nueva contraseña y repetición. La espera de 60 segundos es de interfaz y conserva los límites de Auth en servidor.

La verificación utiliza exclusivamente `verifyOtp({ type: "recovery" })`. Solo una sesión devuelta para el mismo correo permite `updateUser({ password })`. Un cliente independiente mantiene el token en memoria (`persistSession: false`, sin detección de enlaces ni renovación automática); no publica la sesión de recuperación al controlador ni abre datos privados. Tras cada intento se solicita cerrar esa sesión local; código y contraseñas se limpian. Después del éxito la persona vuelve al acceso y usa la nueva contraseña. No se cambian las credenciales del usuario desde herramientas administrativas.

La plantilla `supabase/templates/recovery.html` utiliza `{{ .Token }}` y no incluye enlaces. Su activación alojada debe coordinarse con el frontend validado: cambiar únicamente asunto/cuerpo de «Reset password», con config parcial y destino explícito de entrega. Se conservan SMTP, confirmación, longitud, límites y URLs. No aplicar el config local completo. Confirm signup es una plantilla diferente y no se modifica en este cambio.

Las pruebas `password-recovery.spec.ts` usan Auth y Mailpit locales reales para cambiar una contraseña ficticia, rechazar la antigua, aceptar la nueva y rechazar el código consumido. La entrega a un buzón externo requiere comprobar recepción tras la publicación. [Evidencia de recuperación](qa/ast-054-recuperacion.md).
