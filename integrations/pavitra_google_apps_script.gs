/**
 * PavitraAI Live Google Sheets Sync (Apps Script Web App)
 * Target Spreadsheet: PavitraAI_Live_Automation_Sheet
 * Spreadsheet ID: 1q2In5pNiYPAOJCiizvtgIzVGQenWknAooEv5Pl4-y7M
 *
 * How to activate (60 seconds):
 * 1. Open the Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire file and Save
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me (iam.dhanvantkumar@gmail.com)
 *    - Who has access: Anyone
 * 4. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 * 5. Paste into PavitraAI CRM -> Integrations -> Google Sheet Apps Script URL -> Save Settings
 */

var SPREADSHEET_ID = "1q2In5pNiYPAOJCiizvtgIzVGQenWknAooEv5Pl4-y7M";

function doPost(e) {
  try {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var body = JSON.parse(e.postData.contents || "{}");

    // Bulk CRM + Vertical sync handler
    if (body.event === "google_sheet_bulk_sync") {
      var total = 0;
      if (Array.isArray(body.leads)) total += upsertMany_(ss, "CRM_Leads", body.leads, "lead_id");
      if (Array.isArray(body.clinic_leads)) total += upsertMany_(ss, "Clinic_Leads", body.clinic_leads, "id");
      if (Array.isArray(body.clinic_appointments)) total += upsertMany_(ss, "Clinic_Appointments", body.clinic_appointments, "id");
      if (Array.isArray(body.gym_leads)) total += upsertMany_(ss, "Gym_Leads", body.gym_leads, "id");
      if (Array.isArray(body.gym_members)) total += upsertMany_(ss, "Gym_Members", body.gym_members, "id");
      appendWebhookLog_(ss, body.event, "all", "multi-tab", String(total) + " rows synced");
      return jsonOut_({ ok: true, synced: total });
    }

    // Single real-time event handler (CRM, Clinic, Gym, Landing Page)
    var tabName = String(body.target_tab || resolveTab_(body));
    var record = body.data && typeof body.data === "object" ? body.data : body;
    var keyField = tabName === "CRM_Leads" ? "lead_id" : "id";
    var rows = Array.isArray(record) ? record : [record];
    var count = upsertMany_(ss, tabName, rows, keyField);

    appendWebhookLog_(
      ss,
      String(body.event || "webhook_event"),
      String(body.vertical || "crm"),
      tabName,
      String(record.phone || record.lead_id || record.id || "")
    );

    return jsonOut_({ ok: true, tab: tabName, count: count });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function resolveTab_(body) {
  var ev = String(body.event || "").toLowerCase();
  if (ev.indexOf("clinic_appt") >= 0 || ev.indexOf("appointment") >= 0) return "Clinic_Appointments";
  if (ev.indexOf("clinic") >= 0) return "Clinic_Leads";
  if (ev.indexOf("gym_member") >= 0 || ev.indexOf("renewal") >= 0 || ev.indexOf("absentee") >= 0) return "Gym_Members";
  if (ev.indexOf("gym") >= 0) return "Gym_Leads";
  return "CRM_Leads";
}

function upsertMany_(ss, sheetName, rows, keyField) {
  if (!rows || !rows.length) return 0;
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return 0;
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return 0;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var keyIdx = headers.indexOf(keyField);
  var existing = {};

  if (sheet.getLastRow() > 1 && keyIdx >= 0) {
    var keys = sheet.getRange(2, keyIdx + 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (keys[i][0] !== "" && keys[i][0] !== null) existing[String(keys[i][0])] = i + 2;
    }
  }

  for (var r = 0; r < rows.length; r++) {
    var item = rows[r] || {};
    var vals = headers.map(function (h) {
      var v = item[h];
      if (v === undefined || v === null) return "";
      if (h === "phone" && String(v).charAt(0) === "+") return "'" + String(v);
      return v;
    });
    var keyVal = String(item[keyField] || "");
    if (keyVal && existing[keyVal]) {
      sheet.getRange(existing[keyVal], 1, 1, headers.length).setValues([vals]);
    } else {
      sheet.appendRow(vals);
    }
  }
  return rows.length;
}

function appendWebhookLog_(ss, eventName, vertical, tabName, summary) {
  var logSheet = ss.getSheetByName("Webhook_Logs");
  if (!logSheet) return;
  logSheet.appendRow([new Date().toISOString(), eventName, vertical, tabName, summary, "Synced"]);
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
