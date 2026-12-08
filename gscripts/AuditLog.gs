/**
 * Mapaso Elementary School portal AuditLog service.
 *
 * Deploy separately as a Web App. Store these Script Properties:
 *   AUDIT_SPREADSHEET_ID
 *   FIRESTORE_PROJECT_ID
 *   FIREBASE_WEB_API_KEY
 *   FIREBASE_SERVICE_ACCOUNT_JSON
 *
 * This service also provisions and updates Firebase Authentication users and
 * their users/{uid} profile documents. Keep the service-account key private.
 *
 * Only allowlisted metadata is stored. Administrative changes include settings
 * and account assignments. Profile photos come from the authenticated profile.
 * Two identity columns are appended automatically; existing rows are preserved.
 */

const AUDIT_HEADERS = [
  "Timestamp",
  "User",
  "Action",
  "Sheet",
  "Record/ID",
  "Old Value",
  "New Value",
  "IP/Session",
  "User ID",
  "Profile Photo",
];
const AUDIT_PAGE_SIZE = 10;
const AUDIT_ACTIONS = [
  "LOGIN",
  "LOGOUT",
  "LEARNER_ADD",
  "LEARNER_UPDATE",
  "LEARNER_DELETE",
  "USER_ADD",
  "USER_UPDATE",
  "USER_DELETE",
  "ENROLLMENT_UPDATE",
  "LEARNERS_IMPORT",
  "LEARNER_MOVEMENT_CANCEL",
  "LEARNER_PROMOTE",
  "LEARNER_RETAIN",
  "SETTINGS_UPDATE",
  "SCHOOL_YEAR_ADD",
  "SCHOOL_YEAR_CURRENT",
  "SECTION_ADD",
  "SECTION_UPDATE",
  "SECTION_DELETE",
  "CURRICULUM_SUBJECT_ADD",
  "CURRICULUM_SUBJECT_DELETE",
  "CURRICULUM_UPDATE",
  "DATABASE_RESTORE",
  "FOLDER_ADD",
  "FOLDER_UPDATE",
  "FOLDER_DELETE",
  "FILE_UPLOAD",
  "FILE_DELETE",
  "HR_SECTION_ADD",
  "HR_FOLDER_ADD",
  "PROFILE_UPDATE",
  "LEAVE_FILE",
  "LEAVE_CANCEL",
  "LEAVE_UPDATE",
  "LEAVE_APPROVE",
  "LEAVE_DISAPPROVE",
  "LEAVE_DELETE",
  "LEAVE_SETTINGS_UPDATE",
  "LEAVE_CARD_ADD",
  "LEAVE_CARD_UPDATE",
  "LEAVE_CARD_DELETE",
  "LEAVE_SIGNATORIES_UPDATE",
  "PROPERTY_ADD",
  "PROPERTY_UPDATE",
  "PROPERTY_DELETE",
  "PROPERTY_IMPORT",
  "PROPERTY_RETURN",
  "PROPERTY_TRANSFER",
  "PROPERTY_DISPOSE",
  "PROPERTY_SETTINGS_UPDATE",
  "PERSONNEL_STATUS_UPDATE",
];
const AUDIT_STAFF_ACTIONS = [
  "LEARNER_ADD",
  "LEARNER_UPDATE",
  "LEARNER_DELETE",
  "ENROLLMENT_UPDATE",
  "LEARNER_MOVEMENT_CANCEL",
  "LEARNER_PROMOTE",
  "LEARNER_RETAIN",
  "FILE_UPLOAD",
  "HR_SECTION_ADD",
  "HR_FOLDER_ADD",
  "PROFILE_UPDATE",
  // Staff file and cancel their own leave; administrators may file too.
  "LEAVE_FILE",
  "LEAVE_CANCEL",
];
const AUDIT_ADMIN_ACTIONS = [
  "LEARNERS_IMPORT",
  "USER_ADD",
  "USER_UPDATE",
  "USER_DELETE",
  "SETTINGS_UPDATE",
  "SCHOOL_YEAR_ADD",
  "SCHOOL_YEAR_CURRENT",
  "SECTION_ADD",
  "SECTION_UPDATE",
  "SECTION_DELETE",
  "CURRICULUM_SUBJECT_ADD",
  "CURRICULUM_SUBJECT_DELETE",
  "CURRICULUM_UPDATE",
  "DATABASE_RESTORE",
  "FOLDER_ADD",
  "FOLDER_UPDATE",
  "FOLDER_DELETE",
  "FILE_DELETE",
  "LEAVE_UPDATE",
  "LEAVE_APPROVE",
  "LEAVE_DISAPPROVE",
  "LEAVE_DELETE",
  "LEAVE_SETTINGS_UPDATE",
  "LEAVE_CARD_ADD",
  "LEAVE_CARD_UPDATE",
  "LEAVE_CARD_DELETE",
  "LEAVE_SIGNATORIES_UPDATE",
  "PROPERTY_ADD",
  "PROPERTY_UPDATE",
  "PROPERTY_DELETE",
  "PROPERTY_IMPORT",
  "PROPERTY_RETURN",
  "PROPERTY_TRANSFER",
  "PROPERTY_DISPOSE",
  "PROPERTY_SETTINGS_UPDATE",
  "PERSONNEL_STATUS_UPDATE",
];
const AUDIT_SAFE_FIELDS = [
  "schoolYear",
  "gradeLevel",
  "section",
  "gender",
  "enrollmentStatus",
  "eosyStatus",
  "transferType",
  "transferDate",
  "role",
  "status",
  "name",
  "kind",
  "sectionTitle",
  "folderName",
  "fileName",
  "mimeType",
  "size",
  // Leave events. Illness, place, remarks, reasons and salary are never logged.
  "staffName",
  "leaveType",
  "from",
  "to",
  "days",
];

