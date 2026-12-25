(function (root) {
  var GENERIC = [
    "连不上网", "上不了网", "没有网", "没网", "不能上网", "无法上网",
    "网络不能用", "网络用不了", "网络不行", "网络不好", "网络有问题", "网络连接不上"
  ];
  var BROAD_SPECIFIC = [
    "wifi", "wi-fi", "无线", "网线", "有线", "热点", "流量", "dns", "dhcp",
    "ip", "网关", "路由", "光猫", "摄像头", "插座", "电视", "门锁", "音箱",
    "打印机", "配网", "密码", "登录", "认证", "掉线", "时好时坏", "延迟",
    "丢包", "端口", "静态", "代理", "vpn", "4g", "5g"
  ];
  var DEVICES = ["电脑", "手机", "平板", "笔记本", "摄像头", "插座", "电视", "门锁", "音箱", "打印机", "路由器", "光猫"];
  var IOT = ["摄像头", "插座", "灯泡", "门锁", "音箱", "网关", "zigbee", "扫地", "传感器", "电视", "智能家居", "智能设备", "matter"];
  var DETAILED = [
    "ip", "dns", "dhcp", "端口", "端口转发", "端口映射", "冲突", "静态", "169.254",
    "2.4g", "5g", "ap隔离", "ap 隔离", "带宽", "测速", "丢包", "延迟", "域名解析",
    "网关", "ping", "网卡", "代理", "vpn", "蓝牙", "mac过滤", "访客网络",
    "网速", "掉线", "时好时坏", "很慢", "网线", "有线", "路由器", "光猫", "宽带"
  ];
  var CONTEXT = [
    "网", "wifi", "wi-fi", "无线", "连接", "上网", "网页", "浏览器", "掉线",
    "慢", "搜不到", "密码", "流量", "4g", "5g", "ip", "dns", "dhcp", "端口",
    "登录", "认证", "热点"
  ];
  var DOMAIN_HINTS = [
    "网", "wifi", "wi-fi", "无线", "路由", "光猫", "网关", "dns", "dhcp", "ip",
    "地址", "摄像头", "监控", "智能", "设备", "插座", "灯泡", "门锁", "音箱",
    "传感器", "zigbee", "信号", "宽带", "连接", "连不上", "掉线", "离线",
    "端口", "密码", "ping", "2.4g", "5g", "lan", "wan", "mesh", "mac",
    "配网", "打不开", "登录", "认证", "网卡", "网线", "上网", "网页"
  ];
  function any(q, arr) { return arr.some(function (w) { return q.indexOf(w) !== -1; }); }

  function cleanQuery(q) {
    return String(q || "").trim().replace(/\s+/g, " ").slice(0, 200);
  }

  function looksNetworkRelated(q) {
    var ql = String(q || "").toLowerCase();
    return any(ql, DOMAIN_HINTS);
  }

  function isBroadQuestion(q) {
    var ql = String(q || "").toLowerCase().replace(/ /g, "");
    if (any(ql, ["所有", "全部", "全屋", "全家"])) return false;
    if (any(ql, GENERIC)) return !any(ql, BROAD_SPECIFIC);
    if (any(ql, ["wifi", "wi-fi", "无线"]) && any(ql, ["连不上", "连不了", "用不了", "上不了"])) {
      return !any(ql, DEVICES);
    }
    return false;
  }

  function triageRoute(q) {
    var ql = String(q || "").toLowerCase();
    if (!any(ql, CONTEXT)) return null;
    var phone = any(ql, ["手机", "平板", "iphone", "ipad", "android", "安卓"]);
    var computer = any(ql, ["电脑", "笔记本", "台式", "windows", "win10", "win11", "macos", "mac电脑", "苹果电脑", "linux", "ubuntu"]);
    if (!phone && !computer) return null;
    if (any(ql, ["所有", "全部", "全屋", "全家", "家里所有"])) return null;
    if (any(ql, IOT)) return null;
    if (any(ql, DETAILED)) return null;
    if (phone && computer) return "start";
    if (phone) {
      if (any(ql, ["流量", "4g", "5g", "话费", "sim"])) return "phone_data";
      if (any(ql, ["wifi", "wi-fi", "无线"]) && any(ql, ["连不上", "搜不到", "用不了", "连不起"])) return "phone_wifi";
      return "phone_how";
    }
    if (any(ql, ["windows", "win10", "win11"])) return "pc_windows_how";
    if (any(ql, ["macos", "mac电脑", "苹果电脑"]) || ql.indexOf("mac") !== -1) return "pc_macos_how";
    if (any(ql, ["linux", "ubuntu"])) return "pc_linux_how";
    return "computer_os";
  }

  function howtoRoute(q) {
    var ql = String(q || "").toLowerCase().replace(/ /g, "");
    if (ql.indexOf("路由器") !== -1 && any(ql, ["管理员", "管理密码", "后台密码", "登录密码"]) && any(ql, ["密码", "忘了", "忘记", "进不去", "打不开", "登录"])) return "router_admin";
    if (any(ql, ["wifi", "wi-fi", "无线"]) && ql.indexOf("密码") !== -1 && any(ql, ["忘记", "忘了", "查看", "怎么看", "怎么改", "如何改", "修改", "改密码", "在哪看"])) return "wifi_password";
    if (ql.indexOf("dns") !== -1 && any(ql, ["修改", "改", "设置", "设置成", "换成", "填"])) return "change_dns";
    if (ql.indexOf("冲突") !== -1) return null;
    if (any(ql, ["ip", "网关", "dns"]) && any(ql, ["怎么查看", "如何查看", "怎么看", "怎样看", "怎样查看", "在哪看", "哪里看", "在哪里看", "怎么查", "如何查", "查询", "查看", "是多少"])) return "lookup";
    return null;
  }

  function searchLex(raw) {
    if (!root.APP_DATA || !root.APP_DATA.tfidf) return [];
    var data = root.APP_DATA;
    var text = cleanQuery(raw).toLowerCase();
    var counts = {};
    for (var n = 1; n <= 3; n++) {
      for (var i = 0; i + n <= text.length; i++) {
        var gram = text.slice(i, i + n);
        counts[gram] = (counts[gram] || 0) + 1;
      }
    }
    var qv = {};
    var norm2 = 0;
    Object.keys(counts).forEach(function (gram) {
      var id = data.tfidf.vocab[gram];
      if (id === undefined) return;
      var w = (1 + Math.log(counts[gram])) * data.tfidf.idf[id];
      qv[id] = w;
      norm2 += w * w;
    });
    if (!norm2) return [];
    var norm = Math.sqrt(norm2);
    Object.keys(qv).forEach(function (k) { qv[k] /= norm; });
    var out = data.tfidf.docs.map(function (doc, i) {
      var s = 0;
      doc.forEach(function (pair) { s += pair[1] * (qv[pair[0]] || 0); });
      return { index: i, id: data.cases[i].id, score: s };
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.filter(function (x) { return x.score > 0; });
  }

  var core = {
    cleanQuery: cleanQuery,
    looksNetworkRelated: looksNetworkRelated,
    isBroadQuestion: isBroadQuestion,
    triageRoute: triageRoute,
    howtoRoute: howtoRoute,
    searchLex: searchLex
  };
  root.SEARCH_CORE = core;
  if (typeof module !== "undefined" && module.exports) module.exports = core;
})(typeof window !== "undefined" ? window : globalThis);
