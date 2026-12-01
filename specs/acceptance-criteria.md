# Criterios de aceptación de entrega

Los criterios por tarea están en `backlog.json` y en los issues existentes. Esta matriz valida el producto de extremo a extremo.

| Función | Criterio observable de cierre |
|---|---|
| Acceso | Una cuenta se registra, inicia/cierra sesión y conserva sesión al recargar; una cuenta no puede leer datos de otra |
| Catálogo | Buscar películas, series y anime devuelve datos reales de TMDB/AniList mediante backend, con carga/errores y caché |
| Ficha | Abre información del título correcto y refleja el estado personal de notas, favoritos y listas |
| Puntuación | Valida 1–5 con pasos de 0,5 y quitar nota; series/anime usan temporadas y promedio de notas existentes |
| Listas personales | Puntuadas, Por ver, Favoritas y listas propias mantienen los datos al recargar y entre sesiones |
| Compartir | Invitar por @usuario y aplicar permisos; un usuario externo no puede leer ni mutar la lista |
| Comparar | Para 2–5 participantes, mostrar notas individuales, promedio y máxima–mínima, sin convertir notas ausentes en cero |
| Recomendaciones | Leer notas reales, obtener candidatos, ordenarlos/explicarlos mediante LLM de servidor y manejar fallo o historial insuficiente |
| Calendario | Mes y agenda muestran fechas reales de títulos seguidos; seguir/quitar actualiza el conjunto y cada cuenta ve el suyo |
| PWA | Instalación y service worker correctos en HTTPS; shell sin conexión y estado de datos no disponibles explícitos |
| Configuración | Nombre/@usuario válidos, claro/oscuro neutros y reducir movimiento; sin opciones avanzadas |
| Calidad | Pruebas de reglas y RLS, recorrido E2E, CI en verde, despliegue verificado y documentación final coherente |

**Entrega terminada:** todos los flujos anteriores funcionan en la URL publicada con datos reales. Los mocks del wireframe son avances de interfaz y no sustituyen esta aceptación.
