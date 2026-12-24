/**
 * Columnas de `Company` que nunca salen hacia el navegador, ni siquiera cifradas.
 * Para saber si una cuenta está configurada basta con `smtpHost` e `imapHost`.
 */
export const OMIT_MAIL_SECRETS = { smtpPass: true, imapPass: true } as const;
