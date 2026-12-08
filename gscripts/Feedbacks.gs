/**
 * Mapaso Elementary School portal feedback endpoint.
 * Bind to a dedicated Google Sheet and deploy as a Web App (execute as owner).
 * Script Properties: FEEDBACK_SPREADSHEET_ID, FIREBASE_WEB_API_KEY,
 * FIRESTORE_PROJECT_ID. Never put service-account credentials in this script.
 */
const FEEDBACK_TAB = "Feedback";
const FEEDBACK_HEADERS = ["Timestamp", "User ID", "Email", "Role", "Topic", "Rating", "Comments"];

function doGet(event) {
  const params = event && event.parameter || {};
  if (params.action === "pollResponse")
    return feedbackPollResponse_(params.nonce, params.callback);
  return feedbackJson_({ ok: true, data: { service: "Mapaso portal feedback", status: "ready" } });
}

function doPost(event) {
  const params = event && event.parameter || {};
  let nonce = String(params.nonce || "");
  try {
    const body = JSON.parse(params.payload || event && event.postData && event.postData.contents || "{}");
    nonce = String(body.nonce || nonce);
    if (body.action !== "submitFeedback") throw new Error("Unknown feedback action.");
    const identity = verifyFeedbackToken_(body.token);
    const payload = validateFeedback_(body);
    const sheet = feedbackSheet_();
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) throw new Error("Feedback service is busy. Please try again.");
    try {
      sheet.appendRow([new Date(), identity.uid, safeFeedbackCell_(identity.email), identity.role,
        payload.topic, payload.rating, safeFeedbackCell_(payload.message)]);
    } finally { lock.releaseLock(); }
    return feedbackResponse_({ ok: true, data: { saved: true } }, nonce);
  } catch (error) {
    return feedbackResponse_({ ok: false, error: error && error.message || "Unable to save feedback." }, nonce);
  }
}

function feedbackResponse_(value, nonce) {
  if (/^[A-Za-z0-9-]{30,80}$/.test(String(nonce || ""))) {
    try {
      CacheService.getScriptCache().put("gas-response:" + nonce, JSON.stringify(value), 120);
    } catch (error) {
      Logger.log("Could not cache Apps Script response: " + (error.message || error));
    }
  }
  return ContentService.createTextOutput("Request processed.")
    .setMimeType(ContentService.MimeType.TEXT);
}

function feedbackPollResponse_(nonce, callback) {
  const safeNonce = String(nonce || "");
  const callbackName = String(callback || "");
  if (!/^[A-Za-z0-9-]{30,80}$/.test(safeNonce) || !/^__gasResponse_[A-Fa-f0-9]{32}$/.test(callbackName))
    return ContentService.createTextOutput("/* Invalid response ticket. */")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  const cache = CacheService.getScriptCache();
  const key = "gas-response:" + safeNonce;
  const cached = cache.get(key);
  let response = { pending: true };
  if (cached) {
    cache.remove(key);
    try { response = JSON.parse(cached); }
    catch (error) { response = { ok: false, error: "The feedback response could not be read." }; }
  }
  const json = JSON.stringify(response)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return ContentService.createTextOutput(callbackName + "(" + json + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function feedbackJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function feedbackSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty("FEEDBACK_SPREADSHEET_ID");
  if (!id) throw new Error("Missing FEEDBACK_SPREADSHEET_ID Script Property.");
  const spreadsheet = SpreadsheetApp.openById(id);
  let sheet = spreadsheet.getSheetByName(FEEDBACK_TAB);
  if (!sheet) sheet = spreadsheet.insertSheet(FEEDBACK_TAB);
  const current = sheet.getRange(1, 1, 1, FEEDBACK_HEADERS.length).getDisplayValues()[0];
  if (!FEEDBACK_HEADERS.every((name, index) => current[index] === name)) {
    sheet.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setValues([FEEDBACK_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setFontWeight("bold");
  }
  return sheet;
}

function validateFeedback_(body) {
  const topics = ["School Reports", "Learning Materials", "HR Matters", "Account access", "Other"];
  const topic = String(body.topic || "").trim();
  const rating = Number(body.rating);
  const message = String(body.message || "").trim();
  if (!topics.includes(topic)) throw new Error("Choose a valid feedback topic.");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Rating must be from 1 to 5.");
  if (!message || message.length > 2000) throw new Error("Comments are required and must be 2,000 characters or fewer.");
  return { topic: topic, rating: rating, message: message.replace(/[\u0000-\u001f\u007f]/g, "") };
}

function verifyFeedbackToken_(token) {
  if (!token || String(token).length > 5000) throw new Error("Your session has expired. Sign in again.");
  const properties = PropertiesService.getScriptProperties();
  const key = properties.getProperty("FIREBASE_WEB_API_KEY");
  const project = properties.getProperty("FIRESTORE_PROJECT_ID");
  if (!key || !/^AIza[\w-]+$/.test(key)) throw new Error("Set FIREBASE_WEB_API_KEY to the Firebase web app API key.");
  if (!project || /^\d+$/.test(project)) throw new Error("Set FIRESTORE_PROJECT_ID to the Firebase project ID.");
  const response = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(key), {
    method: "post", contentType: "application/json", payload: JSON.stringify({ idToken: token }), muteHttpExceptions: true,
  });
  const result = JSON.parse(response.getContentText() || "{}");
  const user = result.users && result.users[0];
  if (response.getResponseCode() !== 200 || !user || !user.localId) throw new Error("Your session has expired. Sign in again.");
  const profileUrl = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/databases/(default)/documents/users/" + encodeURIComponent(user.localId);
  const profileResponse = UrlFetchApp.fetch(profileUrl, { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
  const profile = JSON.parse(profileResponse.getContentText() || "{}");
  if (profileResponse.getResponseCode() !== 200) throw new Error("No active staff profile was found.");
  const role = String(profile.fields && profile.fields.role && profile.fields.role.stringValue || "");
  if (!["teacher", "school_admin", "developer"].includes(role)) throw new Error("This account cannot submit portal feedback.");
  return { uid: user.localId, email: String(user.email || ""), role: role };
}

function safeFeedbackCell_(value) {
  const text = String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 2000);
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function setupFeedbackSheet() {
  feedbackSheet_();
  return "Feedback tab is ready.";
}
