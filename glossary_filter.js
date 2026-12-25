(function () {
  var form = document.querySelector(".glossary-search");
  var input = form && form.querySelector('input[name="q"]');
  if (!form || !input) return;
  var items = Array.prototype.slice.call(document.querySelectorAll(".glossary-item"));
  var count = document.querySelector(".glossary-count");
  var grid = document.querySelector(".glossary-grid");
  var empty = document.createElement("div");
  empty.className = "notice notice-warning";
  empty.style.display = "none";
  empty.innerHTML = "<h2>术语表里没找到</h2><p>换个短一点的词试试，比如 DNS、网关、IP。</p>";
  if (grid) grid.parentNode.insertBefore(empty, grid);

  function apply() {
    var q = (input.value || "").trim().toLowerCase();
    var shown = 0;
    items.forEach(function (item) {
      var yes = !q || item.innerText.toLowerCase().indexOf(q) !== -1;
      item.style.display = yes ? "" : "none";
      if (yes) shown++;
    });
    if (count) count.textContent = "共 " + items.length + " 个词" + (q ? "，找到 " + shown + " 个" : "");
    empty.style.display = q && shown === 0 ? "block" : "none";
    if (grid) grid.style.display = shown ? "" : "none";
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); apply(); });
  input.addEventListener("input", apply);
})();
