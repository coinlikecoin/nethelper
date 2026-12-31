(function () {
  var root = document.getElementById("result-root");
  if (!root || !window.SEARCH_CORE || !window.APP_DATA) return;
  var core = window.SEARCH_CORE;
  var data = window.APP_DATA;
  var q = core.cleanQuery(new URLSearchParams(window.location.search).get("q") || "");
  var semanticPipeline = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  if (!q) {
    root.innerHTML = '<a class="back-link" href="index.html">← 回首页</a>' +
      '<div class="notice notice-warning"><h2>还没写问题</h2>' +
      '<p>回首页写一句「什么设备 + 发生了什么」，比如「摄像头一直显示离线」。</p></div>';
    return;
  }

  document.title = "查：" + q + " · 网络排障小抄";
  var howto = core.howtoRoute(q);
  if (howto) { window.location.replace("howto_" + howto + ".html"); return; }
  var triage = core.triageRoute(q);
  if (triage) { window.location.replace("triage_" + triage + ".html"); return; }

  root.innerHTML = '<a class="back-link" href="index.html">← 重新问一个</a>' +
    '<div class="query-block"><span class="eyebrow">你问的是</span>' +
    '<h1 class="query-title" id="query-title"></h1></div>';
  document.getElementById("query-title").textContent = q;

  function appendHtml(s) {
    var box = document.createElement("div");
    box.innerHTML = s;
    while (box.firstChild) root.appendChild(box.firstChild);
  }

  function appendResultForm() {
    appendHtml(
      '<div class="android-retry result-after-query"><h2>换个说法再问</h2>' +
      '<form action="search.html" method="get">' +
      '<input id="retry-q" name="q" type="search" value="' + esc(q) + '" placeholder="比如：路由器没网">' +
      '<button class="btn btn-primary" type="submit">再搜</button></form>' +
      '<p class="android-foot-link"><a href="triage_start.html">不知道怎么描述？点选式排查 →</a>' +
      ' · <a href="index.html">回首页</a></p></div>'
    );
  }

  function appendLocalFeedback(query, caseId) {
    if (!window.NHLocalState) return;
    appendHtml(
      '<section class="feedback local-feedback result-after-query" aria-labelledby="local-feedback-title">' +
      '<h2 id="local-feedback-title">试过以后，怎么样？</h2>' +
      '<p>点一下就好，只记在本机，不会上传。</p>' +
      '<div class="local-feedback-actions" role="group" aria-label="本机反馈">' +
      '<button type="button" class="feedback-yes" data-outcome="solved" aria-pressed="false">解决了</button>' +
      '<button type="button" class="feedback-no" data-outcome="not_solved" aria-pressed="false">还不是这个</button>' +
      '</div>' +
      '<p class="local-feedback-note" role="status" aria-live="polite"></p>' +
      '</section>'
    );
    var section = root.querySelector(".local-feedback");
    if (!section) return;
    var note = section.querySelector(".local-feedback-note");
    var buttons = section.querySelectorAll("button[data-outcome]");

    function mark(outcome) {
      for (var i = 0; i < buttons.length; i++) {
        var chosen = buttons[i].getAttribute("data-outcome") === outcome;
        buttons[i].setAttribute("aria-pressed", chosen ? "true" : "false");
        buttons[i].disabled = true;
      }
      note.textContent = "已记在本机：" + (outcome === "solved" ? "解决了" : "还不是这个") + "。";
    }

    var existing = window.NHLocalState.feedbackFor(query, caseId);
    if (existing) mark(existing);
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function (event) {
        var outcome = event.currentTarget.getAttribute("data-outcome");
        var saved = window.NHLocalState.addFeedback(query, caseId, outcome);
        mark(outcome);
        if (!saved) {
          note.textContent = "本机暂时不能保存反馈；不影响搜索结果。";
        }
        if (outcome === "not_solved") {
          var other = root.querySelector(".other-cases");
          if (other) other.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
  }

  async function getSemanticPipeline() {
    if (!semanticPipeline) {
      window.__semanticError = null;
      window.__semanticReady = false;
      semanticPipeline = (async function () {
        var mod = await import("./ai/transformers.web.js");
        var env = mod.env;
        env.allowLocalModels = true;
        env.allowRemoteModels = false;
        env.useBrowserCache = false;
        env.localModelPath = "./ai/models/";
        env.backends.onnx.wasm.wasmPaths = {
          mjs: new URL("./ai/ort-wasm-simd-threaded.asyncify.mjs", document.baseURI).href,
          wasm: new URL("./ai/ort-wasm-simd-threaded.asyncify.wasm", document.baseURI).href
        };
        env.backends.onnx.wasm.numThreads = 1;
        var pipe = await mod.pipeline("feature-extraction", "bge-small-zh-v1.5", { dtype: "fp32" });
        window.__semanticReady = true;
        return pipe;
      })().catch(function (err) {
        semanticPipeline = null;
        throw err;
      });
    }
    return await semanticPipeline;
  }

  async function semanticSearch(query) {
    var pipe = await getSemanticPipeline();
    var out = await pipe(data.semantic.query_prefix + query, { pooling: "cls", normalize: true });
    var qvec = out.data;
    var lex = {};
    core.searchLex(query).forEach(function (h) { lex[h.index] = h.score; });
    var hits = data.semantic.docs.map(function (doc, i) {
      var sem = 0;
      for (var j = 0; j < doc.length; j++) sem += doc[j] * qvec[j];
      var lexical = lex[i] || 0;
      var score = 0.8 * sem + 0.2 * lexical;
      var caseInfo = data.cases[i];
      if ((caseInfo.aliases || []).some(function (a) { return a.length >= 2 && (query.indexOf(a) !== -1 || a.indexOf(query) !== -1); })) {
        score += 0.045;
      }
      return {
        id: data.cases[i].id, index: i, semantic: sem, lexical: lexical,
        score: score
      };
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    var top = hits[0];
    var offTopic = (!top) || (!core.looksNetworkRelated(query) && top.semantic < 0.55);
    var lowConfidence = !offTopic && (!top || top.score < 0.37);
    window.__lastSearch = { mode: "semantic", hits: hits.slice(0, 3).map(function (h) {
      return { id: h.id, score: h.score, semantic: h.semantic, lexical: h.lexical };
    }) };
    return { hits: hits.slice(0, 3), offTopic: offTopic, lowConfidence: lowConfidence, semantic: true };
  }

  async function runSearch(query) {
    root.querySelectorAll(".result-after-query").forEach(function (n) { n.remove(); });
    if (core.isBroadQuestion(query)) {
      appendHtml(
        '<section class="clarify-box result-after-query"><p class="eyebrow">先别急着按案例做</p>' +
        '<h2>这句话还太宽，不同情况的处理完全不一样。</h2>' +
        '<p>先补两个信息：<b>是只有这一台设备，还是所有设备都不行？</b> ' +
        '<b>是 Wi‑Fi、网线，还是手机流量？</b> 电脑的话再说一下系统。</p>' +
        '<p><a class="btn btn-primary" href="triage_start.html">不想写？用点选的方式回答 →</a></p>' +
        '<div class="quick-list">' +
        '<a class="chip" href="case_C04.html">所有设备都上不了网</a>' +
        '<a class="chip" href="case_C15.html">电脑插网线也没网</a>' +
        '<a class="chip" href="case_C06.html">能连 Wi‑Fi 但打不开网页</a>' +
        '<a class="chip" href="case_C08.html">网速慢</a>' +
        '<a class="chip" href="case_C09.html">时好时坏</a>' +
        '<a class="chip" href="systems.html">Windows / macOS / Linux / 手机</a></div></section>'
      );
      appendResultForm();
      return;
    }
    if (!core.looksNetworkRelated(query)) {
      appendHtml(
        '<div class="notice notice-warning result-after-query"><h2>这个不像网络或智能家居故障</h2>' +
        '<p>我只查这一类问题。可以写成「什么设备 + 发生了什么」，比如「摄像头一直显示离线」。</p></div>'
      );
      appendResultForm();
      return;
    }

    var loading = document.createElement("p");
    loading.className = "android-note result-after-query";
    loading.textContent = "正在加载本地 AI 语义模型（首次约 24 MB，网慢可能要 1–2 分钟）…";
    root.appendChild(loading);

    var semanticAttempt = semanticSearch(query);
    var result;
    try {
      result = await Promise.race([
        semanticAttempt,
        new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 4000); })
      ]);
    } catch (err) {
      console.warn("semantic model failed, fallback to lexical:", err);
      window.__semanticError = String(err && err.stack || err);
      loading.textContent = "本地 AI 模型没加载成功，先用关键词给你找候选。";
      var lexicalHits = core.searchLex(query).slice(0, 3).map(function (h) {
        return { id: h.id, score: h.score, semantic: null };
      });
      result = { hits: lexicalHits, offTopic: false, lowConfidence: false, semantic: false };
    }

    if (!result) {
      // Slow first download: show useful keyword candidates immediately, then
      // re-render when the local semantic model finally finishes.
      var lexicalHits = core.searchLex(query).slice(0, 3).map(function (h) {
        return { id: h.id, score: h.score, semantic: null };
      });
      result = { hits: lexicalHits, offTopic: false, lowConfidence: false, semantic: false };
      loading.dataset.modelPending = "1";
      loading.textContent = "本地 AI 模型还在下载（首次约 24 MB，网慢可能要 1–2 分钟）。先看关键词候选，模型好了会自动重排。";
      semanticAttempt.then(function (done) {
        if (done && done.semantic && q === query) runSearch(query);
      }).catch(function (err) {
        console.warn("semantic model failed after timeout:", err);
        window.__semanticError = String(err && err.stack || err);
        if (q === query) {
          var pendingNote = document.querySelector("[data-model-pending]");
          if (pendingNote) pendingNote.textContent = "本地 AI 模型没加载成功，这次先用关键词候选；刷新页面可以重试。";
        }
      });
    }

    if (result.semantic) loading.remove();
    if (result.offTopic) {
      appendHtml(
        '<div class="notice notice-warning result-after-query"><h2>这个不像网络或智能家居故障</h2>' +
        '<p>我只查这一类问题。可以写成「什么设备 + 发生了什么」，比如「摄像头一直显示离线」。</p></div>'
      );
      appendResultForm();
      return;
    }

    var hits = result.hits;
    if (!hits.length) {
      appendHtml('<div class="notice notice-warning result-after-query"><h2>案例库没找到</h2>' +
        '<p>换个说法，或者从<a href="cases.html">案例库</a>里慢慢翻。</p></div>');
      appendResultForm();
      return;
    }

    if (result.semantic) {
      appendHtml('<p class="android-note result-after-query">手机本地 BGE 语义模型已运行，和电脑版用同一套 512 维向量；结果只是候选，不是现场诊断结论。</p>');
      if (result.lowConfidence) {
        appendHtml('<div class="notice notice-warning result-after-query"><p>案例库里没有特别接近的情况。下面几条只是「相对像」，先别当成结论。</p></div>');
      }
    } else {
      appendHtml('<p class="android-note result-after-query">现在这次用的是关键词候选，不是语义模型。</p>');
    }

    appendHtml('<p class="eyebrow result-eyebrow result-after-query">最像你的情况</p>');
    var topBox = document.createElement("div");
    topBox.className = "result-after-query";
    topBox.innerHTML = data.cards[hits[0].id];
    root.appendChild(topBox);

    if (hits.length > 1) {
      var others = hits.slice(1).map(function (h) {
        var c = data.cases.find(function (x) { return x.id === h.id; });
        return '<a class="other-card" href="case_' + c.id + '.html">' +
          '<span class="other-code">' + c.id + '</span>' +
          '<span class="other-main"><strong>' + esc(c.title) + '</strong>' +
          '<span>' + esc(c.short) + '</span></span>' +
          '<span class="other-arrow">→</span></a>';
      }).join("");
      appendHtml('<section class="other-cases result-after-query"><h2>如果上面都不对，再看这些</h2>' +
        '<div class="other-list">' + others + '</div></section>');
    }
    if (window.NHLocalState) window.NHLocalState.addRecent(query, hits[0].id);
    appendLocalFeedback(query, hits[0].id);
    appendResultForm();
  }

  runSearch(q);

  // Retry without reloading the page keeps the loaded AI model in memory.
  document.addEventListener("submit", function (event) {
    var form = event.target;
    if (!form || form.action.indexOf("search.html") === -1) return;
    event.preventDefault();
    var next = (form.querySelector('input[name="q"]') || {}).value || "";
    next = core.cleanQuery(next);
    if (!next) return;
    q = next;
    var title = document.getElementById("query-title");
    if (title) title.textContent = q;
    var retryInput = document.getElementById("retry-q");
    if (retryInput) retryInput.value = q;
    try { history.replaceState(null, "", "search.html?q=" + encodeURIComponent(q)); } catch (e) {}
    runSearch(q);
  });
})();
