/* core/actions.js —— 全局动作总线：模块可在加载期注册处理器（app.js 之前就绪） */
(function () {
  "use strict";
  var WS = (window.WS = window.WS || {});

  var ROUTES = {
    "plan:new": "plans",
    "task:new:ticket": "tasks",
    "task:new:bug": "tasks",
    "task:new:review": "tasks",
    "doc:new": "knowledge",
    "build:run": "engineering",
    "media:upload": "media",
    "notes:new": "notes"
  };

  WS.actions = {
    handlers: {},
    register: function (action, fn) {
      if (action && typeof fn === "function") this.handlers[action] = fn;
    },
    has: function (action) { return typeof this.handlers[action] === "function"; },
    run: function (action, arg) {
      var h = this.handlers[action];
      if (typeof h === "function") { h(arg); return true; }
      var route = ROUTES[action];
      if (route && WS.router && WS.router.go) {
        WS.router.go(route);
        if (WS.ui && WS.ui.toast) WS.ui.toast("已进入对应模块，可继续操作", "info");
        return true;
      }
      if (WS.ui && WS.ui.toast) WS.ui.toast("该操作暂不可用", "warn");
      return false;
    }
  };
})();
