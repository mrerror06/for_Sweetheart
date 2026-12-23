/* =========================================================
   CONFIGURATION & GLOBAL REFERENCES
========================================================= */
const CORRECT_PIN = "3122";
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwZb5j9O-3VHfIflA0214nFxz2-BNE7qa1kBcgoLo-FIY09_2lJLL_reRqQQk8arUHP/exec";

const PORTRAIT_IMAGE_SRC = "Ak.jpeg";
let PORTRAIT_COLOR_STYLE = "mintCyan";
 
const ENABLE_EXACT_GPS = true;
const UNLOCK_DATE_IST = "2026-12-31T00:00:00+05:30";
const AUTO_OPEN_DURATION_MS = 60 * 1000;
const ANNA_WHATSAPP_NUMBER = "9591218653";

const lockScreen = document.getElementById("lockScreen");
const lockContainer = document.getElementById("lockContainer");
const pinField = document.getElementById("pinField");
const unlockButton = document.getElementById("unlockButton");
const errorMsg = document.getElementById("errorMsg");
const unlockSparkleLayer = document.getElementById("unlockSparkleLayer");
const unlockFlashRing = document.getElementById("unlockFlashRing");

let isUnlocking = false;
let hasReplayed = false;
let isUserLoggedIn = false;
let allowExternalLeave = false;
let autoLockTimer = null;

/* =========================================================
   FULL SCREEN & BACK-NAVIGATION LOCK
========================================================= */
function enterFullScreen() {
  const elem = document.documentElement;
  if (document.fullscreenElement || document.webkitFullscreenElement) return;
  const req = elem.requestFullscreen || elem.webkitRequestFullscreen;
  if (req) req.call(elem).catch(function() {});
}

function lockBackNavigation() {
  try { window.history.pushState({ giftOpened: true }, "", window.location.href); } catch (e) {}
}

document.addEventListener("pointerdown", function(e) {
  if (e && e.target && (e.target.id === "downloadCardBtn" || e.target.id === "whatsappReplyBtn")) return;
  enterFullScreen();
}, { once: true, passive: true });

window.addEventListener("popstate", function() { if (isUserLoggedIn) lockBackNavigation(); });
window.addEventListener("beforeunload", function(e) {
  if (isUserLoggedIn && !allowExternalLeave) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/* =========================================================
   VISIT COUNTER, 12:00 DIRECT OPEN & 60s LOCK
========================================================= */
const VISIT_STORAGE_KEY = "bday_visit_count_reset";
try {
  localStorage.removeItem("bday_visit_count");
  localStorage.removeItem("bday_visit_count_v2");
  localStorage.removeItem("bday_visit_count_v3");
  localStorage.removeItem("bday_pin_unlocked");
  localStorage.setItem(VISIT_STORAGE_KEY, "0");
} catch (e) {}

function getVisitCount() {
  try { return Number(localStorage.getItem(VISIT_STORAGE_KEY) || 0); } catch (e) { return 0; }
}

function incrementVisitCount() {
  const next = getVisitCount() + 1;
  hasReplayed = next > 1;
  try { localStorage.setItem(VISIT_STORAGE_KEY, String(next)); } catch (e) {}
  return next;
}

function applyWelcomeBackGreeting() {
  const visits = getVisitCount();
  const titleEl = document.getElementById("lockTitle");
  const subEl = document.getElementById("lockSubtitle");
  if (visits > 0 && titleEl && subEl) {
    titleEl.textContent = "Welcome Sister ✨";
    subEl.textContent = "Enter the PIN to visit your Surprise";
  } else if (titleEl && subEl) {
    titleEl.textContent = "A surprise is waiting";
    subEl.textContent = "Enter the PIN";
  }
}

function startOneMinuteReverseNotice(lockDeadlineMs) {
  const banner = document.getElementById("autoLockBanner");
  const secsEl = document.getElementById("autoLockSecs");
  if (!banner || !secsEl) return;
  if (autoLockTimer) clearInterval(autoLockTimer);
  banner.classList.remove("hidden");

  function updateCountdownLabel() {
    const remainingMs = lockDeadlineMs - Date.now();
    if (remainingMs <= 0) {
      clearInterval(autoLockTimer);
      autoLockTimer = null;
      secsEl.textContent = "00";
      setTimeout(function() { banner.classList.add("hidden"); }, 600);
      return;
    }
    secsEl.textContent = String(Math.ceil(remainingMs / 1000)).padStart(2, "0");
  }
  updateCountdownLabel();
  autoLockTimer = setInterval(updateCountdownLabel, 250);
}

function performUnlockTransition(isAutoMidnightOpen, lockDeadlineMs) {
  if (isUnlocking) return;
  isUnlocking = true;
  isUserLoggedIn = true;
  consecutiveWrongPins = 0;
  errorMsg.textContent = "";

  enterFullScreen();
  lockBackNavigation();
  lockBackNavigation();

  const visitNumber = incrementVisitCount();
  initSessionTracker(visitNumber);
  if (isAutoMidnightOpen) {
    tracker.stateTitle = "Opened at 12:00 Direct (Visit #" + visitNumber + ")";
    tracker.unlockNote = "Sistaa opened directly at 12:00 AM window";
  }

  getDeviceDetails(tracker.unlockDateTime, false).then(function(basicInfo) {
    if (tracker) tracker.deviceDetails = basicInfo;
    sendSheetPayload("PIN_UNLOCKED");
    getDeviceDetails(tracker.unlockDateTime, true).then(function(fullInfo) {
      if (tracker) {
        tracker.deviceDetails = fullInfo;
        sendSheetPayload("DEVICE_GPS_UPDATE");
      }
    });
  });

  if (isAutoMidnightOpen && lockDeadlineMs) {
    startOneMinuteReverseNotice(lockDeadlineMs);
  }

  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight / 2;
  pinField.blur();

  unlockFlashRing.style.left = centerX + "px";
  unlockFlashRing.style.top = centerY + "px";
  unlockFlashRing.classList.remove("active");
  void unlockFlashRing.offsetWidth;
  unlockFlashRing.classList.add("active");

  createUnlockSparkles(centerX, centerY);
  lockContainer.classList.add("is-opening");
  lockScreen.classList.add("is-opening");

  const page1 = document.getElementById("page1");
  requestAnimationFrame(function() {
    setTimeout(function() {
      page1.classList.add("unlock-reveal");
      goTo(1);
    }, 160);
    setTimeout(function() {
      lockScreen.classList.add("unlocked");
      page1.classList.remove("unlock-reveal");
      unlockFlashRing.classList.remove("active");
      unlockSparkleLayer.innerHTML = "";
      createStars();
    }, 760);
  });
}

function initMidnightCountdown() {
  if (!UNLOCK_DATE_IST) return;
  const targetMs = new Date(UNLOCK_DATE_IST).getTime();
  if (isNaN(targetMs)) return;
  const lockDeadlineMs = targetMs + AUTO_OPEN_DURATION_MS;
  const now = Date.now();
  if (now >= targetMs && now < lockDeadlineMs) {
    performUnlockTransition(true, lockDeadlineMs);
    return;
  }
  if (now >= lockDeadlineMs) return;

  const countdownBox = document.getElementById("countdownBox");
  const pinEntryGroup = document.getElementById("pinEntryGroup");
  if (!countdownBox || !pinEntryGroup) return;
  countdownBox.classList.remove("hidden");
  pinEntryGroup.classList.add("hidden");

  const timer = setInterval(function() {
    const diff = targetMs - Date.now();
    if (diff <= 0) {
      clearInterval(timer);
      countdownBox.classList.add("hidden");
      pinEntryGroup.classList.remove("hidden");
      performUnlockTransition(true, lockDeadlineMs);
      return;
    }
    document.getElementById("cdDays").textContent = String(Math.floor(diff / 86400000)).padStart(2, "0");
    document.getElementById("cdHours").textContent = String(Math.floor((diff / 3600000) % 24)).padStart(2, "0");
    document.getElementById("cdMins").textContent = String(Math.floor((diff / 60000) % 60)).padStart(2, "0");
    document.getElementById("cdSecs").textContent = String(Math.floor((diff / 1000) % 60)).padStart(2, "0");
  }, 1000);
}

/* =========================================================
   IST TIME & DEVICE / GPS HELPERS
========================================================= */
function getISTDateTime() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
  }).format(new Date()).replace(",", "") + " IST";
}

function getISTTimeOnly() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
  }).format(new Date()) + " IST";
}

function formatDuration(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return s + "s";
  return Math.floor(s / 60) + "m " + String(s % 60).padStart(2, "0") + "s";
}

