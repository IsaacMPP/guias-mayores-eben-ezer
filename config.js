/**
 * =====================================================================
 * CONFIGURACIÓN EDITABLE — INVITACIÓN ASPIRANTES A GUÍAS MAYORES
 * Club Eben-Ezer • Iglesia Adventista López Mateos
 * =====================================================================
 * Edita únicamente estos datos para actualizar fecha, lugar, WhatsApp
 * o agregar el logo propio del Club Eben-Ezer cuando lo tengas.
 */
window.INVITATION_CONFIG = {
  clubName: "Club Eben-Ezer",
  clubMeaning: "«Hasta aquí nos ayudó Jehová» — 1 Samuel 7:12",
  churchName: "Iglesia Adventista López Mateos",
  ministryName: "Ministerio de Guías Mayores • Jóvenes Adventistas",
  seasonYear: "2027",

  // Datos de la reunión de inicio / convocatoria (edítalos a tu fecha real)
  eventDateLabel: "Próximo Inicio de Temporada",
  eventDateText: "Sábado 16 de Enero, 2027",
  eventTimeText: "4:00 PM",
  eventLocationText: "Iglesia Adventista López Mateos",
  eventAddressNote: "Reunión Especial de Bienvenida e Inscripción de Aspirantes",
  // Fecha ISO para la cuenta regresiva automática (Formato: YYYY-MM-DDTHH:MM:SS)
  countdownTargetISO: "2027-01-16T16:00:00-05:00",

  // Número de WhatsApp del Director / Secretario (con código de país, sin + ni espacios)
  // Ejemplo México: "529831234567". Si se deja vacío "", abrirá WhatsApp para elegir contacto.
  whatsappNumber: "",
  directorLabel: "la directiva del Club Eben-Ezer",

  // Logo propio del club (opcional):
  // Si luego agregas el escudo del Club Eben-Ezer en assets/logos/logo_club_ebenezer.png,
  // cambia null por "assets/logos/logo_club_ebenezer.png" y aparecerá automáticamente.
  clubCustomLogo: null,

  // Música de fondo (Canto Tema en MP3):
  // 1. Copia tu archivo .mp3 dentro de la carpeta "assets/audio/" (ej. canto_tema.mp3)
  // 2. Escribe la ruta aquí abajo, por ejemplo: "assets/audio/canto_tema.mp3"
  // Si se deja vacío "", sonará el ambiente cinematográfico integrado.
  audio: {
    trackUrl: "assets/audio/discipulo_13.mp3",
    startAtSeconds: 0, // Puedes cambiarlo (ej. 42) para que arranque directo en el coro
    volume: 0.55,      // Volumen máximo entre 0.1 y 1.0
    loop: true
  },

  // Rutas de logos oficiales
  logos: {
    guiasMayores: "assets/logos/badge_guias_mayores.png",
    ja: "assets/logos/logo_ja_outlined.png",
    jaClassic: "assets/logos/logo_ja.png",
    iasd: "assets/logos/logo_iasd_white.png"
  }
};
