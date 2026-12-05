# AST-003 · Navegación y componentes base

4 de diciembre de 2026, Panamá. Rama `3-navegacion-y-estados`, desde `main` con PRs #62–#66 integrados. También verifica AST-002: Next.js App Router/TypeScript, comandos dev/lint/tipos/pruebas/build, datos de ejemplo, índice ampliable y CI por PR ya existen desde #61, fusionado el 1 de diciembre. #1 está cerrado. No se repite la inicialización ni se presenta una pantalla con mocks como funcionalidad de catálogo terminada.

## Correcciones

- Foco en el título al navegar mediante botones, hashes y Atrás/Adelante. El historial cierra los overlays de la pantalla anterior.
- Diálogo nativo con título enfocable, ciclo explícito de Tab/Shift+Tab, Escape y devolución al disparador conectado. La cadena ficha/valoración/guardar conserva el mismo diálogo para recordar el disparador original.
- `LoadingState` reutilizable, texto anunciado y placeholders 2:3 opcionales. Auth lo usa durante la comprobación, manteniendo fuera del DOM la UI privada.
- Las capturas de regresión del perfil se escriben en `test-results/` por defecto. Regenerar su hito histórico requiere `ASTRA_CAPTURE_PROFILE_EVIDENCE=1`; las imágenes anteriores se conservan.

## Validación ejecutada

`npm run test:auth -- tests/auth/navigation.spec.ts`: ocho recorridos correctos, cuatro en cada proyecto móvil/escritorio. Auth y lectura de perfil locales reales con cuentas temporales; navegación de colecciones/calendario sigue sobre el wireframe de prueba. Una petición de Auth se retrasa sin reemplazar su respuesta para verificar carga y bloqueo.

Se comprueba ciclo de foco en ambas direcciones, Escape, recuperación del disparador, navegación desde índice, Atrás/Adelante con diálogo abierto y cinco destinos a 320, 768 y 1440 px sin desbordamiento. Las ocho comprobaciones previas de perfil también pasaron durante la primera ejecución de esta rama. Las primeras pruebas nuevas detectaron que Shift+Tab podía llevar el foco fuera del diálogo; se añadió el ciclo explícito y se repitieron correctamente.

Lint, TypeScript, build estático y las 46 pruebas de lógica correctos. CI incluye los 42 recorridos de navegador juntos y las comprobaciones de base/catálogo existentes. Estado de CI y revisión en el PR; no se declara ejecutada en Supabase alojado la simulación local del retraso.

Evidencia de carga: `evidencias/05-navegacion/`. Los controles base de estrellas/medias, botones, campos, filtros, avatares y póster conservan su implementación del primer wireframe; la persistencia real de las notas continúa en #18/#19. Temas globales y auditoría completa conservan #37/#39.
