# AI Development Log

Se registran únicamente hitos relevantes y correcciones humanas reales. No es un registro de cada comando.

## 2026-11-30 · Inventario y preparación del backlog

- **Agente / rol:** Codex, Planificador. Trabajo de un agente; no se ejecutaron subagentes.
- **Instrucción resumida:** Iván pidió inventariar todas las pantallas, dividir el wireframe en dos semanas y crear los issues antes de comenzar a programar.
- **Resultado:** inventario de 83 superficies contrastado con rutas, vistas y componentes; plan diario y convenciones iniciales del repositorio. Publicados y verificados 58 issues con criterios, dependencias y etiquetas, distribuidos en dos milestones (29 por semana) en `IvanNV31/astra`. Los enlaces verificables están en `specs/backlog.md`. No se implementaron pantallas en esta tarea.
- **Decisiones de Iván:** comenzar por un wireframe, avanzar pantalla por pantalla, incluir todas las pantallas en el inventario y preparar issues antes del código.
- **Propuesta del agente:** distribución de tareas entre el 30 de noviembre y el 13 de diciembre, agrupación de variantes e índice de revisión. No se presenta como aprobación humana.
- **Correcciones humanas:** no hubo correcciones adicionales de este inventario al registrarse el hito.
- **Problemas:** existen vistas por estado y por permisos que no se corresponden con rutas independientes. La comprobación de planificación fue estática; la validación visual se realiza al implementar cada pantalla.

## 2026-11-30 · Primer wireframe navegable

- **Agente / rol:** Codex, Frontend y QA. Trabajo de un agente.
- **Instrucción resumida:** comenzar por las pantallas principales y una configuración fácil de implementar, usando los issues existentes.
- **Resultado:** aplicación Next.js/TypeScript con navegación móvil/escritorio, Inicio, Listas, Descubrir, Calendario, Perfil y configuración básica. Fichas, puntuaciones, favoritos y listas utilizan datos locales; las preferencias se conservan al recargar.
- **Decisiones de Iván:** mantener configuración y colores sencillos; trabajar con el backlog existente; redactar el proyecto como desarrollo de Astra.
- **Propuesta del agente:** paleta neutra, dos temas, componentes compartidos y persistencia local para probar los recorridos.
- **Validación:** lint, TypeScript, build y ocho pruebas unitarias correctos. Revisión en navegador de búsqueda, puntuación, listas, calendario, configuración, recarga y reinicio; capturas en `docs/qa/`.
- **Correcciones humanas:** no crear nuevos issues. Se cerró el duplicado y se continuó con los existentes.
- **Problemas y límites:** este corte tiene acceso y catálogo de ejemplo. Las pantallas secundarias y las integraciones reales permanecen pendientes en su backlog.

## 2026-11-30 · Corrección del plan de entrega

- **Agente / rol:** Codex, Planificador.
- **Corrección de Iván:** las dos semanas son para terminar el proyecto completo; el calendario sí entra y el Mundial no. Se confirma el alcance central, sin cine, red social ni administración.
- **Resultado:** replanteados los mismos 58 números: 40 tareas activas con UI, backend, permisos, pruebas y despliegue; 18 fuera de alcance. Se reutilizan tareas para Supabase/RLS, catálogo, LLM, E2E, publicación, feedback y documentación. No se crean issues nuevos.
- **Límite reconocido:** el PR #61 es un primer wireframe; no se presenta como una app ya conectada. La integración real se verifica por feature.
