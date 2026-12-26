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

  // Datos de la reunión de inicio / convocatoria (solo fecha, sin hora fija)
  eventDateLabel: "Gran Inicio de Temporada",
  eventDateText: "Domingo 17 de Enero, 2027",
  eventTimeText: "", // Vacío a propósito para no mostrar hora por si cambia
  eventLocationText: "Iglesia Adventista López Mateos",
  eventAddressNote: "Convocatoria Especial de Bienvenida para Aspirantes a Guías Mayores",
  // Fecha ISO para la cuenta regresiva automática (Formato: YYYY-MM-DDTHH:MM:SS)
  countdownTargetISO: "2027-01-17T09:00:00-05:00",

  // Número de WhatsApp del Director / Secretario (con código de país, sin + ni espacios)
  // Ejemplo México: "529831234567". Si se deja vacío "", abrirá WhatsApp para elegir contacto.
  whatsappNumber: "",
  directorLabel: "la directiva del Club Eben-Ezer",

  // Código de país por defecto para teléfonos de aspirantes (México = "52")
  defaultCountryCode: "52",

  // Dashboard de Directivos (dashboard.html):
  // PIN de acceso para los directivos del club (cámbialo al que prefieras)
  dashboardPin: "2027",

  // URL de sincronización en la nube (Google Apps Script Web App):
  // Pega aquí el enlace "https://script.google.com/macros/s/.../exec" que obtienes
  // al publicar el archivo google-apps-script.gs en tu Google Sheet.
  // Mientras esté vacío "", guarda y lee registros locales de prueba en este navegador.
  backendUrl: "",

  // Logo propio del club (opcional):
  // Si luego agregas el escudo del Club Eben-Ezer en assets/logos/logo_club_ebenezer.png,
  // cambia null por "assets/logos/logo_club_ebenezer.png" y aparecerá automáticamente.
  clubCustomLogo: null,

  // Música de fondo (Canto Tema en MP3):
  audio: {
    trackUrl: "assets/audio/discipulo_13.mp3",
    startAtSeconds: 0,
    volume: 0.55,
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