function doGet(event) {
  try {
    const params = event.parameter || {};
    if (params.action === "pollResponse")
      return auditPollResponse_(params.nonce, params.callback);
    const auth = authorizeAudit_(params.token);
    if (!["developer", "school_admin"].includes(auth.role))
      throw new Error("Only a School Admin can view administrator data.");
    if (params.action === "getAuditLogs")
      return jsonAudit_({ ok: true, data: readAuditLogs_(params.page) });
    if (params.action === "getFirestoreUsage")
      return jsonAudit_({ ok: true, data: readFirestoreUsage_() });
    throw new Error("Unknown audit action.");
  } catch (error) {
    return jsonAudit_({
      ok: false,
      error: error.message || "Audit request failed.",
    });
  }
}

function doPost(event) {
  const params = event && event.parameter || {};
  let nonce = String(params.nonce || "");
  try {
    const body = JSON.parse(params.payload || event.postData && event.postData.contents || "{}");
    nonce = String(body.nonce || nonce);
    const auth = authorizeAudit_(body.token);
    if (body.action === "deleteAuthUsers")
      return auditResponse_(deleteManagedUsers_(auth, body.userIds), nonce);
    if (body.action === "createUser") return auditResponse_(manageFirebaseUser_(auth, "create", body), nonce);
    if (body.action === "updateUser") return auditResponse_(manageFirebaseUser_(auth, "update", body), nonce);
    if (body.action === "deleteUsers") return auditResponse_(deleteManagedUsers_(auth, body.userIds), nonce);
    if (body.action !== "recordAuditEvent")
      throw new Error("Unknown audit action.");
    const action = String(body.auditAction || "")
      .trim()
      .toUpperCase();
    if (!AUDIT_ACTIONS.includes(action))
      throw new Error("That audit event is not allowed.");
    // The role comes from the authenticated Firestore profile, never the body.
    // Return before opening the spreadsheet, including for LOGIN and LOGOUT.
    if (auth.role === "developer")
      return auditResponse_({ ok: true, data: { recorded: false } }, nonce);
    if (AUDIT_ADMIN_ACTIONS.includes(action) && auth.role !== "school_admin")
      throw new Error("Only a School Admin can record this event.");
    if (
      AUDIT_STAFF_ACTIONS.includes(action) &&
      !["school_admin", "teacher"].includes(auth.role)
    )
      throw new Error("You are not allowed to record this event.");
    appendAuditLog_(auth, action, body);
    return auditResponse_({ ok: true, data: { recorded: true } }, nonce);
  } catch (error) {
    return auditResponse_({
      ok: false,
      error: error.message || "Audit event failed.",
    }, nonce);
  }
}

