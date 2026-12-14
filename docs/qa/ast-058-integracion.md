# Integración de entrega · AST-058

Iván autorizó integrar y publicar el PR #83 y preguntó si el agente podía aplicar las migraciones como parte de esa publicación. El CI inicial falló en varios recorridos de la UI nueva y agotó el límite del proceso de navegador; no se integró esa revisión.

## Correcciones

- Las lecturas que empezaron antes de una escritura optimista se invalidan. «Nota guardada» espera a que termine la última escritura en cola.
- Una escritura fallida recupera el estado del servidor y conserva el error y la acción de reintento; no afirma que se deshizo una operación cuyo resultado aún no se confirmó.
- Las listas reciben invalidaciones autorizadas de Realtime y comprueban cambios al recuperar conectividad/foco. Las vistas de listas comprueban también invitaciones y revocaciones que pueden quedar fuera de una invalidación filtrada por RLS.
- Cerrar sesión queda accesible sobre la navegación fija; contraste y nombres accesibles del selector de temas corregidos. Las auditorías esperan la pantalla real y conservan archivos diferentes para cada subpantalla.
- Las pruebas usan las rutas nuevas de Accesibilidad/Instalar y los nombres/números que muestra la UI.
- Episodios: permisos explícitos para backend y serialización de cambios simultáneos antes de calcular la media de temporada.
- Push: destinos limitados a servicios de navegador, verificación también al enviar, recuperación de excepciones sin perder el reintento y espera acotada. Configuración ausente falla cerrada; no se publica un remitente que permita solicitudes arbitrarias a servidores HTTPS.

## Validación ejecutada

Pila local aislada `astra-delivery-20261213`: API 59321, DB 59322 y Mailpit 59324. Las migraciones se aplicaron desde cero. No se tocó la pila `astra` ni se reinició una base alojada.

- Lint, TypeScript, build y **126 unitarias** aprobadas.
- **315 aserciones SQL** en doce archivos y **diez casos de concurrencia** con conexiones reales. Incluyen media de episodios en READ COMMITTED y REPEATABLE READ, permisos y aislamiento de suscripciones.
- Tipos regenerados desde la base; coinciden con el archivo versionado.
- **44/44 E2E finales**: accesibilidad, recorrido continuo, colección/listas y episodios en móvil/escritorio.
- El recorrido nuevo puntúa dos episodios, comprueba la media en DB, restaura tras recarga, rechaza lectura desde otra cuenta y comprueba el borrado de notas.
- Auth, correo local, DB, RLS, Storage y Realtime son reales locales. Catálogo y LLM del recorrido son respuestas controladas. Estas pruebas no acreditan un push externo ni recepción en un buzón real.

## Publicación

Plan alojado revisado con `db push --dry-run`: únicamente `20261213000100_episode_ratings.sql` y `20261213000200_push_notifications.sql`. Sin seeds ni cambios de roles del CLI. Las dos migraciones son necesarias antes del frontend nuevo.

Tras CI verde e integración: aplicar esas migraciones al proyecto de entrega, desplegar `catalog` y `notifications` y configurar VAPID/cron. Los valores privados se generan en memoria y se entregan a los servicios; no se abren credenciales existentes ni se guardan claves privadas en archivos o reportes. Solo la clave VAPID pública llega a Vercel/navegador.

La programación prevista invoca la función cada hora desde Postgres con secreto en Vault. La función requiere ese secreto y rechaza peticiones sin autorización. La recepción de push en un dispositivo físico requiere que su propietario active las notificaciones en el navegador.

Fuentes de configuración: [programar funciones y Vault](https://supabase.com/docs/guides/functions/schedule-functions), [Web Push de Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [Autopush de Mozilla](https://mozilla-services.github.io/autopush-rs/), [servidor Web Push de Google](https://web.dev/articles/codelab-notifications-push-server), [dominios WNS](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/firewall-allowlist-config), [timeout de web-push](https://github.com/web-push-libs/web-push#api-reference).

La activación alojada y la URL/SHA finales se registrarán en el issue después de verificarlos. El CI completo del PR y de main siguen siendo la barrera de publicación.
