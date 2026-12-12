# Documentación de entrega · AST-056

Revisión del 12 de diciembre de 2026. Base: infraestructura de #79 y confirmación por código de AST-054. Antes de la integración de #79/#80 se observó `134720b`. Iván autorizó e integró esos PRs; main pasó a `ddaf5a2`. La versión realmente publicada se consulta en release.json y la recepción externa conserva su comprobación propia.

## Cambios y fuente de verdad

| Documento | Contraste realizado |
|---|---|
| README/outcome/scope | Alcance confirmado, rutas reales, scripts de package.json y versión pública de release.json |
| Reglas/aceptación | Controladores, migraciones/RLS, pruebas de roles y pendientes de los issues abiertos |
| API | SDK, cuerpos de catálogo/recomendaciones y firmas exactas de RPCs |
| Modelo de datos | Diez migraciones, doce tablas públicas, auxiliares privados, bucket y publicación Realtime |
| Arquitectura | Export estático, Vercel, Supabase y proveedores; flujo compartido de catálogo y separación de datos/secretos |
| Backend/CHANGELOG/índices | Comandos locales/remotos y resultados históricos preservados con estado posterior explícito |

Se corrigen descripciones de datos de ejemplo, perfil/listas aún pendientes e instalación/IA declaradas solo por configuración. Viendo se documenta como seguimiento, recommendation_cache como tabla reservada y las recomendaciones actuales como transitorias. Las pantallas no ofrecen reseñas/publicación social ni apariencia avanzada de listas.

## Diagramas

[Arquitectura](../../specs/architecture.md) y [relaciones](../../specs/data-model.md) conservan fuente Mermaid y SVG exportable. Ambos se analizaron y renderizaron con Mermaid 12.4.1 en Chromium y se inspeccionaron visualmente. El parser se instaló en una carpeta temporal, sin añadir dependencias al proyecto.

## Validación

- Enlaces relativos comprobados contra archivos/directorios existentes.
- Cinco ejemplos JSON analizados; nombres de comandos npm contrastados con package.json.
- Dos diagramas analizados/renderizados; SVG estáticos sin script ni foreignObject.
- Lint, TypeScript y git diff --check correctos.
- No se modifica código de producto ni migraciones en este PR. La regresión del código de confirmación y sus 108 unitarias/24 E2E dirigidos se documenta en [AST-054](ast-054-correo.md); el CI ejecuta las comprobaciones completas para cada PR.

La documentación distingue CI local/controlado, proveedores históricos observados y comprobaciones alojadas pendientes. El feedback real de correo se conserva en #54; la recepción externa, Gemini, calendario de proveedor y dispositivos físicos no se declaran probados por esta revisión documental.

La integración depende de los PRs de infraestructura y correo. No se fusiona ni se declara aceptada toda la entrega por actualizar estas specs.

## Actualización de operación publicada

La activación de ddaf5a2 y el cambio limitado de plantilla se registran en docs/deployment.md y en AST-054. Para que los comandos documentados sean reproducibles, se añade --jq . a las consultas JSON de GitHub que fallaron al serializar. La barrera conserva checkout limpio, main actual y los mismos tres jobs. La comprobación equivalente se ejecutó correctamente sobre la versión limpia que se publicó.
