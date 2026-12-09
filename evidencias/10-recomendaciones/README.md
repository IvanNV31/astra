# AST-015 / AST-026 · recomendaciones

Capturas de Playwright en escritorio (1440 px) y móvil (Pixel 7). Cuentas temporales, Auth/PostgREST/RLS y Por ver locales reales. Los títulos, el catálogo y las respuestas de Gemini son fixtures explícitos; estas imágenes no acreditan generación alojada real. La UI muestra explicación, referencias a notas, ficha y acción persistida de Por ver.

Se comprobó ausencia de desbordamiento horizontal, apertura de ficha con teclado, Escape y recuperación de foco. El flujo también comprueba otra selección y que una respuesta pendiente de la cuenta anterior no se muestre después de cambiar de cuenta.

- [Escritorio](recommendations-desktop.png)
- [Móvil](recommendations-mobile.png)
- [Cuota agotada, escritorio](recommendations-basic-desktop.png)
- [Cuota agotada, móvil](recommendations-basic-mobile.png)

Contrato, configuración y límites: [docs/recommendations.md](../../docs/recommendations.md).

Las capturas de cuota agotada muestran el cambio automático a recomendaciones normales por tipo/género, etiquetadas sin IA. Se verifican apertura/cierre de ficha, guardado real local en Por ver y otra selección. La configuración de una clave Gemini de Free tier y la generación alojada real permanecen pendientes.