async function getDeviceDetails(loginDateTime, includeLocation) {
  const ua = navigator.userAgent || "";
  let os = /android/i.test(ua) ? "Android" : /iphone/i.test(ua) ? "iOS" : "Desktop";
  let locText = "Location: Not requested";
  if (includeLocation && ENABLE_EXACT_GPS && "geolocation" in navigator) {
    try {
      const pos = await new Promise(function(res, rej) {
        navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 8000 });
      });
      locText = "Exact GPS: " + pos.coords.latitude.toFixed(6) + ", " + pos.coords.longitude.toFixed(6);
    } catch (e) {
      locText = "Location: GPS unavailable";
    }
  }
  return "OS: " + os + "\n" + locText + "\nLogin time: " + loginDateTime;
}

/* =========================================================
   TRACKER & APPEND-ONLY FEEDBACK RECORD
========================================================= */
let tracker = null;
let preUnlockSessionId = "";
let wrongPinLogs = [];

function initSessionTracker(visitNumber) {
  tracker = {
    sessionId: preUnlockSessionId || ("SES-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7)),
    visitNumber: visitNumber,
    unlockDateTime: getISTDateTime(),
    unlockTimeOnly: getISTTimeOnly(),
    wrongPinPrefix: wrongPinLogs.length ? wrongPinLogs.join("\n") + "\n" : "",
    stateTitle: visitNumber > 1 ? "Re-opened the gift (Visit #" + visitNumber + ")" : "Opened the gift (Visit #1)",
    unlockNote: "Sistaa unlocked the PIN",
    visitorName: "",
    deviceDetails: "",
    screenshotLogs: [],
    buttonLogs: [],
    activePage: 0,
    pausedPage: 0,
    pages: {
      1: { enterTime: "", enterMs: 0, totalMs: 0, idleMs: 0, returns: 0, durationText: "", replays: 0 },
      2: { enterTime: "", enterMs: 0, totalMs: 0, idleMs: 0, returns: 0, durationText: "", replays: 0 },
      3: { enterTime: "", enterMs: 0, totalMs: 0, idleMs: 0, returns: 0, durationText: "", replays: 0 },
      4: { enterTime: "", enterMs: 0, totalMs: 0, idleMs: 0, returns: 0, durationText: "", replays: 0 },
      5: { enterTime: "", enterMs: 0, totalMs: 0, idleMs: 0, returns: 0, durationText: "", replays: 0 }
    },
    questionsOpenedTime: "",
    activeQuestion: 0,
    pausedQuestion: 0,
    qMeta: {
      1: { answer: "", answeredTime: "", enterMs: 0, totalMs: 0, durationText: "", history: [] },
      2: { answer: "", answeredTime: "", enterMs: 0, totalMs: 0, durationText: "", history: [] },
      3: { answer: "", answeredTime: "", enterMs: 0, totalMs: 0, durationText: "", history: [] },
      4: { answer: "", answeredTime: "", enterMs: 0, totalMs: 0, durationText: "", history: [] },
      5: { answer: "", answeredTime: "", enterMs: 0, totalMs: 0, durationText: "", history: [] }
    },
    feedbackEnterTime: "",
    feedbackEnterMs: 0,
    feedbackActive: false,
    feedbackTotalMs: 0,
    feedbackDurationText: "",
    feedbackSubmitted: false,
    lastSubmittedFeedback: "",
    feedbackSubmitTime: "",
    latestFeedbackDraft: "",
    feedbackJourneyLog: [],
    lastRecordedDraft: ""
  };
}

function recordFeedbackTypingStep(currentText) {
  if (!tracker) return;
  const trimmed = currentText;
  tracker.latestFeedbackDraft = trimmed;
  if (trimmed === tracker.lastRecordedDraft) return;
  tracker.lastRecordedDraft = trimmed;
  tracker.feedbackJourneyLog.push("[" + getISTTimeOnly() + "] " + trimmed);
}

const feedbackInputEl = document.getElementById("visitorFeedback");
if (feedbackInputEl) {
  feedbackInputEl.addEventListener("input", function() {
    recordFeedbackTypingStep(feedbackInputEl.value);
  });
}

function finalizeActivePageTime() {
  if (!tracker || !tracker.activePage) return;
  const p = tracker.pages[tracker.activePage];
  if (p && p.enterMs > 0) {
    p.totalMs += Date.now() - p.enterMs;
    p.enterMs = 0;
    p.durationText = formatDuration(p.totalMs);
  }
  tracker.activePage = 0;
}

function recordPageEnter(pageNum) {
  if (!tracker || tracker.activePage === pageNum) return;
  finalizeActivePageTime();
  const p = tracker.pages[pageNum];
  if (!p) return;
  if (!p.enterTime) p.enterTime = getISTTimeOnly();
  p.enterMs = Date.now();
  tracker.activePage = pageNum;
}

function recordPageReplay(pageNum) {
  if (!tracker || !tracker.pages[pageNum]) return;
  tracker.pages[pageNum].replays += 1;
}

function finalizeActiveQuestionTime() {
  if (!tracker || !tracker.activeQuestion) return;
  const q = tracker.qMeta[tracker.activeQuestion];
  if (q && q.enterMs > 0) {
    q.totalMs += Date.now() - q.enterMs;
    q.enterMs = 0;
    q.durationText = formatDuration(q.totalMs);
  }
  tracker.activeQuestion = 0;
}

function recordQuestionEnter(qNumber) {
  if (!tracker) return;
  finalizeActiveQuestionTime();
  const q = tracker.qMeta[qNumber];
  if (!q) return;
  q.enterMs = Date.now();
  tracker.activeQuestion = qNumber;
}

function recordQuestionAnswered(qNumber, answer) {
  if (!tracker) return;
  const q = tracker.qMeta[qNumber];
  if (!q) return;
  if (q.enterMs > 0) {
    q.totalMs += Date.now() - q.enterMs;
    q.enterMs = 0;
  }
  q.answer = answer;
  q.answeredTime = getISTTimeOnly();
  q.durationText = formatDuration(q.totalMs);
  q.history.push({ choice: answer, time: q.answeredTime });
  tracker.activeQuestion = 0;
}

function recordFeedbackEnter() {
  if (!tracker) return;
  finalizeActiveQuestionTime();
  if (!tracker.feedbackEnterTime) tracker.feedbackEnterTime = getISTTimeOnly();
  tracker.feedbackEnterMs = Date.now();
  tracker.feedbackActive = true;
}

function recordButtonClick(label) {
  if (!tracker) return;
  tracker.buttonLogs.push('Clicked "' + label + '" (' + getISTTimeOnly() + ')');
  sendSheetPayload("BUTTON_CLICKED");
}

function buildPageCell(pageNum) {
  if (!tracker) return "";
  const p = tracker.pages[pageNum];
  if (!p || !p.enterTime) return "";
  const liveMs = p.totalMs + (p.enterMs > 0 ? Date.now() - p.enterMs : 0);
  const replaySuffix = p.replays > 0 ? " | Replays: " + p.replays : "";
  return "Time: " + p.enterTime + "\nActive Read: " + formatDuration(liveMs) + replaySuffix;
}

function buildQuestionCell(qNum) {
  if (!tracker) return "";
  const q = tracker.qMeta[qNum];
  if (!q || !q.answer) return "";
  return q.answer + "\nTime: " + q.answeredTime + " (Took: " + (q.durationText || "1s") + ")";
}

function sendSheetPayload(eventType, finalFeedbackText) {
  if (!tracker) return;

  const stateCell = (tracker.wrongPinPrefix || "") + tracker.stateTitle + "\nTime: " + tracker.unlockTimeOnly;
  let feedbackCell = tracker.unlockNote;
  const journeyBlock = tracker.feedbackJourneyLog.length
    ? "\n\n--- Typing Record (Beginning to Submit) ---\n" + tracker.feedbackJourneyLog.join("\n")
    : "";

  if (eventType === "FINAL_SUBMIT" || (tracker.feedbackSubmitted && tracker.lastSubmittedFeedback)) {
    const textToUse = finalFeedbackText || tracker.lastSubmittedFeedback;
    feedbackCell =
      textToUse +
      "\nTime: " + (tracker.feedbackSubmitTime || getISTTimeOnly()) +
      " | Took to write: " + (tracker.feedbackDurationText || "1s") +
      journeyBlock;
  }

  const formData = new URLSearchParams();
  formData.append("event", eventType);
  formData.append("sessionId", tracker.sessionId);
  formData.append("dateTime", tracker.unlockDateTime);
  formData.append("stateOfSurprise", stateCell);
  formData.append("page1", buildPageCell(1));
  formData.append("page2", buildPageCell(2));
  formData.append("page3", buildPageCell(3));
  formData.append("page4", buildPageCell(4));
  formData.append("page5", buildPageCell(5));
  formData.append("q1", buildQuestionCell(1));
  formData.append("q2", buildQuestionCell(2));
  formData.append("q3", buildQuestionCell(3));
  formData.append("q4", buildQuestionCell(4));
  formData.append("q5", buildQuestionCell(5));
  formData.append("finalFeedback", feedbackCell);
  formData.append("deviceDetails", tracker.deviceDetails || "");
  formData.append("takenScreenshot", tracker.screenshotLogs.join("\n\n"));
  formData.append("buttonActions", tracker.buttonLogs.join("\n"));
  formData.append("rawFeedbackJourney", tracker.feedbackJourneyLog.join("\n"));

  fetch(SCRIPT_URL, { method: "POST", mode: "no-cors", keepalive: true, body: formData }).catch(function() {});
}

/* =========================================================
   SCREENSHOT & SCREEN RECORDING DETECTION (HEURISTIC)
========================================================= */
let screenshotHiddenAtMs = 0;
let lastScreenshotAlertMs = 0;
let screenshotCount = 0;

function getActiveScreenLabel() {
  const qSec = document.getElementById("questionSection");
  if (qSec && qSec.classList.contains("show")) {
    const fb = document.getElementById("feedbackScreen");
    if (fb && fb.classList.contains("active")) return "Page 5 (Feedback Screen)";
    for (let q = 1; q <= 5; q++) {
      const qs = document.getElementById("questionPage" + q);
      if (qs && qs.classList.contains("active")) return "Page 5 (Question " + q + ")";
    }
    return "Page 5 (Questions)";
  }
  return "Page " + currentPage;
}

function triggerScreenshotDetection(methodLabel, awayDurationMs) {
  if (!tracker || !isUserLoggedIn || allowExternalLeave) return;
  const now = Date.now();
  if (now - lastScreenshotAlertMs < 1500) return;
  lastScreenshotAlertMs = now;
  screenshotCount += 1;

  const timeNow = getISTTimeOnly();
  const screenLabel = getActiveScreenLabel();
  const awayText = typeof awayDurationMs === "number" && awayDurationMs > 0
    ? " | Away/Overlay: " + formatDuration(awayDurationMs)
    : "";
  const entry = "#" + screenshotCount + " — " + screenLabel + " at " + timeNow + " (" + methodLabel + awayText + ")";

  tracker.screenshotLogs.push(entry);
  sendSheetPayload("SCREENSHOT_DETECTED");
}

window.addEventListener("keyup", function(e) {
  if (!isUserLoggedIn) return;
  if (e.key === "PrintScreen" || e.code === "PrintScreen" || e.keyCode === 44) {
    triggerScreenshotDetection("PrintScreen key");
  }
});

window.addEventListener("keydown", function(e) {
  if (!isUserLoggedIn) return;
  const isMacShot = e.metaKey && e.shiftKey && (e.key === "3" || e.key === "4" || e.key === "5");
  const isWinShot = e.metaKey && e.shiftKey && (e.key === "s" || e.key === "S");
  if (isMacShot || isWinShot) {
    triggerScreenshotDetection("Screenshot shortcut");
  }
});

document.addEventListener("visibilitychange", function() {
  if (!isUserLoggedIn || allowExternalLeave) return;
  if (document.hidden) {
    screenshotHiddenAtMs = Date.now();
  } else if (screenshotHiddenAtMs > 0) {
    const elapsed = Date.now() - screenshotHiddenAtMs;
    screenshotHiddenAtMs = 0;
    if (elapsed >= 250 && elapsed <= 12000) {
      triggerScreenshotDetection("Visibility/overlay heuristic", elapsed);
    }
  }
});

window.addEventListener("blur", function() {
  if (!isUserLoggedIn || allowExternalLeave) return;
  if (!screenshotHiddenAtMs) screenshotHiddenAtMs = Date.now();
});

window.addEventListener("focus", function() {
  if (!isUserLoggedIn || allowExternalLeave) return;
  if (screenshotHiddenAtMs > 0) {
    const elapsed = Date.now() - screenshotHiddenAtMs;
    screenshotHiddenAtMs = 0;
    if (elapsed >= 250 && elapsed <= 12000) {
      triggerScreenshotDetection("Blur/focus heuristic", elapsed);
    }
  }
});

/* =========================================================
   PIN CHECK (WITH SHAKE + REMINDER + 15s COOLDOWN)
========================================================= */
let consecutiveWrongPins = 0;
let pinCooldownTimer = null;
let pinCooldownEndMs = 0;

function startPinCooldown(seconds) {
  if (pinCooldownTimer) clearInterval(pinCooldownTimer);
  pinCooldownEndMs = Date.now() + seconds * 1000;
  pinField.value = "";
  pinField.disabled = true;
  unlockButton.disabled = true;

  function tick() {
    const rem = Math.ceil((pinCooldownEndMs - Date.now()) / 1000);
    if (rem <= 0) {
      clearInterval(pinCooldownTimer);
      pinCooldownTimer = null;
      pinCooldownEndMs = 0;
      consecutiveWrongPins = 0;
      pinField.disabled = false;
      unlockButton.disabled = false;
      errorMsg.textContent = "";
      pinField.focus();
      return;
    }
    errorMsg.textContent = "Too many wrong attempts! Try again in " + rem + "s...";
  }
  tick();
  pinCooldownTimer = setInterval(tick, 250);
}

function createUnlockSparkles(originX, originY) {
  unlockSparkleLayer.innerHTML = "";
  unlockSparkleLayer.style.left = originX + "px";
  unlockSparkleLayer.style.top = originY + "px";
  const colors = ["#ffffff", "#ffe5ec", "#ffd166", "#ffb3c6", "#ff5c8a"];
  for (let i = 0; i < 30; i++) {
    const spark = document.createElement("span");
    spark.className = "confetti-dot";
    const angle = Math.random() * Math.PI * 2;
    const dist = 60 + Math.random() * 230;
    spark.style.width = (4 + Math.random() * 5) + "px";
    spark.style.height = spark.style.width;
    spark.style.backgroundColor = colors[i % colors.length];
    spark.style.setProperty("--tx", (Math.cos(angle) * dist).toFixed(1) + "px");
    spark.style.setProperty("--ty", (Math.sin(angle) * dist - 36).toFixed(1) + "px");
    unlockSparkleLayer.appendChild(spark);
  }
}

function checkPin() {
  if (isUnlocking || Date.now() < pinCooldownEndMs) return;
  const value = String(pinField.value).replace(/\D/g, "");
  if (value === CORRECT_PIN) {
    performUnlockTransition(false, null);
  } else {
    consecutiveWrongPins++;
    wrongPinLogs.push("Wrong PIN #" + (wrongPinLogs.length + 1) + " (" + value + ") · " + getISTTimeOnly());
    lockContainer.classList.remove("shake");
    void lockContainer.offsetWidth;
    lockContainer.classList.add("shake");

    if (consecutiveWrongPins >= 3) {
      startPinCooldown(15);
    } else {
      const triesLeft = 3 - consecutiveWrongPins;
      errorMsg.textContent = "Wrong PIN Mdm!.. Please try again (" + triesLeft + (triesLeft === 1 ? " try left)" : " tries left)");
      pinField.focus();
      pinField.select();
    }
  }
}

unlockButton.addEventListener("click", checkPin);
pinField.addEventListener("keydown", function(e) { if (e.key === "Enter") { e.preventDefault(); checkPin(); } });
pinField.addEventListener("input", function() {
  if (Date.now() < pinCooldownEndMs) { pinField.value = ""; return; }
  pinField.value = pinField.value.replace(/\D/g, "").slice(0, 4);
  errorMsg.textContent = "";
  if (pinField.value.length === CORRECT_PIN.length) checkPin();
});

/* =========================================================
   STARS & NAVIGATION
========================================================= */
function createStars() {
  const c = document.getElementById("stars");
  if (c.children.length) return;
  for (let i = 0; i < 45; i++) {
    const s = document.createElement("span");
    s.className = "star";
    s.style.left = (Math.random() * 100).toFixed(1) + "%";
    s.style.top = (Math.random() * 100).toFixed(1) + "%";
    s.style.animationDelay = (Math.random() * 3).toFixed(2) + "s";
    c.appendChild(s);
  }
}

const TOTAL_PAGES = 5;
let currentPage = 1;

function goTo(pageNumber) {
  document.querySelectorAll(".scene").forEach(function(sc) { sc.classList.remove("active"); });
  const finalScene = document.getElementById("finalScene");
  finalScene.classList.remove("show");

  if (pageNumber === 5) {
    finalScene.style.display = "block";
    finalScene.scrollTop = 0;
    setupScrollReveal();
    updatePage5ScrollThumb();
    requestAnimationFrame(function() { finalScene.classList.add("show"); });
    currentPage = 5;
  } else {
    finalScene.style.display = "none";
    const page = document.getElementById("page" + pageNumber);
    if (page) { page.classList.add("active"); page.scrollTop = 0; }
    currentPage = pageNumber;
  }

  updateProgress();
  recordPageEnter(pageNumber);

  if (pageNumber === 3) startFireworks(); else stopFireworks();
  if (pageNumber === 4) startInkPortrait(); else stopInkPortrait();
}

function updateProgress() {
  document.getElementById("progress").style.width = ((currentPage / TOTAL_PAGES) * 100) + "%";
  document.getElementById("counter").textContent = String(currentPage).padStart(2, "0") + " / " + String(TOTAL_PAGES).padStart(2, "0");
}

/* =========================================================
   PAGE 3: BALLOONS (NO POP SOUND) + SMOOTH BUTTON TRANSITION + TOUCH ROCKETS
========================================================= */
const REASONS = [
  { label: "REASON NO. 1 ♦️", text: "Your laugh is my favourite sound ☺️ " },
  { label: "REASON NO. 2 🩷", text: "Forever grateful. To have you In my Life 💫" },
  { label: "REASON NO. 3 ✨", text: "When life gives you Thousand reasons to feel Depressed...!! But you have that one person to be Happy" },
  { label: "REASON NO. 4 🥰", text: "No matter how tough the life goes, you will be always My ದೇವರು ಕೊಟ್ಟ ಹೂವು... !!🌸" },
  { label: "REASON NO. 5 🍁", text: "My soul feels lighter every time when I’m around you 💘" }
];

const balloonButtons = document.querySelectorAll(".kawaii-balloon");
const reasonsStack = document.getElementById("reasonsStack");
const page3Actions = document.getElementById("page3Actions");
let poppedTotal = 0;

function spawnPopBurst(cx, cy, color) {
  const burst = document.createElement("div");
  burst.className = "pop-ring";
  burst.style.left = cx + "px";
  burst.style.top = cy + "px";
  for (let i = 0; i < 14; i++) {
    const p = document.createElement("span");
    const angle = (Math.PI * 2 * i) / 14;
    const dist = 30 + Math.random() * 28;
    p.style.setProperty("--px", (Math.cos(angle) * dist).toFixed(1) + "px");
    p.style.setProperty("--py", (Math.sin(angle) * dist).toFixed(1) + "px");
    p.style.background = i % 2 === 0 ? color : "#ffd166";
    burst.appendChild(p);
  }
  document.body.appendChild(burst);
  setTimeout(function() { burst.remove(); }, 580);
}

balloonButtons.forEach(function(btn) {
  btn.addEventListener("click", function() {
    if (btn.classList.contains("popped")) return;
    const color = btn.dataset.color || "#ffd166";
    const rect = btn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    btn.classList.add("popped");
    btn.disabled = true;
    spawnPopBurst(cx, cy, color);

    const item = REASONS[poppedTotal];
    const card = document.createElement("article");
    card.className = "reason-pill-card";
    card.innerHTML = '<span class="reason-badge">' + item.label + '</span><p class="reason-text">' + item.text + '</p>';
    reasonsStack.appendChild(card);

    if (fireworksActive) explode(cx, cy, color);
    poppedTotal++;
    if (poppedTotal === balloonButtons.length) {
      setTimeout(function() {
        page3Actions.classList.remove("hidden");
        requestAnimationFrame(function() {
          page3Actions.classList.add("is-visible");
        });
      }, 260);
    }
  });
});

const canvas = document.getElementById("fwCanvas");
const ctx = canvas.getContext("2d");
let w = 0, h = 0, fireworksActive = false, animationFrame = null, lastTime = 0;
const COLORS = ["#ffd166", "#ff4d7d", "#4cc9f0", "#c77dff", "#ff9f1c", "#ffffff"];
const rockets = [], sparks = [];

function resizeFireworks() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }

