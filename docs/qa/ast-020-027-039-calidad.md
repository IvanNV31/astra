# Calidad de entrega · AST-020/027/039

Revisión del 10 de diciembre de 2026. Entrega: domingo 13 de diciembre (Panamá).
Issues: [#20](https://github.com/IvanNV31/astra/issues/20), [#27](https://github.com/IvanNV31/astra/issues/27), [#39](https://github.com/IvanNV31/astra/issues/39).

## AST-020 · Reglas y autorización

La base se reconstruye desde migraciones en Docker/Supabase locales. pgTAP verifica restricciones y RLS de forma transaccional. `test-business-security.mjs` añade cinco cuentas de Auth y clientes Supabase independientes que usan HTTP/PostgREST, con casos de propietario, editor, lector, externo e invitado pendiente.

| Regla | Evidencia automatizada |
|---|---|
| Nueve notas válidas de 1 a 5, pasos de 0,5; sin redondear entradas inválidas | `004_personal_ratings.test.sql` y matriz HTTP |
| Quitar nota elimina la fila; ausencia no equivale a cero | SQL de notas/comparación y matriz HTTP |
| Promediar temporadas por persona antes de promediar participantes | `008_list_comparison.test.sql`, matriz HTTP y `week-two.spec.ts` |
| Notas individuales, promedio, divergencia, unanimidad y una opinión | SQL, matriz HTTP y navegador |
| Propietario/editor editan contenido; lector consulta | `007_shared_lists.test.sql` y matriz HTTP |
| Externo/invitado pendiente no leen títulos, contadores ni comparación | SQL de RLS/comparación y matriz HTTP |
| No transferir propiedad, falsificar notas ni elevar el rol propio | SQL y matriz HTTP con comprobación posterior del estado real |
| Cambiar/borrar una nota ajena no modifica filas | SQL y matriz HTTP |
| Revocación elimina lecturas, escrituras y comparación | Matriz HTTP y navegador |
| Máximo de cinco participantes e invitación sin duplicados | Ocho escenarios concurrentes con dos niveles de aislamiento |

`test-db-concurrency.mjs` obtiene ahora el contenedor desde `supabase/config.jsonc`. Antes apuntaba siempre a `supabase_db_astra` incluso desde otro proyecto local; la corrección evita validar o escribir en una instancia distinta de la seleccionada.

La auditoría de dependencias detectó alertas en Next 16.2.9 y sus dependencias. Se actualizan Next y eslint-config-next a 16.5.1, compatible con React instalado. `npm audit` vuelve a ejecutarse; CI bloquea alertas altas/críticas. Las [condiciones del aviso de Next](https://github.com/advisories/GHSA-673q-mjm6-r5xr) no acreditan explotación de Astra, que usa exportación estática.

## AST-027 · Recorrido continuo y CI

`delivery.spec.ts` recorre en móvil y escritorio:

1. Registro, confirmación por Mailpit real y restauración de la nueva sesión.
2. Búsqueda, tres notas mediante teclado y Por ver.
3. Creación de lista y selección de títulos desde la UI.
4. Invitación, aceptación en otra sesión de navegador y nota independiente del editor.
5. Comparación autorizada, promedio/diferencia y suscripción Realtime.
6. Recomendaciones con historial del JWT original, salida estructurada validada, ficha y otra selección.
7. Seguir una serie, abrir su evento, guía PWA, manifest, recarga y cierre de sesión.

Auth/PostgREST/RLS/Realtime/email son servicios locales reales. Catálogo y emisiones son fixtures explícitos. El manejador de recomendaciones se ejecuta dentro del proceso de prueba, con Auth/historial/cuotas locales reales y respuestas de catálogo/Gemini controladas. No se publica una Edge Function ni se consume un LLM alojado. Los recorridos específicos mantienen errores, cambio de cuenta, caché y actualización de la PWA.

### Reportes y puerta de calidad

| Trabajo de CI | Comprobaciones |
|---|---|
| `validate` | Auditoría de dependencias, lint, tipos, unitarias y build |
| `database` | Migraciones, tipos, SQL, concurrencia, seguridad HTTP, catálogo, recomendaciones y navegador |
| `quality-gate` | Solo pasa si los dos trabajos anteriores terminan correctamente |

Bash conserva `pipefail`: guardar logs con `tee` no oculta fallos. `forbidOnly` rechaza pruebas `.only` en CI. Usuarios y fixtures se generan por ejecución y se retiran al terminar.

Cada ejecución conserva siete días dos artefactos descargables, también si falla un paso:

- `validation-<run>-<attempt>`: logs de auditoría, lint, tipos, unitarias y build.
- `quality-<run>-<attempt>`: logs SQL/integraciones, `reports/e2e.xml` (JUnit), `playwright-report` (HTML con pasos y adjuntos), capturas y trazas de fallos de cuentas desechables.

Abrir Actions → ejecución → Artifacts. Extraer el paquete y ejecutar `npx playwright show-report <carpeta/playwright-report>`. Los escaneos axe adjuntan JSON con violaciones y comprobaciones incompletas. Los reportes no proceden de cuentas alojadas.

Antes de desplegar desde un checkout limpio de main:

~~~sh
npm run release:check
~~~

Solo consulta Git/GitHub. Rechaza cambios sin confirmar, HEAD distinto de main remoto, CI de otro commit, CI pendiente/fallido o un trabajo requerido ausente/omitido/cancelado. Las unitarias cubren revisión antigua y trabajos incompletos. Se comprueba también el rechazo de un checkout sucio.

El comando no despliega ni configura protecciones de GitHub. #53 debe ejecutarlo inmediatamente antes del despliegue y, si añade un job de despliegue al workflow, depender de `quality-gate`. Configuración y backend alojados requieren su propia aceptación.

## AST-039 · Accesibilidad y adaptación

Axe aplica reglas automáticas WCAG 2.0/2.1 A/AA y 2.2 AA sin exclusiones de reglas/elementos. Revisa acceso/registro con cielo de día/tarde/noche; Inicio, Listas, detalle, Calendario, Descubrir, Perfil, Opciones, Recomendaciones y diálogo de perfil en claro/oscuro a 320/393/768/1440 px.

La prueba adicional verifica Tab/Shift+Tab, Escape, restauración del disparador, valoración por teclado, reducción de movimiento por sistema y preferencia guardada, ausencia de desbordamiento y que la barra móvil no tape Cerrar sesión.

Correcciones verificables:

- Texto secundario, acento y texto sobre botones ajustados para el contraste medido, conservando temas y jerarquía. El acceso usa fondos de formulario/botón legibles independientemente del cielo.
- Campos de perfil en diálogos con fondo/texto del tema y área de interacción de 44 px.
- Nombre accesible persistente de Perfil; las iniciales son decorativas.
- Calendario y participantes con roles compatibles con sus etiquetas; panel de instalación con lista nativa, sin reemplazar su rol por `tabpanel`.

Las comprobaciones incompletas de axe requieren revisión visual. Pasar estas pruebas no es una certificación WCAG ni sustituye lectores de pantalla o dispositivos físicos.

## Resultado

- Lint y TypeScript correctos; 103 pruebas unitarias; build de Next 16.5.1 y PWA correcto.
- Tipos de DB sin diferencias, lint SQL y 289 aserciones SQL correctos; ocho escenarios concurrentes, ocho escenarios de autorización HTTP e integraciones de catálogo y recomendaciones correctos.
- La suite local completa registró 103/116 y trece timeouts con errores gráficos de macOS; no se acredita como pasada.
- El recorrido continuo pasó por separado en ambos tamaños. La auditoría final dirigida pasó sus seis casos: 84 escaneos sin violaciones automáticas, con reloj/hidratación comprobados.
- Auditoría npm: cero avisos reportados el 10 de diciembre de 2026. El guard de entrega rechaza el checkout con cambios pendientes.
- [Ocho capturas reales y resumen de axe](../../evidencias/12-calidad-y-accesibilidad/README.md). El CI Linux del PR ejecuta el conjunto completo final y conserva sus reportes; su estado remoto se consulta en el propio PR.

## Hasta el domingo

| Fecha | Trabajo restante |
|---|---|
| Viernes 11 | #53: publicar backend/migración y web con CI verde; validar proveedores reales, Auth/redirects y HTTPS |
| Sábado 12 | #54: feedback real de Iván y correcciones; #56: documentación y arquitectura de lo desplegado |
| Domingo 13 | #58: aceptación completa en la URL de entrega |

#15/#26 siguen pendientes de configurar y verificar Gemini Free tier; #44 requiere publicar catalog con schedule; #55 requiere aceptación de instalación/worker HTTPS. No se abren issues de sustitución ni se presentan fixtures como aceptación alojada.

## Estado posterior · 12 de diciembre

El despliegue del 11 de diciembre verificó HTTPS/worker, publicó catalog v5 con schedule y confirmó las diez migraciones y la presencia de GEMINI_API_KEY por nombre. La recepción de correo, Gemini real, fechas alojadas e instalación física conservan aceptación pendiente. AST-054 incorpora el código de confirmación solicitado por Iván. [Estado y evidencia vigentes](../../specs/acceptance-criteria.md). Los números y límites de ejecución anteriores describen la revisión del 10 de diciembre.
