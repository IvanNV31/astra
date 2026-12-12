# Resultado de entrega · AST-056

Astra permite llevar una colección de películas, series y anime con una identidad real, guardar notas y pendientes, compartir listas con un grupo pequeño, comparar opiniones y consultar recomendaciones y estrenos de títulos seguidos.

El código de entrega conecta la interfaz con Supabase y los proveedores mediante backend. El primer wireframe quedó como antecedente de diseño; la colección principal usa datos persistidos y autorización de servidor.

## Recorridos del producto

1. Crear una cuenta, confirmar el correo y acceder después de verificar usuario y perfil.
2. Buscar en TMDB/AniList, abrir la ficha correcta y guardar una nota, Favoritas o Por ver.
3. Recuperar la colección al volver en otra sesión.
4. Crear una lista, invitar por @usuario y aceptar desde otra cuenta con permisos de lector/editor.
5. Comparar opiniones del grupo: promedio por persona y diferencia máxima–mínima.
6. Generar recomendaciones con al menos tres títulos puntuados; distinguir IA y selección básica.
7. Seguir títulos, consultar sus fechas en mes/agenda e instalar la PWA en un dispositivo compatible.

AST-054 cambia la confirmación de registro a un código de ocho dígitos. El correo, la contraseña habitual, las comprobaciones de usuario/perfil y RLS conservan sus responsabilidades. Cambiar la confirmación no hace entregable una dirección inexistente.

## Estado verificable

La URL [astra-entrega.vercel.app](https://astra-entrega.vercel.app) se publicó el 11 de diciembre y, antes de integrar #79/#80 el día 12, identificaba `134720b` el día 12. HTTPS, manifest, worker y shell offline cuentan con [evidencia pública](../docs/deployment.md). El conjunto automatizado utiliza servicios locales reales y respuestas de proveedores controladas.

La recepción de correo, la regresión privada alojada, Gemini real, fechas de proveedor y la instalación física conservan comprobaciones pendientes. El feedback de Iván se registra en [#54](https://github.com/IvanNV31/astra/issues/54); la aceptación integral corresponde a [#58](https://github.com/IvanNV31/astra/issues/58).

**Fecha objetivo:** domingo 13 de diciembre de 2026, Panamá. La [matriz de aceptación](acceptance-criteria.md) exige los recorridos en el despliegue; un mock, un secreto presente o una compilación correcta no sustituyen su ejecución. [Alcance acordado](scope.md).
