# Desarrollo asistido por IA · Astra

## Modalidad y responsabilidades reales

Iván define el problema, prioriza, aporta feedback, revisa el resultado y autoriza integraciones/publicaciones. Claude Code trabajó en frontend y ajustes visuales; Codex cubrió planificación, backend, revisión, QA y despliegue. Son agentes utilizados por fases bajo dirección humana; los nombres de roles no acreditan subagentes autónomos en paralelo.

## Instrucciones markdown

Las convenciones del proyecto, specs, issues y criterios de aceptación fijan el alcance. Se conserva el ID AST y se enlaza el issue en el PR. La revisión identifica comportamiento, pantallas y validación realmente ejecutada. Los commits del trabajo del agente incluyen `Agent: <rol>`. No se atribuyen al humano cambios que no realizó.

Cine, red social, administración, importación y Mundial quedan fuera. Se trabaja con los issues existentes; las correcciones de entrega conservan AST-058 y la documentación AST-056. Las instrucciones locales de asistentes no se publican como configuración de producción; las reglas compartibles están descritas aquí y en las specs.

## Herramientas, MCP y skills

El entorno del agente utilizó herramientas MCP de navegador para inspección/capturas autorizadas y herramientas de artefactos para el material de exposición. Las guías de lectura de PDF y creación de presentaciones ayudaron a preparar la entrega académica. No se afirma que esos paquetes estén embebidos en la aplicación.

En el producto, `recommendations` llama a Gemini por HTTPS desde una Edge Function. Astra no contiene un servidor MCP propio. Esta separación permite explicar qué integraciones corresponden al desarrollo y cuáles a la aplicación entregada.

## Flujo de trabajo

1. Revisar el issue y criterios, el código y sus límites. Preparar un cambio acotado en una rama.
2. Implementar y revisar errores, permisos y diferencias móvil/escritorio. Los mocks de proveedor no acreditan llamadas alojadas.
3. Ejecutar las pruebas pertinentes, registrar fallos/correcciones materiales y preparar un PR con evidencia.
4. Iván revisa la integración. Publicar desde main limpio y con los tres checks aprobados para ese SHA. Aplicar únicamente migraciones revisadas y autorizadas.
5. Comprobar `/release.json` y HTTPS/PWA; distinguir esa lectura pública de los recorridos privados, correo externo y dispositivos físicos.

## Registro verificable

El [AI Development Log](../specs/ai-log.md) conserva hitos, feedback real, fallos materiales y correcciones. El [historial de cambios](../CHANGELOG.md), los commits y los PR permiten contrastar las atribuciones. La [matriz de aceptación](../specs/acceptance-criteria.md) conserva los límites de la evidencia.
