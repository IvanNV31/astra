# Plan de entrega funcional en dos semanas

> Documento histórico de planificación. El estado actual de las tareas se consulta en GitHub; la entrega implementada se describe en [scope.md](scope.md) y su evidencia en [acceptance-criteria.md](acceptance-criteria.md).


**Objetivo: app funcionando con datos reales, pruebas y despliegue al 13 de diciembre de 2026.** El wireframe es una primera actividad; no ocupa todo el calendario. Semanas naturales: 30 de noviembre–6 de diciembre y 7–13 de diciembre, horario de Panamá.

Alcance confirmado: acceso, catálogo, fichas, puntuaciones, listas personales y compartidas, recomendaciones, PWA y calendario; configuración sencilla. [Alcance completo](scope.md).

## Semana 1 · Base y flujo principal real

Auth y perfiles, Supabase con migraciones/RLS, catálogo por TMDB/AniList, fichas, notas y listas personales. Cierre: una cuenta puede registrarse, buscar un título real, puntuarlo por película/temporada y guardarlo en su lista; CI de base en verde. La primera UI ya puede revisarse mientras se conectan los servicios.

## Semana 2 · Funciones restantes, calidad y entrega

Listas compartidas con permisos y comparación, recomendaciones con LLM, calendario real y PWA; pruebas de negocio/RLS y E2E, despliegue y feedback. Cierre: recorrido completo en producción y entregables documentados.

## Dirección visual · actualización del 3 de diciembre

Iván indicó que no le gusta el color neutro actual y preguntó por la incorporación de la interfaz del Astra original. AST-030 incorpora el primer pase visual en Perfil y Configuración: claro cálido/coral y oscuro violeta, identidad con iniciales y acciones agrupadas. La extensión al resto de superficies permanece en #37. Se mantiene configuración sencilla y alcance funcional vigente. El material de `/Users/ivan/astra` se consulta en modo lectura, sin abrir archivos de entorno ni credenciales.

Las [evidencias visuales por hito](../evidencias/README.md) conservan el primer wireframe, el avance de registro y las nuevas capturas del perfil para comparar las versiones. El cambio de colores de AST-030 se limita a las superficies de cuenta.

## Orden de trabajo y fechas objetivo

Las fechas son de planificación; las dependencias del backlog determinan el orden. Varias tareas pequeñas comparten jornada y no equivalen a una jornada completa cada una.

| Fecha | Issues | Resultado del día |
|---|---|---|
| 30 nov. | #1, #2, #3, #37; avance UI de #35 | Base y primer wireframe de pantallas principales; configuración simple |
| 1 dic. | #6, #4, #5, #30 | Specs iniciales, Supabase/RLS, Auth y perfil |
| 2 dic. | #7, #13, #14, #12 | Proxies con caché y búsqueda real en ambos catálogos |
| 3 dic. | #16, #17 | Fichas reales y representación de temporadas |
| 4 dic. | #18, #19, #8 | Calificaciones persistidas y colección personal |
| 5 dic. | #9, #10, #11, #22, #21 | Seguimiento, Por ver, Favoritas y listas personales |
| 6 dic. | #23, #24, #28 | Guardar títulos e invitaciones de listas |
| 7 dic. | #25, #29, #31, #35 | Comparación compartida, Realtime y perfil básico completo |
| 8 dic. | #26, #15 | Recomendaciones reales con explicación |
| 9 dic. | #44, #55 | Calendario real y PWA instalable |
| 10 dic. | #20, #27, #39 | Reglas/RLS, E2E y revisión de accesibilidad |
| 11 dic. | #53 | Despliegue con CI en verde y comprobación remota |
| 12 dic. | #54, #56 | Feedback, correcciones y documentación final |
| 13 dic. | #58 | Regresión final y entrega funcional completa |

## Reglas de seguimiento

- Cada feature incluye UI, integración de datos, autorización y validación. Los issues de infraestructura/pruebas son dependencias explícitas.
- No cerrar una feature porque su mock sea navegable. Registrar UI inicial como avance parcial.
- Resolver bloqueos de proyecto/servicios y credenciales en la primera semana, no esperar al despliegue.
- Si surge un fallo, registrarlo en el issue relacionado y corregirlo en PR. No crear nuevos issues salvo petición expresa.
- No agregar funcionalidades fuera de alcance para llenar el calendario. Mundial y extras recortados no tienen milestone de entrega.
- Si el avance real compromete la fecha, comunicarlo con el pendiente concreto; no declarar completado lo que no está probado.

Los criterios y dependencias de cada número están en [backlog.md](backlog.md) y [backlog.json](backlog.json).
