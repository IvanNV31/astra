# 02 · Acceso y registro

**Fecha de las capturas:** 3 de diciembre de 2026, Panamá. Capturadas durante QA de AST-005 con Supabase local y cuentas temporales de prueba.

**Issues relacionados:** AST-004 (#4), AST-005 (#5) y su base AST-006 (#6).

| Pantalla | Escritorio | Móvil |
|---|---|---|
| Crear cuenta | [Ver captura](escritorio/01-registro.png) | [Ver captura](movil/01-registro.png) |
| Confirmación pendiente | [Ver captura](escritorio/02-confirmacion-pendiente.png) | [Ver captura](movil/02-confirmacion-pendiente.png) |
| Perfil tras confirmar | [Ver captura](escritorio/03-perfil.png) | [Ver captura](movil/03-perfil.png) |

## Qué representa

Registro conectado a Auth local, espera de confirmación por correo y lectura del nombre/@usuario desde `profiles`. Las capturas forman parte de los recorridos que usaron Auth, PostgREST y Mailpit reales en la pila local. No son capturas de una cuenta de producción ni pruebas independientes de entrega mediante Gmail.

El catálogo, las notas, las estadísticas y las listas que aparecen alrededor del perfil siguen siendo datos de ejemplo del wireframe. El estilo visual conserva todavía la paleta neutra.

Los seis archivos son copias exactas de `docs/qa/ast-005-{registration,confirmation,profile}-{desktop,mobile}.png`. [Resultados, origen y límites de QA](../../docs/qa/ast-005-registro.md).

## Registro en escritorio

![Formulario de registro en escritorio](escritorio/01-registro.png)

## Perfil en móvil

![Perfil con identidad de prueba desde Supabase local](movil/03-perfil.png)
