# Confirmación por código · AST-054

## Hallazgo y alcance

El 12 de diciembre de 2026 Iván informó problemas de correo y solicitó sustituir el enlace de confirmación por un código. Su captura muestra un correo del 7 de diciembre y una devolución de destinatario no encontrado. No se deduce de esa imagen un fallo de Auth actual ni que cambiar la confirmación resuelva el rebote.

Se modifica registro, confirmación y entrada desde acceso, con un correo de ocho dígitos en español. Contraseña, autorización, perfil verificado y longitud alojada de OTP se conservan. No se modifican datos personales, SMTP ni secretos para simular la aceptación.

## Comportamiento

- Registro abre `#confirmar-correo` con correo precargado; la contraseña se limpia.
- Campo único con teclado numérico y autocompletado de código. Se conservan ceros y se normaliza el pegado.
- Verificación real con `verifyOtp`. Código incorrecto/reutilizado/caducado no abre la aplicación.
- Reenvío de `signup` con espera de 60 segundos y respeto del límite del proveedor.
- Entrada desde «Tengo un código de confirmación» para cuentas pendientes y otros dispositivos.
- Plantilla en `supabase/templates/confirmation.html`, sin enlace de verificación.

## Validación ejecutada

Node 24, dependencias fijadas, Supabase CLI 3.5.0 y Docker. Se inició exclusivamente `astra-otp-20261212`, con API 57321, DB 57322 y Mailpit 57324. Se aplicaron las diez migraciones en esa instancia nueva. La pila existente `astra` se conservó y la configuración temporal del repositorio se restauró al terminar.

- Lint y TypeScript correctos; **108 unitarias**.
- **24/24 casos dirigidos**: registro, recorrido continuo y accesibilidad en móvil/escritorio.
- **90 escaneos axe**, cero violaciones automáticas. La pantalla nueva se revisó también en día/tarde/noche.
- Auth, Mailpit, PostgREST, RLS, Realtime y Storage locales reales. Se leyó el código del mensaje entregado a Mailpit y se introdujo en la UI.
- Confirmación en un segundo contexto de navegador, rechazo real de un código incorrecto y consumido, reenvío real con mensaje nuevo, recuperación después de falta de red y persistencia del perfil.
- Catálogo, emisiones y Gemini del recorrido continuo son respuestas controladas.
- Capturas de confirmación móvil/escritorio inspeccionadas visualmente en [evidencias](../../evidencias/14-correo-codigo/README.md).

La primera ejecución de los casos nuevos detectó que la prueba escribía el email antes de esperar el cambio de pantalla y que un selector de alerta incluía el anunciador de rutas de Next. Se corrigieron esas expectativas y la regresión final pasó completa.

## Publicación y aceptación pendientes

La aplicación pública sigue en `134720b` mientras la integración y el despliegue de este cambio están pendientes. Tras el CI del PR y la revisión de Iván:

1. Integrar los cambios y esperar CI de main para el SHA que se va a publicar.
2. Publicar frontend con la barrera de entrega.
3. Aplicar únicamente asunto/cuerpo de confirmación desde la plantilla versionada, conservando confirmación, ocho dígitos y SMTP. Revisar el plan de contenido de CLI o el editor de plantilla de Supabase.
4. Comprobar recepción en un buzón real válido, introducir el código en el despliegue, restaurar sesión y rechazar su reutilización.
5. Registrar el resultado en #54/#53. El conjunto de aceptación de la entrega sigue en #58.

El envío a Mailpit es local y no acredita la entregabilidad de Gmail SMTP. No se copian correos personales, contraseñas ni códigos de producción a reportes o issues.


## Activación por código · 12 de diciembre de 2026

Iván autorizó expresamente integrar #79/#80, publicar el frontend y cambiar únicamente asunto/cuerpo de Confirm signup. Publicación: `ddaf5a259e7198eb03e0388758d7ca568684959b`, deployment `dpl_GRHwEndATBeTcmYEchi75zogDMch`, READY en https://astra-entrega.vercel.app. CI de main 48992769661 aprobado.

Supabase confirmó solo dos propiedades actualizadas: `auth.email.template.confirmation.subject` y `content`; 17 propiedades no declaradas se conservaron y no se enviaron secretos. Se mantuvieron SMTP, confirmación, longitud de ocho dígitos y límites. El diff posterior no tiene cambios declarados.

La comprobación pública del 12 de diciembre, 11:26 Panamá, pasó SHA, HTTPS, worker, manifest/iconos, 404 y recarga offline. Esto no acredita recepción en un buzón real ni confirmación alojada: ese paso queda pendiente de Iván.

La consulta sin proyección de gh run list/view produjo un error de serialización durante la publicación. Se repitieron las mismas comprobaciones con JSON explícito mediante `--jq .`, antes/después de compilar y antes de subir. No se cambió el código del export ni se omitió un check. Este PR conserva la corrección en los comandos de publicación para reproducir la operación.
