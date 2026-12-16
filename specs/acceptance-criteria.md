# Aceptación de entrega · AST-056 / AST-058

Referencia: [aplicación publicada](https://astra-entrega.vercel.app), revisión `b70448dbb4d41e1c2c055f671920f567ad7ff8f5`, comprobada el **16 de diciembre de 2026**. El objetivo inicial del plan era el domingo 13; la entrega académica es el 16. Los criterios de tareas se conservan en el [backlog](backlog.md).

## Matriz de producto y evidencia

| Función | Criterio observable | Evidencia disponible / límite |
|---|---|---|
| Acceso | Registro, recepción, confirmación por código, sesión, cierre y recuperación por código | Auth/Mailpit locales reales; frontend publicado. La recepción de correo externo requiere su comprobación propia |
| Catálogo y ficha | Películas/series/anime, temporadas TMDB, reserva AniList acotada, errores y acciones personales | Integración local con proveedores controlados; consultas alojadas históricas y lectura autenticada observada el 15 |
| Valoraciones | Guardar/editar/quitar notas por título/temporada/episodio, medias y persistencia | Unitarias, SQL, HTTP y E2E; hoja alojada mostró una nota por episodio. La captura no acredita una escritura nueva |
| Colección | Recuperar Puntuadas, Por ver, Favoritas y seguimiento por cuenta | Persistencia/concurrencia local y colección alojada observada |
| Listas y portadas | Crear/editar, invitaciones, roles, subir/cambiar/quitar foto privada | RLS/Storage local; E2E con dos sesiones comprueba portada, notas de ambas y borrado. Migración alojada aplicada el 16 |
| Comparación | Solo participantes activos; media exacta de episodios, promedio y diferencia | RPC/Realtime, SQL y dos cuentas locales; recorrido completo alojado todavía sin nueva evidencia |
| Perfil y opciones | Identidad/avatar propios, ES/EN, apariencia y accesibilidad | Pruebas de validación, Storage/RLS, traducción, teclado y auditoría automática |
| Recomendaciones | Tres títulos, candidatos reales, explicación IA o alternativa identificada | Cuotas/historial locales con proveedores controlados; el 15 se observó una selección alojada marcada como IA con explicación/referencias |
| Calendario | Mes/agenda con emisiones reales de seguimientos propios | Zonas/fechas controladas y emisión alojada con fecha/hora observada el 15 |
| Avisos / push | Centro de avisos; suscripción autorizada y envío solo de categorías válidas | Pruebas unitarias/SQL; función y clave pública alojadas. Recepción física y programación efectiva no se revalidaron aquí |
| PWA | HTTPS, manifest, worker, shell sin red y actualización consentida | Comprobación pública del 16 correcta; instalación y actualización física no se acreditan por Chromium |
| Calidad | Reglas/permisos, CI para el SHA y documentación coherente | [CI de la versión publicada](https://github.com/IvanNV31/astra/actions/runs/49904367368): 142 unitarias, 340 SQL y 134 E2E; tres jobs aprobados |

Las pruebas usan servicios locales reales de Auth, Mailpit, Postgres/RLS, Storage y Realtime. Catálogo, emisiones, Gemini y transporte push se controlan según el caso. No se presentan esos fixtures como recepción externa o llamadas reales a proveedores alojados.

La ficha de escritorio y el anime TMDB se documentan desde el código actual y su CI; no se afirma una nueva búsqueda alojada con sesión por el smoke público.

## Publicación verificada

- Vercel: revisión `b70448dbb4d41e1c2c055f671920f567ad7ff8f5`; HTTPS, release.json, recursos 200, recurso inexistente 404, manifest/MIME, worker activo, vistas públicas móvil/escritorio y recarga offline correctos.
- Supabase: catorce migraciones alineadas, incluidas portadas y TMDB/anime; `catalog` v9 y `recommendations` v3 con JWT, `notifications` v1 con secreto de servidor.
- Lectura autenticada del 15 de diciembre: colección, catálogo, nota por episodio, calendario y recomendación señalada por la interfaz como IA. No se capturó una traza HTTP privada del proveedor ni se alteraron notas/listas para obtener evidencia.
- GitHub: los issues funcionales anteriores están cerrados; #56 corresponde a esta revisión documental. Un issue cerrado no convierte automáticamente en realizada una validación física o externa.

## Comprobaciones que conservan su límite

1. Recepción efectiva de confirmación/recuperación en un buzón externo tras la publicación.
2. Recorrido privado completo con dos cuentas de prueba en producción: escribir, recargar, compartir, comparar y revocar; incluida la nueva portada.
3. Permiso y recepción push en dispositivos físicos; programación del envío. No se leen secretos de Vault para inferir su estado.
4. Instalación y actualización en iPhone/Android/escritorio físicos.

Registrar URL/SHA, fecha, navegador y cuentas de prueba sin correos completos, contraseñas, OTP, tokens ni claves. No alterar datos personales de Iván para fabricar evidencia. Usar los issues existentes para hallazgos.

[Detalle de la revisión documental](../docs/qa/ast-056-documentacion.md), [operación](../docs/deployment.md), [reglas](business-rules.md).