class Rocket {
  constructor(sx, tx, ty) {
    this.x = sx; this.y = h; this.tx = tx; this.ty = ty;
    const angle = Math.atan2(ty - this.y, tx - this.x);
    const speed = 7.5 + Math.random() * 2.5;
    this.vx = Math.cos(angle) * speed; this.vy = Math.sin(angle) * speed;
    this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
    this.trail = [];
  }
  update() {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 8) this.trail.shift();
    this.x += this.vx; this.y += this.vy; this.vy += 0.055;
    if (Math.hypot(this.tx - this.x, this.ty - this.y) < 18 || this.vy >= -0.4) {
      explode(this.x, this.y, this.color);
      return false;
    }
    return true;
  }
  draw() {
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2 * ((i + 1) / this.trail.length), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 224, 150, 0.7)";
      ctx.fill();
    }
  }
}

class Spark {
  constructor(x, y, color) {
    this.x = x; this.y = y; this.color = color;
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 4.8;
    this.vx = Math.cos(angle) * speed; this.vy = Math.sin(angle) * speed;
    this.alpha = 1; this.decay = 0.014 + Math.random() * 0.012; this.size = 1.4 + Math.random() * 0.4;
  }
  update() { this.vx *= 0.96; this.vy *= 0.96; this.vy += 0.04; this.x += this.vx; this.y += this.vy; this.alpha -= this.decay; return this.alpha > 0; }
  draw() { ctx.globalAlpha = Math.max(0, this.alpha); ctx.fillStyle = this.color; ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2); ctx.fill(); }
}