function auditResponse_(value, nonce) {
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

function auditPollResponse_(nonce, callback) {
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
    catch (error) { response = { ok: false, error: "The Apps Script response could not be read." }; }
  }
  const json = JSON.stringify(response)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return ContentService.createTextOutput(callbackName + "(" + json + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function deleteManagedUsers_(auth, userIds) {
  requireManager_(auth);
  const ids = validatedUserIds_(userIds, auth.uid);
  ids.forEach(function (uid) { assertManageableAuditUser_(uid, undefined, auth.role); });
  const deletedUserIds = [];
  const failed = [];
  const auditWarnings = [];
  ids.forEach(function (uid) {
    try {
      deleteFirebaseAuthUser_(uid);
      deleteUserPersonalData_(uid);
      deleteFirestoreProfile_(uid);
      deletedUserIds.push(uid);
      const auditWarning = appendUserAuditSafely_(auth, "USER_DELETE", {
        sheet: "users", recordId: uid, oldValue: { uid: uid }, newValue: { status: "deleted" },
      });
      if (auditWarning) auditWarnings.push(auditWarning);
    } catch (error) {
      failed.push({ uid: uid, error: error.message || "Could not delete this account." });
    }
  });
  return { ok: true, data: { deleted: deletedUserIds.length, deletedUserIds: deletedUserIds, failed: failed, auditWarnings: auditWarnings } };
}

function manageFirebaseUser_(auth, mode, body) {
  requireManager_(auth);
  const input = body.user || body;
  const name = userNameParts_(input);
  const username = name.fullName;
  const email = auditText_(input.email, 254).toLowerCase();
  const role = auditText_(input.role, 32);
  const photoURL = userPhotoPath_(input.photoURL);
  // "position" replaced "rank"; older portal builds still send rank.
  const position = auditText_(input.position != null ? input.position : input.rank, 120);
  const advisory = auditText_(input.advisory, 120);
  // Monthly salary for CS Form 6. Pay data: never written to the audit sheet.
  const salary = auditText_(input.salary, 40);
  const designation = Array.isArray(input.designation)
    ? input.designation.slice(0, 20).map(function (item) { return auditText_(item, 120); }).filter(Boolean)
    : [];
  if (!username) throw new Error("Enter the first and last name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (!["school_admin", "teacher"].includes(role) && !(auth.role === "developer" && role === "developer"))
    throw new Error("This account role is not available to your account.");
  let uid = "";
  if (mode === "create") {
    const password = String(input.temporaryPassword || "");
    if (password.length < 6 || password.length > 128) throw new Error("Temporary password must be 6 to 128 characters.");
    const result = firebaseCreateUser_(email, password, username);
    uid = String(result.localId || "");
    if (!uid) throw new Error("Firebase did not return the new account ID.");
  } else {
    uid = auditText_(input.uid, 128);
    if (!uid) throw new Error("A user ID is required for an account update.");
    if (uid === auth.uid && role !== auth.role) throw new Error("You cannot change your own access role.");
    assertManageableAuditUser_(uid, undefined, auth.role);
    firebaseUpdateUser_(uid, email, username, input.temporaryPassword);
  }
  const now = new Date().toISOString();
  const profile = {
    email: email, username: username, displayName: username,
    firstName: name.firstName, middleName: name.middleName, middleInitial: name.middleInitial, lastName: name.lastName, role: role,
    photoURL: photoURL, position: position, salary: salary, advisory: advisory, designation: designation,
    updatedAt: now,
  };
  if (mode === "create") profile.createdAt = now;
  try {
    writeFirestoreProfile_(uid, profile, ["rank"]);
  } catch (error) {
    if (mode === "create") {
      try { deleteFirebaseAuthUser_(uid); } catch (ignored) {}
    }
    throw new Error("Firebase Authentication was updated, but the Firestore profile could not be saved: " + error.message);
  }
  const auditWarning = appendUserAuditSafely_(auth, mode === "create" ? "USER_ADD" : "USER_UPDATE", {
    sheet: "users", recordId: uid, newValue: { name: username, email: email, role: role },
  });
  return { ok: true, data: { uid: uid, profile: profile, auditWarning: auditWarning } };
}

// Do not report a completed Auth/Firestore change as failed just because the
// optional audit spreadsheet append failed after the account was already saved.
function appendUserAuditSafely_(auth, action, event) {
  try {
    appendAuditLog_(auth, action, event);
    return "";
  } catch (error) {
    const message = error.message || "The audit spreadsheet could not be updated.";
    Logger.log("Account operation succeeded, but audit logging failed: " + message);
    return "The account change succeeded, but its audit entry could not be written: " + message;
  }
}

// Same rules as src/lib/personName.ts. The full name is "First M. Last", with the
// initial taken from the full middle name. Requests without name parts (an older
// portal build) fall back to username and clear the parts, so they never disagree
// with displayName. Builds that send only middleInitial keep working.
function userNameParts_(input) {
  const collapse = function (value, max) { return auditText_(value, 200).replace(/\s+/g, " ").slice(0, max).trim(); };
  const toInitial = function (value) { return value.replace(/[^\p{L}]/gu, "").toUpperCase().slice(0, 3); };
  const firstName = collapse(input.firstName, 60);
  const lastName = collapse(input.lastName, 60);
  if (!firstName && !lastName) {
    return { fullName: collapse(input.username, 100), firstName: "", middleName: "", middleInitial: "", lastName: "" };
  }
  const valid = /^[\p{L}][\p{L}\p{M} .'’-]*$/u;
  if (!firstName || !lastName) throw new Error("Enter the first and last name.");
  if (!valid.test(firstName) || !valid.test(lastName))
    throw new Error("Names can contain only letters, spaces, periods, hyphens and apostrophes.");
  let middle = collapse(input.middleName, 60);
  // "D", "D.", "MA." or "D.P." is an initial only, not a middle name.
  const initialOnly = /^(\p{L}|\p{L}{1,3}\.|(\p{L}\.){1,3})$/u.test(middle);
  let middleInitial;
  if (middle && !initialOnly) {
    if (!valid.test(middle)) throw new Error("Names can contain only letters, spaces, periods, hyphens and apostrophes.");
    middleInitial = toInitial(middle.split(" ").map(function (word) { return word.replace(/[^\p{L}]/gu, "").charAt(0); }).join(""));
  } else {
    const rawInitial = middle || auditText_(input.middleInitial, 10);
    if (/[^\p{L}.\s]/u.test(rawInitial)) throw new Error("The middle initial can contain only letters.");
    middleInitial = toInitial(rawInitial);
    middle = "";
  }
  const fullName = [firstName, middleInitial ? middleInitial + "." : "", lastName].filter(Boolean).join(" ");
  return { fullName: fullName.slice(0, 100), firstName: firstName, middleName: middle, middleInitial: middleInitial, lastName: lastName };
}

function requireManager_(auth) {
  if (!["school_admin", "developer"].includes(auth.role)) throw new Error("Only an administrator can manage accounts.");
}

function userPhotoPath_(value) {
  const path = auditText_(value, 2048);
  return /^\/assets\/[a-zA-Z0-9._/-]+$/.test(path) || /^https:\/\/[^\s]+$/i.test(path) ? path : "";
}

function validatedUserIds_(userIds, currentUid) {
  if (!Array.isArray(userIds) || !userIds.length || userIds.length > 100) throw new Error("Select between 1 and 100 user accounts.");
  const ids = [...new Set(userIds.map(function (id) { return typeof id === "string" ? id.trim() : ""; }))];
  if (ids.some(function (id) { return !id || id.length > 128 || id.includes("/"); })) throw new Error("One or more user IDs are invalid.");
  if (ids.includes(currentUid)) throw new Error("You cannot delete your own account.");
  return ids;
}

function firebaseCreateUser_(email, password, username) {
  const project = encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"));
  const url = "https://identitytoolkit.googleapis.com/v1/projects/" + project + "/accounts?key=" + encodeURIComponent(auditProperty_("FIREBASE_WEB_API_KEY"));
  const response = UrlFetchApp.fetch(url, { method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + firebaseAdminAccessToken_() }, payload: JSON.stringify({ email: email, password: password, displayName: username }), muteHttpExceptions: true });
  const result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200 || !result.localId) {
    const message = result.error && result.error.message || "Firebase rejected account creation.";
    throw new Error(message.replace(/EMAIL_EXISTS/g, "That email already has a Firebase account.").replace(/WEAK_PASSWORD/g, "Choose a stronger temporary password."));
  }
  return result;
}

function firebaseUpdateUser_(uid, email, username, temporaryPassword) {
  const payload = { localId: uid, email: email, displayName: username, returnSecureToken: false };
  if (temporaryPassword) {
    if (String(temporaryPassword).length < 6 || String(temporaryPassword).length > 128) throw new Error("Temporary password must be 6 to 128 characters.");
    payload.password = String(temporaryPassword);
  }
  const response = UrlFetchApp.fetch("https://identitytoolkit.googleapis.com/v1/projects/" + encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID")) + "/accounts:update", {
    method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + firebaseAdminAccessToken_() }, payload: JSON.stringify(payload), muteHttpExceptions: true,
  });
  const result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200) {
    const message = result.error && result.error.message || "Firebase rejected the account update.";
    if (message.includes("INSUFFICIENT_PERMISSION") || message.includes("PERMISSION_DENIED") || response.getResponseCode() === 403)
      throw new Error("The Firebase service account cannot update Authentication users. Grant it Firebase Authentication Admin (roles/firebaseauth.admin), then redeploy this Apps Script web app.");
    if (message.includes("EMAIL_EXISTS")) throw new Error("That email already belongs to another Firebase account.");
    if (message.includes("USER_NOT_FOUND")) throw new Error("The Firebase Authentication account no longer exists.");
    throw new Error("Could not update Firebase account " + uid + ": " + message);
  }
}

