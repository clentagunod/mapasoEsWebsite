/**
 * FACEBOOK FEED for the school website homepage ("Latest news").
 *
 * Reads the latest posts of the school's Facebook Page with the Graph API and
 * serves them to the website as JSONP. The Page access token stays in Script
 * Properties and never reaches the browser. Full setup: FACEBOOK-SETUP.md.
 *
 * Script Properties (Project Settings > Script properties):
 *   FB_PAGE_ID             required  Numeric ID of the Facebook Page.
 *   FB_PAGE_ACCESS_TOKEN   required  Long-lived Page access token.
 *   FB_APP_SECRET          optional  Set it to send appsecret_proof (needed if
 *                                    "Require App Secret" is on in the Meta app).
 *   FB_GRAPH_VERSION       optional  Default "v26.0".
 *   FB_POST_LIMIT          optional  Posts to fetch, 1-10. Default 10.
 *   FB_CACHE_SECONDS       optional  How long a fetched feed is reused, 60-3600. Default 600.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
 * Put the /exec URL in VITE_FACEBOOK_FEED_URL. Redeploy (Manage deployments >
 * Edit > New version) after every change to this file.
 */

const FEED_CACHE_KEY = "facebook-feed:fresh:v1";
const FEED_STALE_KEY = "facebook-feed:stale:v1";
const STALE_SECONDS = 21600; // 6 hours: the longest CacheService allows.
const CALLBACK_PATTERN = /^__fbFeed_[A-Fa-f0-9]{32}$/;
const PUBLIC_ERROR = "The news feed is unavailable right now.";
// U+2028 and U+2029, built at runtime so this file stays plain ASCII.
const JS_LINE_SEPARATORS = new RegExp("[" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
const BACKSLASH = String.fromCharCode(92);

function doGet(event) {
  const params = (event && event.parameter) || {};
  const callback = String(params.callback || "");
  let body;
  try {
    body = { ok: true, posts: getFeed_(false) };
  } catch (error) {
    console.error("Facebook feed failed: " + (error && error.message ? error.message : error));
    const stale = readCache_(FEED_STALE_KEY);
    body = stale ? { ok: true, posts: stale, stale: true } : { ok: false, error: PUBLIC_ERROR };
  }

  // U+2028/U+2029 are valid in JSON but can break older JavaScript parsers.
  const json = JSON.stringify(body).replace(JS_LINE_SEPARATORS, function (char) { return BACKSLASH + "u" + char.charCodeAt(0).toString(16); });
  if (!callback) return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
  if (!CALLBACK_PATTERN.test(callback)) {
    return ContentService.createTextOutput("/* Invalid callback. */").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(callback + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
}

/** Optional time-driven trigger (every 5-10 minutes) so visitors always get a warm cache. */
function refreshFeed() {
  getFeed_(true);
}

/** Run from the editor to check the setup. Results appear in the Execution log. */
function testFeed() {
  const posts = getFeed_(true);
  console.log("Fetched " + posts.length + " post(s).");
  posts.slice(0, 3).forEach(function (post) {
    console.log(post.createdTime + " " + post.permalinkUrl + "\n" + String(post.message).slice(0, 120));
  });
}

function getFeed_(forceRefresh) {
  if (!forceRefresh) {
    const cached = readCache_(FEED_CACHE_KEY);
    if (cached) return cached;
  }
  const posts = fetchPosts_();
  const settings = settings_();
  const value = JSON.stringify(posts);
  const cache = CacheService.getScriptCache();
  // CacheService values are limited to 100 KB; skip caching rather than fail.
  if (value.length < 95000) {
    cache.put(FEED_CACHE_KEY, value, settings.cacheSeconds);
    cache.put(FEED_STALE_KEY, value, STALE_SECONDS);
  }
  return posts;
}

function settings_() {
  const properties = PropertiesService.getScriptProperties();
  const pageId = String(properties.getProperty("FB_PAGE_ID") || "").trim();
  const token = String(properties.getProperty("FB_PAGE_ACCESS_TOKEN") || "").trim();
  if (!/^\d{5,25}$/.test(pageId)) throw new Error("FB_PAGE_ID is missing or is not a numeric Page ID.");
  if (!token) throw new Error("FB_PAGE_ACCESS_TOKEN is missing.");
  const version = String(properties.getProperty("FB_GRAPH_VERSION") || "v26.0").trim();
  if (!/^v\d{1,3}\.\d$/.test(version)) throw new Error("FB_GRAPH_VERSION must look like v26.0.");
  return {
    pageId: pageId,
    token: token,
    appSecret: String(properties.getProperty("FB_APP_SECRET") || "").trim(),
    version: version,
    limit: clamp_(Number(properties.getProperty("FB_POST_LIMIT") || 10), 1, 10),
    cacheSeconds: clamp_(Number(properties.getProperty("FB_CACHE_SECONDS") || 600), 60, 3600),
  };
}

function fetchPosts_() {
  const settings = settings_();
  const query = {
    fields: "id,message,created_time,permalink_url,full_picture,attachments.limit(1){title,description}",
    limit: String(settings.limit),
    access_token: settings.token,
  };
  if (settings.appSecret) query.appsecret_proof = appSecretProof_(settings.token, settings.appSecret);

  const url = "https://graph.facebook.com/" + settings.version + "/" + settings.pageId + "/posts?" + toQueryString_(query);
  const response = UrlFetchApp.fetch(url, { method: "get", muteHttpExceptions: true, followRedirects: true });
  const status = response.getResponseCode();
  let data;
  try {
    data = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error("Graph API returned a non-JSON response (HTTP " + status + ").");
  }
  if (status !== 200 || !data || data.error) {
    const detail = data && data.error ? data.error : {};
    // Never log the token; the Graph error message does not include it.
    throw new Error("Graph API error " + (detail.code || status) + (detail.error_subcode ? "/" + detail.error_subcode : "") + ": " + (detail.message || "unknown error"));
  }

  const items = Array.isArray(data.data) ? data.data : [];
  return items.map(toPost_).filter(function (post) { return post !== null; });
}

/** Keeps only the fields the website shows, with length limits. */
function toPost_(item) {
  if (!item || typeof item.id !== "string") return null;
  const permalink = typeof item.permalink_url === "string" ? item.permalink_url : "";
  if (!/^https:\/\/(www\.|m\.|web\.)?facebook\.com\//.test(permalink)) return null;

  const message = typeof item.message === "string" ? item.message.slice(0, 5000) : "";
  const picture = typeof item.full_picture === "string" && item.full_picture.indexOf("https://") === 0 ? item.full_picture : "";
  const attachment = item.attachments && Array.isArray(item.attachments.data) ? item.attachments.data[0] : null;
  let caption = "";
  if (attachment) caption = String(attachment.title || attachment.description || "").slice(0, 300);
  // Facebook sometimes repeats the post text as the attachment title.
  if (caption && message.indexOf(caption) !== -1) caption = "";
  if (!message && !picture) return null;

  return {
    id: item.id.slice(0, 100),
    message: message,
    createdTime: typeof item.created_time === "string" ? item.created_time : "",
    permalinkUrl: permalink,
    picture: picture,
    caption: caption,
  };
}

function appSecretProof_(token, secret) {
  const bytes = Utilities.computeHmacSha256Signature(token, secret);
  return bytes.map(function (byte) { return ("0" + (byte & 0xff).toString(16)).slice(-2); }).join("");
}

function readCache_(key) {
  const value = CacheService.getScriptCache().get(key);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    return null;
  }
}

function toQueryString_(params) {
  return Object.keys(params).map(function (key) {
    return encodeURIComponent(key) + "=" + encodeURIComponent(params[key]);
  }).join("&");
}

function clamp_(value, min, max) {
  if (!isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}
