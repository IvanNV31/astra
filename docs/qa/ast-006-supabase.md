# AST-006 · Verificación del esquema y RLS

Fecha: 1 de diciembre de 2026 (Panamá). Supabase CLI 3.5.0, Postgres 17 en Docker local. No se ha aplicado al proyecto alojado ni se ha probado inicio de sesión HTTP.

## Resultados locales

| Comprobación | Resultado |
|---|---|
| Reconstrucción desde migraciones | Dos migraciones aplicadas desde una base local vacía |
| `npm run db:lint` | Sin errores ni advertencias en `public` y `private` |
| `npm run db:test` | 94 comprobaciones pgTAP correctas |
| `npm run db:test:concurrency` | Correcto con dos conexiones en READ COMMITTED y REPEATABLE READ |
| `npm run db:types` | Tipos generados desde las once tablas |
| `npm run lint` / `typecheck` | Correctos |
| `npm test` | Ocho pruebas de la demo correctas |
| `npm run build` | Exportación de producción correcta |

## Cobertura de permisos y restricciones

- Registro SQL en `auth.users` y perfil en la misma transacción; usuario duplicado/incorrecto revierte la cuenta.
- Identidad independiente de proveedor y tipo, temporadas verificadas por FK y unidad de nota acorde al título. Rechazo de cero, valores superiores a cinco, NaN, precisión inválida y notas duplicadas sin temporada.
- Aislamiento de perfiles, notas, favoritos, colección, listas personales y recomendaciones; rechazo de escrituras con un propietario ajeno y de cambios de identidad/propiedad.
- Catálogo solo legible por clientes; caché reservada al backend y recomendaciones solo propias no caducadas.
- Propietario, editor, lector, invitado y usuario externo: acceso, contenido, metadatos, invitaciones, aceptación sin escalado y retirada inmediata de permisos.
- Límite de cinco participantes contando al propietario, validado secuencialmente y con dos aceptaciones en competencia. La sexta aceptación falla; su invitación permanece pendiente.
- Rol `anon` sin datos privados y rol `authenticated` sin identidad sin acceso a filas privadas.

pgTAP utiliza identidades de prueba mediante el claim de Auth y roles reales de Postgres. Las filas se revierten. Las pruebas concurrentes crean UUID aleatorios y limpian solo sus fixtures. No equivalen a probar Auth, PostgREST, proveedores externos o pantallas conectadas.

## Pendientes del entorno alojado

Identificar el proyecto de Supabase de Iván y revisar tablas, usuarios existentes, versión de Postgres e historial antes de aplicar migraciones. Configurar variables y redirects del entorno, y volver a comprobar allí el aislamiento. El PR conserva pendiente ese criterio de #6.

La instalación del CLI informó tres vulnerabilidades del árbol existente de Next.js 16.2.9 (`next`, `postcss`, `sharp`); Supabase no aparece entre los paquetes afectados del informe. No se cambió la versión del frontend dentro de AST-006. Revisarlas dentro de las tareas existentes de calidad antes del despliegue.