function explode(x, y, mainColor) {
  for (let i = 0; i < 72; i++) sparks.push(new Spark(x, y, i % 3 === 0 ? COLORS[Math.floor(Math.random() * COLORS.length)] : mainColor));
}

function autoLaunch() {
  if (!fireworksActive) return;
  rockets.push(new Rocket(w * (0.25 + Math.random() * 0.5), w * (0.18 + Math.random() * 0.64), h * (0.16 + Math.random() * 0.34)));
}

window.addEventListener("pointerdown", function(e) {
  if (!fireworksActive) return;
  if (e.target.closest(".kawaii-balloon") || e.target.closest(".page3-actions")) return;
  rockets.push(new Rocket(w * 0.5, e.clientX, e.clientY));
});

function render(now) {
  if (!fireworksActive) return;
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
  if (now - lastTime > 900) { autoLaunch(); lastTime = now; }
  for (let i = rockets.length - 1; i >= 0; i--) { if (!rockets[i].update()) rockets.splice(i, 1); else rockets[i].draw(); }
  for (let i = sparks.length - 1; i >= 0; i--) { if (!sparks[i].update()) sparks.splice(i, 1); else sparks[i].draw(); }
  ctx.globalAlpha = 1;
  animationFrame = requestAnimationFrame(render);
}

function startFireworks() {
  if (fireworksActive) return;
  fireworksActive = true; rockets.length = 0; sparks.length = 0; resizeFireworks();
  lastTime = performance.now(); autoLaunch(); animationFrame = requestAnimationFrame(render);
}

function stopFireworks() {
  fireworksActive = false;
  if (animationFrame) { cancelAnimationFrame(animationFrame); animationFrame = null; }
  if (w > 0 && h > 0) ctx.clearRect(0, 0, w, h);
}

/* =========================================================
   PAGE 4: ANIMATED INK PORTRAIT ENGINE
   - Stage 1: Multi-snake continuous ink lines draw outward
   - Stage 2: Left-to-right circular color reveal
   - Both Replay & Soulful Next Page stay hidden until 100% finished
   - Page 4 stay duration & replay count are tracked automatically
========================================================= */
const inkCanvas = document.getElementById("inkCanvas");
const inkCtx = inkCanvas.getContext("2d");
const inkStatusNote = document.getElementById("inkStatusNote");
const inkControls = document.getElementById("inkControls");
const inkReplayBtn = document.getElementById("inkReplayBtn");
const inkNextBtn = document.getElementById("inkNextBtn");

const inkThemeBtn = document.getElementById("inkThemeBtn");
const inkUploadBtn = document.getElementById("inkUploadBtn");
const inkFileInput = document.getElementById("inkFileInput");

let inkW = 0;
let inkH = 0;
let inkDpr = 1;
let inkLoadedImg = null;
let inkActive = false;
let inkAnimFrame = null;
let inkStartTime = 0;
let inkControlsShown = false;
let inkLastBuildKey = "";

let inkFrameRect = { x: 0, y: 0, w: 0, h: 0, leftX: 0, midY: 0, leftMaxR: 0 };
let inkSnakePaths = [];
let inkFinalArtCanvas = null;

