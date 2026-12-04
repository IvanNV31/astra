# AST-006 · Verificación del esquema y RLS

Validación local: 1 de diciembre de 2026 (Panamá), Supabase CLI 3.5.0 y Postgres 17 en Docker. Despliegue y verificación alojada: 2 de diciembre de 2026, Postgres 17.12. El inicio de sesión HTTP se integra en #4/#5.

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

## Despliegue y comprobaciones en Supabase

Proyecto: [Astra-Proyecto-Final](https://supabase.com/dashboard/project/fwsbpmswvlgvqaccfisc), referencia `fwsbpmswvlgvqaccfisc`. Iván identificó el proyecto en Vivaldi y autorizó ejecutar el SQL preparado. El inventario previo mostró cero tablas de aplicación, cero usuarios de Auth e historial inexistente, con Postgres 17.12.

Se aplicaron las dos migraciones en una transacción desde SQL Editor, con comprobación de base vacía y registro compatible con `supabase_migrations.schema_migrations`. El archivo ensayado antes en local tenía SHA-256 `56df3ea0f948b6a5c821aed28302027e5f139b815ce7bc1df1989060a67992e8`.

| Comprobación alojada | Resultado observado |
|---|---|
| Tablas de aplicación / tablas con RLS | 11 / 11 |
| Migraciones registradas | `20261201000100` y `20261201000200` |
| Suite de restricciones y permisos | 94 correctas, 0 fallidas |
| Limpieza | Transacción de pruebas revertida; consulta posterior: 0 usuarios de Auth y 0 filas entre las once tablas |
| Data API | Activa; expone `public` y `graphql_public`; `private` sin exponer |
| Permisos automáticos para tablas nuevas | Desactivados y comprobados tras recargar el panel |

La suite alojada ejecutó las mismas 94 aserciones de `supabase/tests/database/001_schema_and_rls.test.sql`. Sus resultados se recopilaron en una tabla temporal, se comprobó que hubiera 94 resultados `ok` y ningún `not ok`, y se hizo rollback antes de devolver el resumen. La extensión de pruebas y los fixtures se incluyeron en la transacción revertida. Las dos pruebas de concurrencia se ejecutaron en local/CI; no se presentan como ejecutadas en el proyecto alojado.

Se comparó el contenido registrado en el historial con los archivos del repositorio:

| Archivo | MD5 local y alojado coincidentes |
|---|---|
| `20261201000100_astra_schema.sql` | `e63528e09f860c56b448f18136352820` |
| `20261201000200_astra_rls.sql` | `c686b928287bea8358266a954f9133cc` |

No se leyeron archivos de entorno ni claves. Las variables de cliente/servidor se documentan por nombre en `supabase/README.md`; la conexión de la UI, redirects Auth y secretos de catálogo/LLM se completan en sus issues de integración. Estas comprobaciones son de Postgres real con identidades de prueba, no de sesiones HTTP ni de pantallas conectadas.

## Observación de dependencias

La instalación del CLI informó tres vulnerabilidades del árbol existente de Next.js 16.2.9 (`next`, `postcss`, `sharp`); Supabase no aparece entre los paquetes afectados del informe. No se cambió la versión del frontend dentro de AST-006. Revisarlas dentro de las tareas existentes de calidad antes del despliegue.