function firestoreValue_(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue_) } };
  if (typeof value === "object") {
    const fields = {};
    Object.keys(value).forEach(function (key) { fields[key] = firestoreValue_(value[key]); });
    return { mapValue: { fields: fields } };
  }
  return { stringValue: String(value) };
}

// Fields named in removeFields are in the update mask but not in the body,
// which tells Firestore to delete them (e.g. the retired "rank").
function writeFirestoreProfile_(uid, profile, removeFields) {
  const project = encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"));
  const masks = Object.keys(profile).concat(removeFields || []).map(function (key) { return "updateMask.fieldPaths=" + encodeURIComponent(key); }).join("&");
  const fields = {};
  Object.keys(profile).forEach(function (key) { fields[key] = firestoreValue_(profile[key]); });
  const url = "https://firestore.googleapis.com/v1/projects/" + project + "/databases/(default)/documents/users/" + encodeURIComponent(uid) + "?" + masks;
  const response = UrlFetchApp.fetch(url, { method: "patch", contentType: "application/json", headers: { Authorization: "Bearer " + firebaseAdminAccessToken_("https://www.googleapis.com/auth/datastore") }, payload: JSON.stringify({ fields: fields }), muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error(response.getContentText() || "Firestore rejected the profile write.");
}

function deleteFirestoreProfile_(uid) {
  const project = encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"));
  const response = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + project + "/databases/(default)/documents/users/" + encodeURIComponent(uid), {
    method: "delete", headers: { Authorization: "Bearer " + firebaseAdminAccessToken_("https://www.googleapis.com/auth/datastore") }, muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200 && response.getResponseCode() !== 404) throw new Error("Could not remove the deleted user's Firestore profile.");
}

// Personal state under users/{uid} that goes with the account. Leave card
// records (leaveCard, leaveCardEntries) are official CS Form 6 records and are
// kept on purpose. Firestore does not delete subcollections with their parent.
// Keep in sync with src/lib/firestorePaths.ts and FIRESTORE.md.
const USER_PERSONAL_DOCS_ = ["preferences/portal", "activity/session"];

function deleteUserPersonalData_(uid) {
  const project = encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"));
  const token = firebaseAdminAccessToken_("https://www.googleapis.com/auth/datastore");
  USER_PERSONAL_DOCS_.forEach(function (path) {
    const response = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + project + "/databases/(default)/documents/users/" + encodeURIComponent(uid) + "/" + path, {
      method: "delete", headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true,
    });
    if (response.getResponseCode() !== 200 && response.getResponseCode() !== 404)
      throw new Error("Could not remove the deleted user's " + path.split("/")[0] + ".");
  });
}

function assertManageableAuditUser_(uid, idToken, actorRole) {
  const bearer = idToken || firebaseAdminAccessToken_("https://www.googleapis.com/auth/datastore");
  const response = UrlFetchApp.fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"))}/databases/(default)/documents/users/${encodeURIComponent(uid)}`,
    { headers: { Authorization: `Bearer ${bearer}` }, muteHttpExceptions: true },
  );
  if (response.getResponseCode() === 404) return;
  if (response.getResponseCode() !== 200)
    throw new Error("Could not verify the target account's Firestore profile. No accounts were deleted.");
  const profile = JSON.parse(response.getContentText() || "{}");
  if (firestoreString_(profile.fields && profile.fields.role) === "developer" && actorRole !== "developer")
    throw new Error("Only a Developer can manage Developer accounts.");
}