const INK_SPAWN_WINDOW = 4400;
const INK_FILL_START = 5600;
const INK_FILL_DURATION = 3800;
const INK_COMPLETE_TIME = INK_FILL_START + INK_FILL_DURATION + 300;

function hideInkControls() {
  inkControlsShown = false;
  if (inkControls) {
    inkControls.classList.remove("is-ready");
    inkControls.classList.add("hidden");
    inkControls.style.display = "none";
  }
  if (inkReplayBtn) inkReplayBtn.classList.add("hidden");
  if (inkNextBtn) inkNextBtn.classList.add("hidden");
}

function showInkControls() {
  inkControlsShown = true;
  if (inkReplayBtn) inkReplayBtn.classList.remove("hidden");
  if (inkNextBtn) inkNextBtn.classList.remove("hidden");
  if (inkControls) {
    inkControls.classList.remove("hidden");
    inkControls.style.display = "flex";
    requestAnimationFrame(function() {
      inkControls.classList.add("is-ready");
    });
  }
}

function resizeInkCanvas(forceRebuild = false) {
  inkDpr = Math.min(window.devicePixelRatio || 1, 2);
  inkW = window.innerWidth;
  inkH = window.innerHeight;
  inkCanvas.width = Math.floor(inkW * inkDpr);
  inkCanvas.height = Math.floor(inkH * inkDpr);
  inkCtx.setTransform(inkDpr, 0, 0, inkDpr, 0, 0);
  inkCtx.lineCap = "round";
  inkCtx.lineJoin = "round";

  const buildKey = inkW + "x" + inkH + ":" + PORTRAIT_COLOR_STYLE;
  if (inkLoadedImg && (forceRebuild || buildKey !== inkLastBuildKey)) {
    inkLastBuildKey = buildKey;
    buildSharpInkPortrait(inkLoadedImg, false);
  }
}

function inkBoxBlurGray(src, width, height, radius) {
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const win = radius * 2 + 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * radius;
    for (let x = 0; x <= radius; x++) {
      sum += src[row + Math.min(width - 1, x)];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum / win;
      const addIdx = Math.min(width - 1, x + radius + 1);
      const subIdx = Math.max(0, x - radius);
      sum += src[row + addIdx] - src[row + subIdx];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = temp[x] * radius;
    for (let y = 0; y <= radius; y++) {
      sum += temp[Math.min(height - 1, y) * width + x];
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum / win;
      const addRow = Math.min(height - 1, y + radius + 1) * width;
      const subRow = Math.max(0, y - radius) * width;
      sum += temp[addRow + x] - temp[subRow + x];
    }
  }

  return dst;
}

function inkSmoothPolyline(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    out.push({
      x: 0.25 * pts[i - 1].x + 0.5 * pts[i].x + 0.25 * pts[i + 1].x,
      y: 0.25 * pts[i - 1].y + 0.5 * pts[i].y + 0.25 * pts[i + 1].y
    });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function buildSharpInkPortrait(img, resetAnim = true) {
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const topPad = 48;
  const bottomPad = 86;
  const sidePad = Math.max(16, inkW * 0.04);

  const maxW = inkW - sidePad * 2;
  const maxH = inkH - topPad - bottomPad;

  let drawW = maxW;
  let drawH = drawW / imgAspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * imgAspect;
  }

  const drawX = Math.round((inkW - drawW) / 2);
  const drawY = Math.round(topPad + (maxH - drawH) / 2);

  const leftOriginX = drawX;
  const leftOriginY = drawY + drawH * 0.5;
  const leftMaxRadius = Math.hypot(drawW, drawH * 0.5) * 1.06;

  inkFrameRect = {
    x: drawX,
    y: drawY,
    w: drawW,
    h: drawH,
    leftX: leftOriginX,
    midY: leftOriginY,
    leftMaxR: leftMaxRadius
  };

  const procW = Math.min(820, Math.max(540, Math.round(drawW * inkDpr)));
  const procH = Math.max(360, Math.round(procW / imgAspect));

  const off = document.createElement("canvas");
  off.width = procW;
  off.height = procH;
  const octx = off.getContext("2d", { willReadFrequently: true });
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(img, 0, 0, procW, procH);

  let srcData;
  try {
    srcData = octx.getImageData(0, 0, procW, procH).data;
  } catch (err) {
    if (inkStatusNote) inkStatusNote.style.display = "block";
    return;
  }
  if (inkStatusNote) inkStatusNote.style.display = "none";

  const total = procW * procH;
  const lum = new Float32Array(total);
  const subjectMask = new Float32Array(total);

  for (let y = 0; y < procH; y++) {
    const ny = (y / procH - 0.55) / 0.46;
    for (let x = 0; x < procW; x++) {
      const i = y * procW + x;
      const idx = i * 4;
      lum[i] = 0.299 * srcData[idx] + 0.587 * srcData[idx + 1] + 0.114 * srcData[idx + 2];

      const nx = (x / procW - 0.50) / 0.45;
      const dist = Math.hypot(nx, ny);
      const rawM = Math.max(0, Math.min(1, (1.12 - dist) / 0.24));
      subjectMask[i] = rawM * rawM * (3 - 2 * rawM);
    }
  }

  const blur1 = inkBoxBlurGray(lum, procW, procH, 1);
  const blur3 = inkBoxBlurGray(lum, procW, procH, 3);
  const blur7 = inkBoxBlurGray(lum, procW, procH, 7);

  const artOff = document.createElement("canvas");
  artOff.width = procW;
  artOff.height = procH;
  const aCtx = artOff.getContext("2d");
  const outImg = aCtx.createImageData(procW, procH);
  const out = outImg.data;

  const ridgeMap = new Float32Array(total);

  for (let y = 1; y < procH - 1; y++) {
    const vNorm = y / procH;
    for (let x = 1; x < procW - 1; x++) {
      const i = y * procW + x;
      const idx = i * 4;
      const m = subjectMask[i];

      if (m <= 0.01) {
        out[idx] = 0; out[idx + 1] = 0; out[idx + 2] = 0; out[idx + 3] = 0;
        continue;
      }

      const fineInk = Math.max(0, blur3[i] - blur1[i]);
      const boldInk = Math.max(0, blur7[i] - blur3[i]);
      const inkResponse = fineInk * 2.3 + boldInk * 1.35;

      const gx = blur3[i + 1] - blur3[i - 1];
      const gy = blur3[i + procW] - blur3[i - procW];
      const gradMag = Math.hypot(gx, gy);
      ridgeMap[i] = (inkResponse * 0.8 + gradMag * 0.55) * m;

      const angle = Math.atan2(gy, gx);
      const rotCoord = x * Math.cos(angle) + y * Math.sin(angle);
      const hatchWave = Math.sin(rotCoord * 1.35);

      const tone = blur3[i];
      let inkStrength = 0;

      if (inkResponse > 5.5) {
        inkStrength = Math.min(1, (inkResponse - 5.5) / 13.5);
      }

      if (tone < 56) {
        inkStrength = Math.max(inkStrength, Math.min(1, (56 - tone) / 34));
      }

      if (tone >= 48 && tone < 122 && hatchWave > 0.42) {
        const hatchFactor = ((122 - tone) / 74) * ((hatchWave - 0.42) / 0.58);
        inkStrength = Math.max(inkStrength, Math.min(0.92, hatchFactor * 1.15));
      }

      const highlight = Math.min(1, Math.max(0, (tone - 42) / 195));
      const tonalLight = 0.44 + 0.56 * Math.pow(highlight, 0.82);

      let fillR, fillG, fillB;
      if (PORTRAIT_COLOR_STYLE === "mintCyan") {
        const uNorm = x / procW;
        const gPos = Math.min(1, Math.max(0, vNorm * 0.72 + uNorm * 0.28));

        let baseR, baseG, baseB;
        if (gPos < 0.36) {
          const t = gPos / 0.36;
          baseR = 134 * (1 - t) + 52 * t;
          baseG = 248 * (1 - t) + 226 * t;
          baseB = 184 * (1 - t) + 214 * t;
        } else if (gPos < 0.72) {
          const t = (gPos - 0.36) / 0.36;
          baseR = 52 * (1 - t) + 54 * t;
          baseG = 226 * (1 - t) + 136 * t;
          baseB = 214 * (1 - t) + 238 * t;
        } else {
          const t = (gPos - 0.72) / 0.28;
          baseR = 54 * (1 - t) + 114 * t;
          baseG = 136 * (1 - t) + 92 * t;
          baseB = 238 * (1 - t) + 234 * t;
        }

        fillR = baseR * tonalLight;
        fillG = baseG * tonalLight;
        fillB = baseB * tonalLight;
      } else {
        fillR = Math.min(255, srcData[idx] * 1.08);
        fillG = Math.min(255, srcData[idx + 1] * 1.08);
        fillB = Math.min(255, srcData[idx + 2] * 1.08);
      }

      const keepColor = 1 - inkStrength;
      out[idx]     = Math.round(fillR * keepColor + 4 * inkStrength);
      out[idx + 1] = Math.round(fillG * keepColor + 5 * inkStrength);
      out[idx + 2] = Math.round(fillB * keepColor + 10 * inkStrength);
      out[idx + 3] = Math.round(m * 255);
    }
  }

  aCtx.putImageData(outImg, 0, 0);
  inkFinalArtCanvas = artOff;
  inkLastBuildKey = inkW + "x" + inkH + ":" + PORTRAIT_COLOR_STYLE;

  traceInkSnakeContours(ridgeMap, procW, procH, drawX, drawY, drawW, drawH);

  if (resetAnim) {
    hideInkControls();
    inkStartTime = performance.now();
  }
}

