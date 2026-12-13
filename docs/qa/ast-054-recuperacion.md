# Recuperación de contraseña · AST-054

## Hallazgo

El 13 de diciembre de 2026 Iván indicó que no recordaba su contraseña. La consulta limitada de Auth mostró que su cuenta existente ya estaba confirmada: el código de confirmación de registro no es un mecanismo de recuperación. No había errores de Auth en las últimas 24 horas consultadas; eso no acredita entregabilidad SMTP.

La pantalla de acceso publicada no tenía «Olvidé mi contraseña». Se trabaja en el issue existente [AST-054](https://github.com/IvanNV31/astra/issues/54), sin crear otro.

## Cambio

- Acceso → «Olvidé mi contraseña» → correo → código de recuperación de ocho dígitos + nueva contraseña y repetición → acceso con la nueva contraseña.
- Aviso condicional, espera de 60 segundos y límites del servidor conservados.
- Tipo OTP `recovery`, comprobación de identidad y sesión separada en memoria; la sesión habitual no se activa por verificar el código de recuperación.
- Contraseña de 8–128 caracteres sin recortarla, coincidencia de repetición y mensajes seguros. Código y contraseñas se limpian después del intento.
- Plantilla española `supabase/templates/recovery.html` con `{{ .Token }}`. No cambia Confirm signup.

## Validación local

Pila nueva `astra-recovery-20261213`, API 58321, DB 58322 y correo 58324. Diez migraciones de la aplicación, Auth, Mailpit y datos locales reales. La pila `astra` existente se conserva. El config temporal se restaura al finalizar.

- Lint, tipos, build y **113 unitarias** correctos.
- 38/38 E2E de recuperación, registro y sesiones en móvil/escritorio.
- El correo de recuperación real llega a Mailpit y el código permite cambiar una contraseña ficticia desde la UI. La contraseña anterior se rechaza y la nueva funciona.
- Se rechazan códigos incorrectos y consumidos. Un fallo de red al solicitar conserva el correo y permite reintentar.
- No se persisten código, nueva contraseña ni sesión de recuperación en almacenamiento del navegador.
- **12/12 E2E finales** de recuperación y accesibilidad tras el último ajuste del mensaje de conexión. Auditorías automáticas sin violaciones en móvil/escritorio y cielos de día/tarde/noche; también se auditó el formulario con código y contraseñas.
- [Capturas](../../evidencias/15-recuperacion-contrasena/README.md) vacías de móvil/escritorio inspeccionadas visualmente. Los proveedores del catálogo en la auditoría privada son respuestas controladas.

Las pruebas se limitan a cuentas ficticias locales. No se ha cambiado la contraseña de Iván ni se ha enviado todavía un correo de recuperación de producción.

## Activación pendiente

Revisar e integrar el PR con CI en verde y publicar el frontend validado. Activar únicamente asunto/cuerpo de «Reset password» en `fwsbpmswvlgvqaccfisc` mediante config parcial; conservar SMTP, confirmación, longitud, límites, URLs y la plantilla de confirmación. No aplicar el config local completo.

Después, solicitar el código a la dirección indicada por Iván y comprobar recepción externa. La nueva contraseña la introduce y guarda Iván. La entrega local no acredita recepción en Gmail.