function deleteFirebaseAuthUser_(uid) {
  const response = UrlFetchApp.fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"))}/accounts:delete`,
    {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: `Bearer ${firebaseAdminAccessToken_()}` },
      payload: JSON.stringify({ localId: uid }),
      muteHttpExceptions: true,
    },
  );
  const result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200) {
    const message =
      result.error && result.error.message
        ? result.error.message
        : "Firebase Authentication rejected the deletion.";
    // The Firestore profile can outlive its Auth account (for example after a
    // manual Firebase-console deletion). Treat that state as already removed
    // so admin cleanup can still delete the stale profile document.
    if (message.includes("USER_NOT_FOUND")) return;
    if (
      message.includes("INSUFFICIENT_PERMISSION") ||
      response.getResponseCode() === 403
    ) {
      throw new Error(
        "The Firebase service account cannot delete Authentication users. Grant it Firebase Authentication Admin (roles/firebaseauth.admin), then redeploy this Apps Script web app.",
      );
    }
    throw new Error(`Could not delete Firebase account ${uid}: ${message}`);
  }
}

function firebaseAdminAccessToken_() {
  let serviceAccount;
  try {
    serviceAccount = JSON.parse(
      auditProperty_("FIREBASE_SERVICE_ACCOUNT_JSON"),
    );
  } catch (error) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service-account JSON.",
    );
  }
  if (!serviceAccount.client_email || !serviceAccount.private_key)
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON is missing client_email or private_key.",
    );
  const header = base64Url_(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const claim = base64Url_(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: arguments.length
        ? arguments[0]
        : "https://www.googleapis.com/auth/identitytoolkit",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signature = Utilities.base64EncodeWebSafe(
    Utilities.computeRsaSha256Signature(unsigned, serviceAccount.private_key),
  ).replace(/=+$/, "");
  const response = UrlFetchApp.fetch("https://oauth2.googleapis.com/token", {
    method: "post",
    contentType: "application/x-www-form-urlencoded",
    payload: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    },
    muteHttpExceptions: true,
  });
  const result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200 || !result.access_token)
    throw new Error("Could not obtain a Firebase Admin access token.");
  return result.access_token;
}