function traceInkSnakeContours(ridgeMap, procW, procH, drawX, drawY, drawW, drawH) {
  const step = Math.max(2, Math.round(procW / 320));
  const gw = Math.floor(procW / step);
  const gh = Math.floor(procH / step);
  const grid = new Float32Array(gw * gh);

  for (let gy = 1; gy < gh - 1; gy++) {
    for (let gx = 1; gx < gw - 1; gx++) {
      grid[gy * gw + gx] = ridgeMap[(gy * step) * procW + (gx * step)];
    }
  }

  const visited = new Uint8Array(gw * gh);
  const rawPaths = [];
  const scaleX = drawW / gw;
  const scaleY = drawH / gh;

  const searchOffsets = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      searchOffsets.push({ dx, dy, dist: Math.hypot(dx, dy) });
    }
  }

  for (let y = 3; y < gh - 3; y++) {
    for (let x = 3; x < gw - 3; x++) {
      const startIdx = y * gw + x;
      if (visited[startIdx] || grid[startIdx] < 18) continue;

      const pts = [];
      let cx0 = x;
      let cy0 = y;
      let prevDx = 0;
      let prevDy = 0;
      let peakVal = grid[startIdx];

      while (pts.length < 220) {
        const idx = cy0 * gw + cx0;
        visited[idx] = 1;
        pts.push({
          x: drawX + cx0 * scaleX,
          y: drawY + cy0 * scaleY
        });
        if (grid[idx] > peakVal) peakVal = grid[idx];

        let bestX = -1;
        let bestY = -1;
        let bestScore = 10;

        for (let k = 0; k < searchOffsets.length; k++) {
          const offStep = searchOffsets[k];
          const nx = cx0 + offStep.dx;
          const ny = cy0 + offStep.dy;
          if (nx < 2 || nx >= gw - 2 || ny < 2 || ny >= gh - 2) continue;

          const nIdx = ny * gw + nx;
          if (visited[nIdx]) continue;

          const val = grid[nIdx];
          if (val < 11) continue;

          let score = val / offStep.dist;
          if (prevDx !== 0 || prevDy !== 0) {
            const align = (offStep.dx * prevDx + offStep.dy * prevDy) / offStep.dist;
            if (align < -0.25) continue;
            score *= (1 + align * 0.45);
          }

          if (score > bestScore) {
            bestScore = score;
            bestX = nx;
            bestY = ny;
          }
        }

        if (bestX === -1) break;
        prevDx = bestX - cx0;
        prevDy = bestY - cy0;
        cx0 = bestX;
        cy0 = bestY;
      }

      if (pts.length >= 8) {
        const smoothed = inkSmoothPolyline(inkSmoothPolyline(pts));
        const cumLen = [0];
        let totalLen = 0;
        for (let p = 1; p < smoothed.length; p++) {
          totalLen += Math.hypot(
            smoothed[p].x - smoothed[p - 1].x,
            smoothed[p].y - smoothed[p - 1].y
          );
          cumLen.push(totalLen);
        }

        if (totalLen >= 10) {
          rawPaths.push({
            pts: smoothed,
            cumLen,
            totalLen,
            strength: Math.min(1, peakVal / 52),
            width: peakVal > 36 ? 1.25 : 0.85
          });
        }
      }
    }
  }

  const centerX = drawX + drawW * 0.5;
  const centerY = drawY + drawH * 0.45;
  rawPaths.sort(function(a, b) {
    const da = Math.hypot(a.pts[0].x - centerX, a.pts[0].y - centerY);
    const db = Math.hypot(b.pts[0].x - centerX, b.pts[0].y - centerY);
    return da - db;
  });

  const count = rawPaths.length;
  inkSnakePaths = rawPaths.map(function(path, index) {
    const ratio = count > 1 ? index / (count - 1) : 0;
    const startDelay = ratio * INK_SPAWN_WINDOW + (Math.random() * 220);
    const drawDuration = Math.min(1800, Math.max(600, path.totalLen * 6.0));
    return {
      pts: path.pts,
      cumLen: path.cumLen,
      totalLen: path.totalLen,
      strength: path.strength,
      width: path.width,
      startDelay: startDelay,
      drawDuration: drawDuration
    };
  });
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawInkSnakePath(snake, progress, fillFade) {
  const pts = snake.pts;
  const cumLen = snake.cumLen;
  const targetLen = progress * snake.totalLen;

  inkCtx.beginPath();
  inkCtx.moveTo(pts[0].x, pts[0].y);

  if (progress >= 1) {
    for (let i = 1; i < pts.length; i++) {
      inkCtx.lineTo(pts[i].x, pts[i].y);
    }
    inkCtx.lineWidth = snake.width;
    const alpha = snake.strength * (1 - fillFade * 0.85);
    if (alpha > 0.01) {
      inkCtx.strokeStyle = `rgba(185, 248, 232, ${alpha.toFixed(3)})`;
      inkCtx.stroke();
    }
    return;
  }

  let tipX = pts[0].x;
  let tipY = pts[0].y;

  for (let i = 1; i < pts.length; i++) {
    if (cumLen[i] <= targetLen) {
      inkCtx.lineTo(pts[i].x, pts[i].y);
      tipX = pts[i].x;
      tipY = pts[i].y;
    } else {
      const segLen = cumLen[i] - cumLen[i - 1];
      const frac = segLen > 0 ? (targetLen - cumLen[i - 1]) / segLen : 0;
      tipX = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * frac;
      tipY = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * frac;
      inkCtx.lineTo(tipX, tipY);
      break;
    }
  }

  inkCtx.lineWidth = snake.width;
  const alpha = snake.strength * (1 - fillFade * 0.85);
  inkCtx.strokeStyle = `rgba(185, 248, 232, ${alpha.toFixed(3)})`;
  inkCtx.stroke();

  if (fillFade < 0.5) {
    inkCtx.fillStyle = "rgba(235, 255, 250, 0.95)";
    inkCtx.beginPath();
    inkCtx.arc(tipX, tipY, snake.width * 1.15, 0, Math.PI * 2);
    inkCtx.fill();
  }
}

function renderInkPortrait(now) {
  if (!inkActive) return;

  inkCtx.fillStyle = "#030409";
  inkCtx.fillRect(0, 0, inkW, inkH);

  if (!inkLoadedImg || !inkFinalArtCanvas) {
    inkAnimFrame = requestAnimationFrame(renderInkPortrait);
    return;
  }

  const elapsed = now - inkStartTime;
  const fillRawT = Math.max(0, Math.min(1, (elapsed - INK_FILL_START) / INK_FILL_DURATION));
  const fillEase = easeInOutCubic(fillRawT);

  if (!inkControlsShown && elapsed >= INK_COMPLETE_TIME) {
    showInkControls();
  }

  if (fillEase < 0.98) {
    inkCtx.save();
    for (let i = 0; i < inkSnakePaths.length; i++) {
      const s = inkSnakePaths[i];
      if (elapsed <= s.startDelay) continue;
      const p = Math.min(1, (elapsed - s.startDelay) / s.drawDuration);
      drawInkSnakePath(s, p, fillEase);
    }
    inkCtx.restore();
  }

  if (fillEase > 0 && inkFinalArtCanvas) {
    const currentR = fillEase * inkFrameRect.leftMaxR;

    inkCtx.save();
    inkCtx.beginPath();
    inkCtx.arc(inkFrameRect.leftX, inkFrameRect.midY, currentR, 0, Math.PI * 2);
    inkCtx.clip();

    inkCtx.drawImage(inkFinalArtCanvas, inkFrameRect.x, inkFrameRect.y, inkFrameRect.w, inkFrameRect.h);

    if (fillEase < 0.99) {
      const ringGrad = inkCtx.createRadialGradient(
        inkFrameRect.leftX, inkFrameRect.midY, Math.max(0, currentR - 38),
        inkFrameRect.leftX, inkFrameRect.midY, currentR
      );
      ringGrad.addColorStop(0, "rgba(94, 234, 212, 0)");
      ringGrad.addColorStop(0.75, "rgba(134, 248, 184, 0.28)");
      ringGrad.addColorStop(1, "rgba(165, 243, 252, 0)");
      inkCtx.fillStyle = ringGrad;
      inkCtx.fillRect(inkFrameRect.x, inkFrameRect.y, inkFrameRect.w, inkFrameRect.h);
    }

    inkCtx.restore();
  }

  inkAnimFrame = requestAnimationFrame(renderInkPortrait);
}

