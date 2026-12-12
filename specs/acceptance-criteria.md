# Aceptación de entrega · AST-056 / AST-058

Criterios por tarea: [backlog existente](backlog.md) y sus issues. Fecha objetivo: **domingo 13 de diciembre de 2026, Panamá**. Esta matriz conserva los criterios funcionales y distingue la evidencia ejecutada de la aceptación pendiente.

## Matriz de producto

| Función | Cierre observable en la aplicación publicada | Evidencia automatizada disponible |
|---|---|---|
| Acceso | Registro, correo recibido, confirmación por código, sesión/restauración y cierre; datos aislados entre cuentas | Auth/Mailpit/PostgREST locales y pruebas de sesión/cambio de cuenta |
| Catálogo/ficha | Películas, series y anime reales; identidad correcta, datos, carga, vacío, errores y reintento | Proveedores controlados, contrato/normalización e integración local; consultas alojadas históricas en QA |
| Puntuación | Guardar/editar/quitar 1–5 en medias estrellas, temporadas correctas y promedio sin ceros ficticios | Unitarias, SQL, matriz HTTP y navegador |
| Colección | Puntuadas, Por ver, Favoritas y seguimiento recuperados al recargar y volver en otra sesión | Persistencia local real de servidor, consistencia y concurrencia |
| Listas | Crear/editar, seleccionar títulos, invitar/aceptar por @usuario y aplicar permisos | Propietario/editor/lector/invitado/externo, RLS y límite concurrente de cinco |
| Comparación | Dos cuentas ven opiniones autorizadas, promedio y máxima–mínima; revocación efectiva | RPC, Realtime y dos sesiones locales independientes |
| Perfil/configuración | Nombre/@usuario y avatar propios válidos; claro/oscuro y reducción de movimiento | Storage/RLS locales, validación, teclado y auditoría automática |
| Recomendaciones | Tres títulos, candidatos reales y explicación/orden de Gemini; selección básica identificada al faltar clave/cuota | Historial/cuotas reales locales con Gemini/catálogo controlados |
| Calendario | Mes/agenda con fechas reales de los títulos seguidos; seguir/quitar modifica solo el conjunto propio | Fechas/instantes controlados, zona horaria, errores y aislamiento |
| PWA | HTTPS, manifest, worker, instalación física, shell offline y actualización consentida | Navegador local y comprobación pública HTTPS del 11 de diciembre |
| Calidad | Reglas/RLS, recorrido continuo, CI aprobado para la revisión publicada y documentación coherente | Jobs `validate`, `database`, `quality-gate` y reportes por ejecución |

Las pruebas de Auth, DB, correo, Storage y Realtime usan servicios locales reales. En CI, catálogo, emisiones y Gemini usan respuestas controladas. Ningún resultado con fixtures se presenta como una aceptación de proveedores reales.

## Estado de publicación

[Versión pública](https://astra-entrega.vercel.app/release.json) consultada antes de integrar #79/#80 el 12 de diciembre: `134720b60cff53889d5982e08784fc38a1316716`. [CI del despliegue](https://github.com/IvanNV31/astra/actions/runs/48837343434): 103 unitarias, 116 E2E y los tres jobs aprobados. [CI de infraestructura #79](https://github.com/IvanNV31/astra/actions/runs/48840503585): 105 unitarias y 116 E2E. Los cambios de código posteriores requieren sus propios checks.

[AST-053 y evidencia pública](../docs/deployment.md) verifican URL/versión, HTTPS, 200 de recursos, 404, MIME, worker activo, escritorio/móvil y recarga real del shell sin red. Supabase tenía diez migraciones al día, catalog v5 y recommendations v1 con JWT activo. La presencia de secretos y las respuestas 401 sin sesión no acreditan el recorrido privado ni Gemini real.

## Pendientes para cerrar la entrega

| Issue existente | Evidencia que falta registrar |
|---|---|
| [#53](https://github.com/IvanNV31/astra/issues/53) | Recorrido con sesión en el dominio final; infraestructura de #79 integrada con autorización de Iván |
| [#54](https://github.com/IvanNV31/astra/issues/54) | Feedback real de Iván, correcciones y regresión; incluye su petición de código de correo del 12 de diciembre |
| [#15](https://github.com/IvanNV31/astra/issues/15) / [#26](https://github.com/IvanNV31/astra/issues/26) | Selección y explicación con Gemini real en Free tier; comprobar también la procedencia de una selección básica |
| [#44](https://github.com/IvanNV31/astra/issues/44) | Títulos seguidos y fechas de proveedores reales en la versión publicada |
| [#55](https://github.com/IvanNV31/astra/issues/55) | Instalación y actualización en un dispositivo físico |
| [#58](https://github.com/IvanNV31/astra/issues/58) | Recorrido integral alojado entre cuentas y cierre con evidencia de cada criterio |

## Registro de la revisión del domingo

1. Anotar URL, SHA de `release.json`, navegador/dispositivo y cuentas de prueba identificadas sin correos completos, contraseñas o códigos.
2. Registrar creación/recepción/confirmación de cuenta y restauración, diferenciando envío SMTP de recepción efectiva.
3. Buscar cada tipo, abrir fichas, guardar/editar/quitar notas y recuperar colección/listas.
4. Invitar a una segunda cuenta, aceptar, comparar y revocar, comprobando los permisos posteriores.
5. Generar recomendaciones con historial suficiente e identificar `mode`, resultados reales y fallos de cuota.
6. Seguir títulos con fechas disponibles, revisar mes/agenda y retirar el seguimiento.
7. Instalar, recargar sin red, recuperar conexión, aplicar una actualización y cerrar sesión.
8. Registrar cada fallo en los issues existentes, enlazar PR/regresión y volver a comprobarlo.

No modificar registros personales de Iván para fabricar evidencia. Utilizar cuentas/datos de prueba acordados. No se añaden issues ni se declara probada una recepción no observada ni se da por terminada una funcionalidad solo por su mock.

**Entrega aceptada:** los criterios anteriores funcionan con datos reales en la URL publicada y sus pendientes están resueltos con evidencia verificable.