function readFirestoreUsage_() {
  const end = new Date();
  const start = new Date(end.getTime() - 14 * 24 * 60 * 60 * 1000);
  const metrics = {
    reads: "firestore.googleapis.com/document/read_ops_count",
    writes: "firestore.googleapis.com/document/write_ops_count",
    deletes: "firestore.googleapis.com/document/delete_ops_count",
  };
  const usage = {};
  Object.entries(metrics).forEach(([key, metric]) => {
    usage[key] = readMetricSeries_(metric, start, end);
  });
  return {
    plan: "Spark free tier",
    limits: { reads: 50000, writes: 20000, deletes: 20000 },
    days: mergeUsageDays_(usage),
    refreshedAt: new Date().toISOString(),
    nextResetAt: nextPacificMidnight_().toISOString(),
  };
}

function readMetricSeries_(metricType, start, end) {
  const configuredProjectId = auditProperty_("FIRESTORE_PROJECT_ID").trim();
  if (!configuredProjectId) {
    throw new Error(
      "FIRESTORE_PROJECT_ID is missing. Set it to this school's Firebase project ID.",
    );
  }
  if (/^\d+$/.test(configuredProjectId)) {
    throw new Error(
      "FIRESTORE_PROJECT_ID must be the project ID, not the numeric project number or messaging sender ID.",
    );
  }
  const projectId = encodeURIComponent(configuredProjectId);
  const params = [
    `filter=${encodeURIComponent(`metric.type="${metricType}"`)}`,
    `interval.startTime=${encodeURIComponent(start.toISOString())}`,
    `interval.endTime=${encodeURIComponent(end.toISOString())}`,
    "aggregation.alignmentPeriod=86400s",
    "aggregation.perSeriesAligner=ALIGN_SUM",
    "aggregation.crossSeriesReducer=REDUCE_SUM",
    "pageSize=1000",
  ].join("&");
  const response = UrlFetchApp.fetch(
    `https://monitoring.googleapis.com/v3/projects/${projectId}/timeSeries?${params}`,
    {
      headers: {
        Authorization: `Bearer ${firebaseAdminAccessToken_("https://www.googleapis.com/auth/cloud-platform")}`,
      },
      muteHttpExceptions: true,
    },
  );
  const result = JSON.parse(response.getContentText() || "{}");
  if (response.getResponseCode() !== 200) {
    const message =
      result.error && result.error.message
        ? result.error.message
        : "Cloud Monitoring rejected the usage request.";
    throw new Error(message);
  }
  const totals = {};
  (result.timeSeries || []).forEach((series) =>
    (series.points || []).forEach((point) => {
      const date = String(point.interval?.endTime || "").slice(0, 10);
      if (date)
        totals[date] =
          (totals[date] || 0) +
          Number(point.value?.int64Value || point.value?.doubleValue || 0);
    }),
  );
  return totals;
}

function mergeUsageDays_(usage) {
  const dates = new Set([
    ...Object.values(usage).flatMap((values) => Object.keys(values)),
  ]);
  return [...dates].sort().map((date) => ({
    date,
    reads: usage.reads[date] || 0,
    writes: usage.writes[date] || 0,
    deletes: usage.deletes[date] || 0,
  }));
}

function nextPacificMidnight_() {
  const now = new Date();
  const pacificDate = Utilities.formatDate(
    now,
    "America/Los_Angeles",
    "yyyy-MM-dd",
  );
  const tomorrow = new Date(`${pacificDate}T00:00:00-08:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow;
}

function base64Url_(value) {
  return Utilities.base64EncodeWebSafe(value).replace(/=+$/, "");
}

function jsonAudit_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function auditProperty_(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) throw new Error(`Missing ${name} Script Property.`);
  if (name === "FIREBASE_WEB_API_KEY" && /PRIVATE KEY|BEGIN|END/.test(value)) {
    throw new Error(
      "FIREBASE_WEB_API_KEY is misconfigured. Use the Firebase Web app apiKey (starts with AIza), not the service-account private key.",
    );
  }
  return value;
}

function authorizeAudit_(idToken) {
  if (!idToken || String(idToken).length > 5000)
    throw new Error("Missing or invalid Firebase token.");
  const webApiKey = auditProperty_("FIREBASE_WEB_API_KEY").trim();
  if (!/^AIza[\w-]+$/.test(webApiKey))
    throw new Error(
      "FIREBASE_WEB_API_KEY must be the Firebase Web app apiKey, not a private key or service-account credential.",
    );
  const response = UrlFetchApp.fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
    {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ idToken }),
      muteHttpExceptions: true,
    },
  );
  const result = JSON.parse(response.getContentText() || "{}");
  const user = result.users && result.users[0];
  if (response.getResponseCode() !== 200 || !user || !user.localId)
    throw firebaseAuthFailure_(response.getResponseCode(), result);
  const profileUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(auditProperty_("FIRESTORE_PROJECT_ID"))}/databases/(default)/documents/users/${encodeURIComponent(user.localId)}`;
  const profileResponse = UrlFetchApp.fetch(profileUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
    muteHttpExceptions: true,
  });
  const profile = JSON.parse(profileResponse.getContentText() || "{}");
  if (profileResponse.getResponseCode() !== 200 || !profile.fields)
    throw new Error("No authorized Firestore profile found.");
  const role = firestoreString_(profile.fields.role);
  const status = firestoreString_(profile.fields.status).toLowerCase();
  if (status && status !== "active") throw new Error("Your account is not active.");
  return { uid: user.localId, email: user.email || "", role: role.toLowerCase().replace(/\s+/g, "_"), photoURL: auditPhotoURL_(firestoreString_(profile.fields.photoURL)) };
}

