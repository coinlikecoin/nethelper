/* 离线版的本机记录：只写 localStorage，不上传、不需要登录。 */
(function () {
  "use strict";

  var RECENT_KEY = "nethelper.recent.v1";
  var FEEDBACK_KEY = "nethelper.feedback.v1";
  var MAX_RECENT = 8;
  var MAX_FEEDBACK = 50;

  function read(key) {
    try {
      var value = JSON.parse(window.localStorage.getItem(key) || "null");
      return Array.isArray(value) ? value : [];
    } catch (err) {
      return [];
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function queryText(value) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, 200);
  }

  function addRecent(query, topCase) {
    var q = queryText(query);
    if (!q) return false;
    var list = read(RECENT_KEY).filter(function (item) { return item && item.q !== q; });
    list.unshift({ q: q, topCase: String(topCase || ""), at: new Date().toISOString() });
    return write(RECENT_KEY, list.slice(0, MAX_RECENT));
  }

  function recent() {
    return read(RECENT_KEY).filter(function (item) { return item && item.q; }).slice(0, MAX_RECENT);
  }

  function addFeedback(query, caseId, outcome) {
    var q = queryText(query);
    if (!q || (outcome !== "solved" && outcome !== "not_solved")) return false;
    var list = read(FEEDBACK_KEY).filter(function (item) {
      return item && !(item.q === q && item.caseId === caseId);
    });
    list.unshift({
      q: q, caseId: String(caseId || ""), outcome: outcome, at: new Date().toISOString()
    });
    return write(FEEDBACK_KEY, list.slice(0, MAX_FEEDBACK));
  }

  function feedbackFor(query, caseId) {
    var q = queryText(query);
    var match = read(FEEDBACK_KEY).filter(function (item) {
      return item && item.q === q && item.caseId === caseId;
    })[0];
    return match ? match.outcome : null;
  }

  function feedbackSummary() {
    var list = read(FEEDBACK_KEY);
    var solved = 0;
    list.forEach(function (item) {
      if (item && item.outcome === "solved") solved += 1;
    });
    return { total: list.length, solved: solved, not_solved: list.length - solved };
  }

  function clearRecent() {
    return write(RECENT_KEY, []);
  }

  function clearFeedback() {
    return write(FEEDBACK_KEY, []);
  }

  function clearAll() {
    return clearRecent() && clearFeedback();
  }

  window.NHLocalState = {
    addRecent: addRecent,
    recent: recent,
    addFeedback: addFeedback,
    feedbackFor: feedbackFor,
    feedbackSummary: feedbackSummary,
    clearRecent: clearRecent,
    clearFeedback: clearFeedback,
    clearAll: clearAll
  };

  function initHomeRecent() {
    var box = document.getElementById("home-recent");
    if (!box) return;
    var listBox = document.getElementById("home-recent-list");
    var note = document.getElementById("home-recent-note");
    var clear = document.getElementById("home-recent-clear");
    var items = recent();
    if (items.length && listBox) {
      items.slice(0, 5).forEach(function (item) {
        var link = document.createElement("a");
        link.className = "recent-chip";
        link.href = "search.html?q=" + encodeURIComponent(item.q);
        link.textContent = item.q.length > 26 ? item.q.slice(0, 26) + "…" : item.q;
        listBox.appendChild(link);
      });
      var summary = feedbackSummary();
      if (note) note.textContent = "只在本机 · " + (summary.total ? "已记下 " + summary.total + " 条反馈" : "不会上传");
      box.hidden = false;
    } else {
      box.hidden = true;
    }
    if (clear) {
      clear.addEventListener("click", function () {
        if (!window.confirm("清除本机最近查询和反馈记录？")) return;
        clearAll();
        if (listBox) listBox.innerHTML = "";
        box.hidden = true;
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHomeRecent);
  } else {
    initHomeRecent();
  }
})();
