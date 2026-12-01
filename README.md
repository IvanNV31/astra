# Astra

Astra es una aplicación web para llevar un registro de las películas, series y anime que ves. Puedes organizar tu colección, anotar lo que quieres ver y guardar tus puntuaciones y reseñas.

## Etapa actual

La etapa actual se centra en construir un wireframe navegable para revisar las pantallas y los recorridos de Astra con datos de ejemplo.

El objetivo de las dos semanas es entregar la aplicación funcional con datos reales, backend, pruebas y despliegue. El wireframe es el primer corte de interfaz. El alcance incluye calendario; cine, red social, administración y Mundial quedan fuera.

El primer corte incluye Inicio, Mis listas, Por ver, Favoritas, Viendo, Descubrir, Calendario, Perfil y Configuración. También permite abrir una ficha, puntuar por título o temporada, crear listas y guardar títulos. El acceso es de demostración.

Configuración tiene nombre, @usuario, tema claro/oscuro y reducción de movimiento. Los cambios se guardan en este navegador. El catálogo y las fechas son ejemplos; todavía no hay autenticación ni servicios de catálogo conectados.

## Ejecutar

Requiere Node.js 24 o posterior.

```sh
npm ci
npm run dev
```

Abrir [Astra local](http://127.0.0.1:3000). El botón **Vistas** permite revisar los destinos implementados.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

`npm start` sirve la exportación de producción en [el puerto 4173](http://127.0.0.1:4173). No requiere variables de entorno para esta fase.

## Primer wireframe

- [Alcance del primer corte](docs/first-wireframe.md)
- [Validación y capturas](docs/qa/README.md)

## Documentación

- [Inventario de pantallas](specs/screens.md)
- [Alcance de entrega](specs/scope.md)
- [Plan de dos semanas](specs/ui-plan.md)
- [Backlog y enlaces a GitHub](specs/backlog.md)
- [AI Development Log](specs/ai-log.md)
- [Convenciones de trabajo](AGENTS.md)