function firebaseAuthFailure_(httpStatus, result) {
  const code = String(result.error && result.error.message || "UNKNOWN_ERROR")
    .split(/[:\s]/)[0]
    .slice(0, 80);
  const guidance = {
    API_KEY_INVALID: "Verify FIREBASE_WEB_API_KEY is the apiKey from this school's Firebase Web App.",
    API_KEY_SERVICE_BLOCKED: "Check that the Firebase API key permits Identity Toolkit API requests from Apps Script.",
    INVALID_ID_TOKEN: "The sign-in token was rejected; sign out and sign in again, then retry.",
    USER_DISABLED: "This Firebase Authentication account is disabled.",
    USER_NOT_FOUND: "The Firebase Authentication account was not found.",
    PROJECT_NOT_FOUND: "Verify the Firebase API key and FIRESTORE_PROJECT_ID refer to the same school project.",
  }[code];
  return new Error(
    `Firebase authentication failed (${code}, HTTP ${httpStatus}). ${guidance || "Verify the school's Firebase API key and sign-in session."}`,
  );
}

function firestoreString_(field) {
  if (!field) return "";
  return (
    field.stringValue || String(field.integerValue || field.booleanValue || "")
  );
}

function auditText_(value, maxLength) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

function auditId_(value) {
  return auditText_(value, 300).replace(/[^a-zA-Z0-9._:@,|/\- ]/g, "");
}

// Additional fields apply only to administrative events, never learner profiles.
const AUDIT_ADMIN_FIELDS = [
  "name", "email", "teacherAssignment", "teacherAssignments", "teacherAssignmentSchoolYear", "teacherName", "adviser",
  "sourceYear", "copiedSections", "copiedCurriculumGrades", "copiedGradingLevels", "copiedTeacherAssignments", "preservedTeacherAssignments",
  "subjectId", "subjectIds", "label", "trashConfg", "canParentAccess", "canPromoteStudents", "roundType",
  "termCount", "passingThreshold", "gradeLevels", "gradingType", "letterScale", "letter", "min", "max", "finalGradeMode",
  "activeTemplate", "gradeTemplates", "attendanceMonths", "attendanceRows", "id",
  "mode", "restored", "removed", "skipped", "kind", "sectionTitle", "folderName", "fileName", "mimeType", "size",
  "group", "chargeTo", "date", "particulars", "creditAsOf", "accrual", "changed",
  // Property Custodian events.
  "propertyNo", "article", "officer", "condition", "count", "purpose",
  // Personnel Records events.
  "effectiveDate",
];

function auditPhotoURL_(value) {
  const url = auditText_(value, 2048);
  return /^https:\/\/[^\s]+$/i.test(url) ? url : "";
}

function auditValue_(value, action) {
  if (value == null || value === "") return "";
  let parsed = value;
  if (typeof value === "string") {
    try { parsed = JSON.parse(value); }
    catch (error) { return auditText_(value, 300); }
  }
  const adminEvent = AUDIT_ADMIN_ACTIONS.includes(action);
  const allowed = AUDIT_SAFE_FIELDS.concat(adminEvent ? AUDIT_ADMIN_FIELDS : []);
  function sanitize(value, depth, parent) {
    if (depth > 6) return "[omitted]";
    if (value == null || typeof value === "boolean" || typeof value === "number") return value;
    if (typeof value !== "object") return auditText_(value, 160);
    if (Array.isArray(value)) return value.slice(0, 100).map((item) => sanitize(item, depth + 1, parent));
    const safe = {};
    Object.keys(value).slice(0, 100).forEach((key) => {
      const gradeKey = adminEvent && ["gradeLevels", "gradeTemplates"].includes(parent) && /^(kinder|grade[1-6])$/.test(key);
      if (allowed.includes(key) || gradeKey) safe[key] = sanitize(value[key], depth + 1, key);
    });
    return safe;
  }
  if (typeof parsed !== "object" || Array.isArray(parsed)) return auditText_(parsed, 300);
  const result = JSON.stringify(sanitize(parsed, 0, ""));
  // Keep JSON valid so reads can apply the same redaction again.
  return result.length <= 30000 ? result : JSON.stringify({ status: "Audit details exceed the storage limit" });
}