function loadInkPhotoSource(src, resetAnim = true) {
  const cleanSrc = String(src || "").trim();
  const img = new Image();
  img.onload = function() {
    inkLoadedImg = img;
    buildSharpInkPortrait(img, resetAnim);
  };
  img.onerror = function() {
    if (inkStatusNote) inkStatusNote.style.display = "block";
  };
  img.src = cleanSrc;
}

function startInkPortrait() {
  hideInkControls();
  resizeInkCanvas(false);
  inkActive = true;
  inkStartTime = performance.now();

  if (!inkLoadedImg) {
    loadInkPhotoSource(PORTRAIT_IMAGE_SRC, true);
  }

  if (inkAnimFrame) cancelAnimationFrame(inkAnimFrame);
  inkAnimFrame = requestAnimationFrame(renderInkPortrait);
}

function stopInkPortrait() {
  inkActive = false;
  hideInkControls();
  if (inkAnimFrame) {
    cancelAnimationFrame(inkAnimFrame);
    inkAnimFrame = null;
  }
}

if (inkReplayBtn) {
  inkReplayBtn.addEventListener("click", function() {
    hideInkControls();
    if (tracker && tracker.pages[4]) {
      tracker.pages[4].replays += 1;
    }
    recordButtonClick("Replay Portrait");
    if (inkLoadedImg) {
      inkStartTime = performance.now();
    } else {
      loadInkPhotoSource(PORTRAIT_IMAGE_SRC, true);
    }
  });
}

if (inkThemeBtn) {
  inkThemeBtn.addEventListener("click", function() {
    PORTRAIT_COLOR_STYLE = PORTRAIT_COLOR_STYLE === "mintCyan" ? "natural" : "mintCyan";
    inkThemeBtn.textContent = PORTRAIT_COLOR_STYLE === "mintCyan" ? "Style: Mint Cyan" : "Style: Natural Ink";
    if (inkLoadedImg) {
      buildSharpInkPortrait(inkLoadedImg, false);
    }
  });
}

if (inkUploadBtn && inkFileInput) {
  inkUploadBtn.addEventListener("click", function() {
    inkFileInput.click();
  });

  inkFileInput.addEventListener("change", function(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
      loadInkPhotoSource(ev.target.result, true);
    };
    reader.readAsDataURL(file);
  });
}

let resizeDebounceTimer = null;
window.addEventListener("resize", function() {
  clearTimeout(resizeDebounceTimer);
  resizeDebounceTimer = setTimeout(function() {
    if (fireworksActive) {
      resizeFireworks();
    }
    if (inkActive) {
      resizeInkCanvas(false);
    }
  }, 140);
});

/* =========================================================
   PAGE 5: SCROLLBAR THUMB, BOOKMARK & LETTER
========================================================= */
let scrollObserver = null;
let endCelebrated = false;
let letterScale = 1;
const BOOKMARK_KEY = "bday_letter_scroll_ratio";

function scrollToLetter() {
  const s = document.getElementById("finalScene");
  const l = document.getElementById("finalLetterSection");
  if (s && l) s.scrollTo({ top: l.offsetTop, behavior: "smooth" });
}

function adjustLetterFont(delta) {
  letterScale = Math.min(1.25, Math.max(0.88, +(letterScale + delta * 0.08).toFixed(2)));
  document.getElementById("letterBody").style.setProperty("--letter-scale", String(letterScale));
}

function updatePage5ScrollThumb() {
  const scene = document.getElementById("finalScene");
  const thumb = document.getElementById("page5ScrollThumb");
  if (!scene || !thumb) return;
  const maxScroll = Math.max(1, scene.scrollHeight - scene.clientHeight);
  const ratio = Math.min(1, Math.max(0, scene.scrollTop / maxScroll));
  const trackH = scene.clientHeight - 12;
  const thumbH = Math.max(36, trackH * (scene.clientHeight / Math.max(scene.clientHeight, scene.scrollHeight)));
  thumb.style.height = thumbH + "px";
  thumb.style.top = (ratio * (trackH - thumbH)) + "px";
  if (ratio > 0.05 && ratio < 0.96) {
    try { localStorage.setItem(BOOKMARK_KEY, String(ratio)); } catch (e) {}
  }
}

document.getElementById("finalScene").addEventListener("scroll", updatePage5ScrollThumb, { passive: true });

function resumeSavedBookmark() {
  const scene = document.getElementById("finalScene");
  try {
    const ratio = parseFloat(localStorage.getItem(BOOKMARK_KEY) || "0");
    if (ratio > 0) scene.scrollTo({ top: ratio * (scene.scrollHeight - scene.clientHeight), behavior: "smooth" });
  } catch (e) {}
}

function setupScrollReveal() {
  const finalScene = document.getElementById("finalScene");
  const items = finalScene.querySelectorAll(".rv");
  endCelebrated = false;
  items.forEach(function(el) { el.classList.remove("v"); });
  if (scrollObserver) scrollObserver.disconnect();
  scrollObserver = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("v");
        if (entry.target.id === "finalEndInner" && !endCelebrated) { endCelebrated = true; celebrate(true); }
        scrollObserver.unobserve(entry.target);
      }
    });
  }, { root: finalScene, threshold: 0.25 });
  items.forEach(function(el) { scrollObserver.observe(el); });

  const btn = document.getElementById("resumeBookmarkBtn");
  try {
    const saved = parseFloat(localStorage.getItem(BOOKMARK_KEY) || "0");
    if (btn && saved > 0.05) btn.classList.remove("hidden");
  } catch (e) {}
}

function celebrate(isAuto) {
  if (!isAuto) recordButtonClick("Celebrate one more time");
  const emojis = ["❣️", "✨", "🥰", "💖", "🌸", "🥳", "💫"];
  for (let i = 0; i < 30; i++) {
    setTimeout(function() {
      const sp = document.createElement("span");
      sp.className = "sparkle";
      sp.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      sp.style.left = Math.random() * 100 + "vw";
      sp.style.top = (70 + Math.random() * 30) + "vh";
      document.body.appendChild(sp);
      setTimeout(function() { sp.remove(); }, 4000);
    }, i * 100);
  }
}

/* =========================================================
   QUESTIONS & FEEDBACK
========================================================= */
const TOTAL_QUESTIONS = 5;
let visitorAnswers = ["", "", "", "", ""];

function showScreen(id) {
  document.querySelectorAll(".question-screen").forEach(function(s) { s.classList.remove("active"); });
  const el = document.getElementById(id);
  if (el) el.classList.add("active");
}

function syncQuestionSelection(q) {
  const page = document.getElementById("questionPage" + q);
  const saved = visitorAnswers[q - 1];
  page.querySelectorAll(".answer-btn").forEach(function(btn) { btn.classList.toggle("selected", btn.dataset.choice === saved); });
  document.getElementById("qHint" + q).textContent = saved ? "Selected: " + saved : "";
}

function showQuestionPage(q) { showScreen("questionPage" + q); syncQuestionSelection(q); recordQuestionEnter(q); }


function updateFeedbackPlaceholder() {
  const box = document.getElementById("visitorFeedback");

  const yesCount = visitorAnswers.filter(function(a) {
    return a === "Yes";
  }).length;

  // Special condition: Q2, Q3 and Q5 are YES
  if (
    visitorAnswers[1] === "Yes" && visitorAnswers[2] === "Yes" &&      visitorAnswers[4] === "Yes"
  ) {
    box.placeholder = "Thank you so much muddu, Ennond chance kodtii anta kanas daguu ankondirlill, Est kushi aagataite gottu ❤️...Ning ansid ella helibid";
  }
  
  else if (
    visitorAnswers[2] === "Yes" && visitorAnswers[4] === "Yes") {
    box.placeholder = "Thank you so much dr, Enn yavattu kalkodill ninn, Enn mund yavd reasonk enu annodill";
  }

  // More than 3 YES answers
  else if (yesCount > 3) {
    box.placeholder = "Your 'Yes' answers already made my day so special! 💖 Write whatever is in your heart about this surprise, our memories, and anything you want to tell me.. Ankondirlill mans change madtii antaa Thank youuu✨";
  }

  // Default condition
  else {
    box.placeholder = "Eda last Ninn mansige ansid ella helibid, na nxt time ning responce madoo anta yavattu kelkodill... Ninagu nannindra sakagetii, Mund ni matadtio ello gottill so eda last, En annastaite adn ella hel, clearity kott hog Ennnommi na ninn nodaku 10 sala think madbek hanga enadru strong aagi heli hog, avag aadru manas gatti madkorak try madtan, hing andal laa antaa... Sorry🙇🏼";
  }
}


