# Convocatoria Oficial — Aspirantes a Guías Mayores (Club Eben-Ezer)

Página web interactiva con efectos **parallax**, medalla 3D, partículas estelares, sonido ambiental cinematográfico opcional, **generador de Pase Oficial de Aspirante en PNG (1080×1920)** y confirmación directa por **WhatsApp**.

## Cómo editar tus datos (fecha, hora, lugar, WhatsApp o escudo del club)

Abre el archivo `config.js` y cambia únicamente los valores que necesites:

- `eventDateText`: Fecha de la reunión de bienvenida / inicio.
- `eventTimeText`: Hora.
- `eventLocationText`: Lugar (ya viene configurado para **Iglesia Adventista López Mateos**).
- `countdownTargetISO`: Fecha y hora exactas para la cuenta regresiva automática.
- `whatsappNumber`: Tu número de WhatsApp con lada de país sin `+` ni espacios (ej. `"529831234567"`).
- `clubCustomLogo`: Si luego tienes el escudo del Club Eben-Ezer en PNG, guárdalo en `assets/logos/logo_club_ebenezer.png` y pon `"assets/logos/logo_club_ebenezer.png"`.
- `audio.trackUrl`: Para usar un **canto tema en MP3** en lugar del sonido ambiental, guarda tu `.mp3` en `assets/audio/canto_tema.mp3` y escribe `"assets/audio/canto_tema.mp3"`. Puedes ajustar `startAtSeconds` (para empezar directo en el coro) y `volume`.

## Cómo publicarla gratis para mandar por WhatsApp

Esta página es 100 % estática (HTML + CSS + JS) y no requiere servidor ni base de datos:

1. **Netlify Drop (1 minuto, sin código):** entra a https://app.netlify.com/drop y arrastra toda esta carpeta `invitacion-guias-mayores-eben-ezer`. Al instante te dará un enlace `https://...netlify.app` listo para compartir por WhatsApp.
2. **GitHub Pages / Cloudflare Pages / Vercel:** sube esta carpeta a un repositorio y actívalo como sitio estático.