function auditSheet_(value) {
  const label = auditText_(value, 100);
  return /^(learners|dropout|transferredOut|users|sections|schoolYears|settings|enrollment|audit|documentSections|documentFolders|documentSubmissions|leaveApplications|leaveProfiles|leaveCardEntries|leaveSettings|propertyItems|propertySettings|personnel)([_a-zA-Z0-9-]*)$/i.test(
    label,
  )
    ? label
    : "application";
}

function auditSpreadsheet_() {
  return SpreadsheetApp.openById(auditProperty_("AUDIT_SPREADSHEET_ID"));
}

function auditSheetObject_() {
  const spreadsheet = auditSpreadsheet_();
  let sheet = spreadsheet.getSheetByName("AuditLog");
  if (!sheet) sheet = spreadsheet.insertSheet("AuditLog");
  const headers = sheet
    .getRange(1, 1, 1, AUDIT_HEADERS.length)
    .getValues()[0]
    .map(String);
  if (
    !AUDIT_HEADERS.every((header, index) => headers[index].trim() === header)
  ) {
    sheet.getRange(1, 1, 1, AUDIT_HEADERS.length).setValues([AUDIT_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, AUDIT_HEADERS.length).setFontWeight("bold");
  }
  return sheet;
}

function appendAuditLog_(auth, action, event) {
  if (auth.role === "developer") return;
  const sheet = auditSheetObject_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000))
    throw new Error("Audit service is busy. Please try again.");
  try {
    sheet.appendRow([
      new Date(),
      auditText_(auth.email, 160),
      action,
      auditSheet_(event.sheet),
      auditId_(event.recordId),
      auditValue_(event.oldValue, action),
      auditValue_(event.newValue, action),
      auditId_(event.ipSession),
      auditId_(auth.uid),
      auditPhotoURL_(auth.photoURL),
    ].map((value) => typeof value === "string" && /^[=+@-]/.test(value) ? "\'" + value : value));
  } finally {
    lock.releaseLock();
  }
}

function readAuditLogs_(requestedPage) {
  const sheet = auditSheetObject_();
  const lastRow = sheet.getLastRow();
  const total = Math.max(0, lastRow - 1);
  const totalPages = Math.ceil(total / AUDIT_PAGE_SIZE);
  const pageValue = requestedPage === undefined || requestedPage === ""
    ? 1
    : Number(requestedPage);
  if (!Number.isInteger(pageValue) || pageValue < 1)
    throw new Error("Audit page must be a positive whole number.");
  const page = totalPages ? Math.min(pageValue, totalPages) : 1;
  const startOffset = (page - 1) * AUDIT_PAGE_SIZE;
  const count = Math.min(AUDIT_PAGE_SIZE, Math.max(0, total - startOffset));
  if (!count) {
    return {
      records: [],
      page,
      pageSize: AUDIT_PAGE_SIZE,
      total,
      totalPages,
      hasPrevious: page > 1,
      hasNext: false,
    };
  }
  const firstRow = lastRow - startOffset - count + 1;
  const rows = sheet
    .getRange(firstRow, 1, count, AUDIT_HEADERS.length)
    .getDisplayValues();
  const records = rows
    .map((row) => ({
      timestamp: row[0],
      user: row[1],
      action: row[2],
      sheet: row[3],
      recordId: row[4],
      oldValue: auditValue_(row[5], row[2]),
      newValue: auditValue_(row[6], row[2]),
      ipSession: auditId_(row[7]),
      userId: auditId_(row[8]),
      photoURL: auditPhotoURL_(row[9]),
    }))
    .reverse();
  return {
    records,
    page,
    pageSize: AUDIT_PAGE_SIZE,
    total,
    totalPages,
    hasPrevious: page > 1,
    hasNext: page < totalPages,
  };
}

function redactExistingAuditLog() {
  const sheet = auditSheetObject_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return "AuditLog has no entries to redact.";
  const actions = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
  [6, 7].forEach((column) => {
    const range = sheet.getRange(2, column, lastRow - 1, 1);
    range.setValues(range.getValues().map((row, index) => [auditValue_(row[0], actions[index][0])]));
  });
  return "Existing AuditLog values were redacted.";
}
