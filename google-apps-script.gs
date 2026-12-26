/**
 * =====================================================================
 * BACKEND GRATUITO EN GOOGLE SHEETS PARA EL DASHBOARD DE DIRECTIVOS
 * Club de Guías Mayores Eben-Ezer — Iglesia Adventista López Mateos
 * =====================================================================
 * CÓMO ACTIVARLO EN 1 MINUTO (100 % GRATIS):
 * 1. Crea una Hoja de Cálculo nueva en Google Sheets (sheets.new)
 *    y ponle de título: "Aspirantes Guías Mayores Eben-Ezer 2027".
 * 2. En el menú superior ve a: Extensiones -> Apps Script.
 * 3. Borra el código de ejemplo y pega TODO este archivo.
 * 4. Guarda (Ctrl+S) y haz clic en: Implementar -> Nueva implementación.
 * 5. Tipo: "Aplicación web".
 *    - Ejecutar como: "Yo"
 *    - Quién tiene acceso: "Cualquier persona"
 * 6. Copia la URL que termina en "/exec" y pégala en "backendUrl"
 *    dentro de tu archivo config.js. ¡Listo!
 */

const SHEET_NAME = "Aspirantes";
const DASHBOARD_PIN = "2027"; // Debe coincidir con dashboardPin en config.js

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      "Folio",
      "Nombre",
      "Telefono",
      "TelefonoDigits",
      "Frase",
      "AgregadoGrupo",
      "FechaRegistro"
    ]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || "list";
  const pin = (e && e.parameter && e.parameter.pin) || "";

  if (action === "list") {
    if (pin !== DASHBOARD_PIN) {
      return jsonOut({ ok: false, error: "PIN inválido" });
    }
    const sheet = getOrCreateSheet();
    const values = sheet.getDataRange().getValues();
    const records = [];
    for (let i = values.length - 1; i >= 1; i--) {
      const row = values[i];
      if (!row[0] && !row[1]) continue;
      records.push({
        folio: String(row[0] || ""),
        nombre: String(row[1] || ""),
        telefono: String(row[2] || ""),
        telefonoDigits: String(row[3] || ""),
        frase: String(row[4] || ""),
        agregadoGrupo: row[5] === true || String(row[5]).toUpperCase() === "SI" || String(row[5]).toUpperCase() === "TRUE",
        fechaRegistro: String(row[6] || "")
      });
    }
    return jsonOut({ ok: true, records: records });
  }

  return jsonOut({ ok: true, status: "Club Eben-Ezer API activa" });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || "{}");
    const sheet = getOrCreateSheet();

    if (body.action === "create" && body.record) {
      const r = body.record;
      const values = sheet.getDataRange().getValues();
      // Evitar duplicados por mismo folio o mismo teléfono
      for (let i = 1; i < values.length; i++) {
        if (
          String(values[i][0]) === String(r.folio) ||
          (r.telefonoDigits && String(values[i][3]) === String(r.telefonoDigits))
        ) {
          sheet.getRange(i + 1, 2, 1, 4).setValues([[r.nombre, r.telefono, r.telefonoDigits, r.frase]]);
          return jsonOut({ ok: true, updated: true });
        }
      }
      sheet.appendRow([
        r.folio || "",
        r.nombre || "",
        r.telefono || "",
        r.telefonoDigits || "",
        r.frase || "",
        false,
        r.fechaRegistro || new Date().toISOString()
      ]);
      return jsonOut({ ok: true, created: true });
    }

    if (body.action === "toggle") {
      if (String(body.pin || "") !== DASHBOARD_PIN) {
        return jsonOut({ ok: false, error: "PIN inválido" });
      }
      const values = sheet.getDataRange().getValues();
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(body.folio)) {
          sheet.getRange(i + 1, 6).setValue(Boolean(body.agregadoGrupo));
          return jsonOut({ ok: true, updated: true });
        }
      }
      return jsonOut({ ok: false, error: "Folio no encontrado" });
    }

    return jsonOut({ ok: false, error: "Acción no reconocida" });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}
