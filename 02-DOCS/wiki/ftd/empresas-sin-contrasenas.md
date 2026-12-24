# Empresas: las contraseñas de correo no salen al navegador

## Intención
`GET /api/companies` devolvía todas las columnas de cada empresa, también `smtpPass` e `imapPass` (cifradas). El navegador no las necesita.

## Alcance
- `/api/companies` (leer, crear y editar) ya no lee esas dos columnas para responder.
- `/api/deals/[id]` tenía el mismo fallo: incluía la empresa entera. Arreglado igual.
- Para saber si una cuenta está configurada se usan `smtpHost` e `imapHost`, como hasta ahora. No hizo falta un campo nuevo.
- `smtp/test` responde en español y sin el error crudo del servidor. El correo de prueba también va en español.
- La lista de columnas está en `src/lib/company-safe.ts`.

## Tareas
- [x] Quitar los campos de las respuestas
- [x] Prueba que falla si vuelven (`src/lib/company-safe.test.ts`)
- [x] Mensajes de `smtp/test`

## Evidencia
- La prueba falla sin el arreglo y pasa con él.
- Navegador, base local: `/api/companies` y otras 12 rutas revisadas no contienen `smtpPass` ni `imapPass`.
- Base local, en una transacción deshecha: guardar con la contraseña en blanco conserva la anterior.
- **Sin probar**: mandar el correo de prueba real.

## Siguiente paso
Desplegar cuando se pida (push a `main`). Hasta entonces, producción sigue enviando esas columnas.
