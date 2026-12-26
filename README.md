# Convocatoria Oficial — Aspirantes a Guías Mayores (Club Eben-Ezer)

Página web 3D interactiva para **Aspirantes a Guías Mayores — Club Eben-Ezer (Iglesia Adventista López Mateos)** + **Panel Privado de Directivos (`dashboard.html`)** para llevar control de nombres, teléfonos de WhatsApp y quiénes ya fueron agregados al grupo del club.

## Enlaces en vivo (GitHub Pages)
- **Invitación para jóvenes:** https://isaacmpp.github.io/guias-mayores-eben-ezer/
- **Panel de Directivos (PIN por defecto `2027`):** https://isaacmpp.github.io/guias-mayores-eben-ezer/dashboard.html

## Cómo activar la sincronización en la nube (Google Sheets, 100 % gratis, 1 minuto)

GitHub Pages es estático, así que para que los directivos vean en tiempo real a los jóvenes que se registren desde **cualquier celular**, conecta una Hoja de Google:

1. Entra a https://sheets.new y nombra la hoja `Aspirantes Guías Mayores Eben-Ezer 2027`.
2. Ve al menú **Extensiones → Apps Script**.
3. Borra el texto de ejemplo y pega el contenido completo de `google-apps-script.gs`.
4. Guarda (`Ctrl+S`) y haz clic en **Implementar → Nueva implementación**.
5. Selecciona tipo **Aplicación web**:
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier persona
6. Autoriza, copia la URL que termina en `/exec` y pégala en `backendUrl` dentro de `config.js`.
7. Haz `git push` (o pásame el enlace aquí y yo lo conecto y publico en segundos).