function startQuestions() {
  stopFireworks(); stopInkPortrait();
  finalizeActivePageTime();
  if (tracker && !tracker.questionsOpenedTime) tracker.questionsOpenedTime = getISTTimeOnly();
  visitorAnswers = ["", "", "", "", ""];
  document.getElementById("questionSection").classList.add("show");
  document.getElementById("visitorFeedback").value = "";
  document.getElementById("submitStatus").textContent = "";
  document.getElementById("submitButton").disabled = false;
  showQuestionPage(1);
}

function selectAnswer(q, ans) {
  visitorAnswers[q - 1] = ans;
  syncQuestionSelection(q);
  recordQuestionAnswered(q, ans);
  setTimeout(function() {
    if (q < TOTAL_QUESTIONS) showQuestionPage(q + 1);
    else { updateFeedbackPlaceholder(); showScreen("feedbackScreen"); recordFeedbackEnter(); }
  }, 240);
}

function nextQuestion(q) {
  if (!visitorAnswers[q - 1]) { document.getElementById("qHint" + q).textContent = "Please choose Yes or No first mdm!!"; return; }
  if (q < TOTAL_QUESTIONS) showQuestionPage(q + 1);
  else { updateFeedbackPlaceholder(); showScreen("feedbackScreen"); recordFeedbackEnter(); }
}

function prevQuestion(q) { if (q > 1) showQuestionPage(q - 1); else closeQuestions(); }
function backToLastQuestion() { if (tracker) tracker.feedbackActive = false; showQuestionPage(TOTAL_QUESTIONS); }
function closeQuestions() { finalizeActiveQuestionTime(); document.getElementById("questionSection").classList.remove("show"); recordPageEnter(5); }

function openWhatsAppReply() {
  let clean = String(ANNA_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  if (clean.length === 10) clean = "91" + clean;
  if (!clean) return;
  recordButtonClick("Message");
  allowExternalLeave = true;
  setTimeout(function() { allowExternalLeave = false; }, 3000);
  const msg = encodeURIComponent("Thank you dr & You made my b'day special even more Memorable ❤️, Love you Toooo 😘");
  window.open("https://wa.me/" + clean + "?text=" + msg, "_blank", "noopener,noreferrer");
}

// Generates and downloads a high-resolution keepsake card image
function downloadKeepsakeCard() {
  recordButtonClick("Save Birthday Card");

  const cardCanvas = document.createElement("canvas");
  cardCanvas.width = 1080;
  cardCanvas.height = 1350;
  const c = cardCanvas.getContext("2d");

  // Royal Plum-Twilight Gradient Background
  const bg = c.createRadialGradient(540, 420, 80, 540, 675, 920);
  bg.addColorStop(0, "#591441");
  bg.addColorStop(0.55, "#230829");
  bg.addColorStop(1, "#0c0416");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, 1350);

  // Decorative Gold Double Border
  c.strokeStyle = "rgba(255, 200, 107, 0.55)";
  c.lineWidth = 3;
  c.beginPath();
  c.roundRect(44, 44, 992, 1262, 36);
  c.stroke();

  c.strokeStyle = "rgba(255, 184, 220, 0.25)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(62, 62, 956, 1226, 28);
  c.stroke();

  // Soft Starlight Dots
  for (let i = 0; i < 65; i++) {
    c.fillStyle = i % 3 === 0 ? "rgba(255, 209, 102, 0.65)" : "rgba(255, 255, 255, 0.55)";
    c.beginPath();
    c.arc(90 + Math.random() * 900, 90 + Math.random() * 1170, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
    c.fill();
  }

  // Header & Title
  c.textAlign = "center";
  c.fillStyle = "#ffc86b";
  c.font = "600 22px Poppins, Arial, sans-serif";
  c.fillText("A FOREVER MEMORY  ·  DECEMBER GIRL", 540, 165);

  c.fillStyle = "#fff0f8";
  c.font = "76px 'Satisfy', Georgia, cursive";
  c.fillText("Happiest Birthday", 540, 270);
  c.fillText("My Sweetheart 🌸", 540, 360);

  // Central Quote Box
  c.fillStyle = "rgba(255, 255, 255, 0.06)";
  c.beginPath();
  c.roundRect(120, 430, 840, 505, 28);
  c.fill();

  c.fillStyle = "#f4dced";
  c.font = "34px 'Cormorant Garamond', Georgia, serif";
  const lines = [
    "May your journey always be filled with",
    "endless happiness, Good health, peace,",
    "and countless reason's to smile. 🥰",
    "",
    "You are not just my Sister you are a",
    "precious blessing and my favourite",
    "chapter in life, today and forever.",
    "Whenever you need I am always There for you ",
    "Only for you, No Matter what is that...",
    "Take Care your self 😍, Miss You & Always be Happy ☺️ "
  ];
  lines.forEach(function(line, idx) {
    c.fillText(line, 540, 495 + idx * 45);
  });

  // Signature
  c.fillStyle = "#ffb8dc";
  c.font = "44px 'Rouge Script', Georgia, cursive";
  c.fillText("with lots of Love 💝", 540, 1015);

  c.fillStyle = "#ffd166";
  c.font = "600 30px Poppins, Playball, sans-serif";
  c.fillText("ಇಂತಿ ನಿನ್ನ ಪ್ರೀತಿಯ ,", 540, 1085);
  c.fillText("Anna...❤️‍🩹", 540, 1130);

  c.fillStyle = "rgba(233, 200, 231, 0.65)";
  c.font = "20px Poppins, Arial, sans-serif";
  c.fillText(getISTDateTime(), 540, 1210);

  const link = document.createElement("a");
  link.download = "Happy_Birthday_Keepsake.png";
  link.href = cardCanvas.toDataURL("image/png");
  link.click();
}


function submitAnswers() {
  const feedback = document.getElementById("visitorFeedback").value.trim();
  const status = document.getElementById("submitStatus");
  const btn = document.getElementById("submitButton");
  if (!feedback) { status.textContent = "Hlo dr! Please write a little message. 💗"; return; }
  recordFeedbackTypingStep(feedback);

  if (tracker) {
    const ms = tracker.feedbackTotalMs + (tracker.feedbackEnterMs > 0 ? Date.now() - tracker.feedbackEnterMs : 0);
    if (ms > 0) tracker.feedbackDurationText = formatDuration(ms);
    tracker.feedbackActive = false;
    tracker.feedbackSubmitted = true;
    tracker.lastSubmittedFeedback = feedback;
    tracker.feedbackSubmitTime = getISTTimeOnly();
  }

  btn.disabled = true;
  status.textContent = "";
  sendSheetPayload("FINAL_SUBMIT", feedback);

  const yesCount = visitorAnswers.filter(function(a) { return a === "Yes"; }).length;
  document.getElementById("dynamicBonusNote").textContent = yesCount >= 4
    ? "Your 'Yes' answer's just made your my whole year brighter! No matter what happens, I am always standing right beside you. 🫂💖"
    : "Take all the time you need, Your happiness will always come first for me. When you are Happy, Take care 🌸✨";

  const waBtn = document.getElementById("whatsappReplyBtn");
  if (ANNA_WHATSAPP_NUMBER) waBtn.classList.remove("hidden");
  showScreen("thankYouScreen");
}

function restart() {
  isUserLoggedIn = false;
  poppedTotal = 0;
  reasonsStack.innerHTML = "";
  page3Actions.classList.add("hidden");
  page3Actions.classList.remove("is-visible");
  balloonButtons.forEach(function(b) { b.classList.remove("popped"); b.disabled = false; });
  document.getElementById("questionSection").classList.remove("show");
  document.getElementById("finalScene").classList.remove("show");
  document.getElementById("finalScene").style.display = "none";
  currentPage = 1; updateProgress();
  isUnlocking = false; pinField.value = ""; errorMsg.textContent = "";
  lockContainer.classList.remove("is-opening", "shake");
  lockScreen.classList.remove("is-opening", "unlocked");
  applyWelcomeBackGreeting();
}

updateProgress();
applyWelcomeBackGreeting();
initMidnightCountdown();
