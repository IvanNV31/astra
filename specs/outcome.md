# Resultado de entrega · AST-056

Astra reúne películas, series y anime en una colección propia. Permite recordar lo visto, conservar opiniones y pendientes, compartir listas con grupos de hasta cinco participantes y consultar recomendaciones y fechas de los títulos seguidos.

## Recorridos implementados

1. Registrarse y confirmar con un código de ocho dígitos, iniciar/cerrar sesión o recuperar la contraseña por código.
2. Buscar en TMDB/AniList y guardar una valoración por título, temporada o episodio; recuperar los datos en otra sesión.
3. Administrar Por ver, Favoritas y seguimiento de calendario.
4. Crear listas con portadas privadas, invitar por @usuario y consultar una comparación autorizada de las opiniones del grupo.
5. Recibir recomendaciones basadas en al menos tres títulos puntuados, diferenciando IA y selección por afinidad.
6. Consultar mes/agenda, avisos y opciones de notificación, idioma, apariencia y accesibilidad.
7. Instalar la PWA en un dispositivo compatible y reconocer las operaciones que requieren conexión.

## Referencia comprobada

[Astra publicada](https://astra-entrega.vercel.app), revisión `b70448dbb4d41e1c2c055f671920f567ad7ff8f5`, verificada el **16 de diciembre de 2026**. [CI](https://github.com/IvanNV31/astra/actions/runs/49904367368): 142 unitarias, 340 aserciones SQL y 134 recorridos E2E aprobados. Catorce migraciones aplicadas en Supabase, incluyendo episodios, push, portadas de listas y compatibilidad TMDB/anime.

La comprobación pública acredita versión/HTTPS/PWA y shell offline. La observación autorizada del 15 de diciembre acredita lectura con sesión, una nota por episodio, calendario y una recomendación identificada como IA. No acredita por sí sola una regresión privada completa, entregabilidad de correo, recepción de push o instalación física.

El plan inicial tenía como objetivo el domingo 13; la entrega académica corresponde al **16 de diciembre de 2026**. [Alcance actual](scope.md), [matriz de aceptación y límites](acceptance-criteria.md), [registro de evidencia](../docs/qa/ast-056-documentacion.md).
