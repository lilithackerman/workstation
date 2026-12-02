/* ============================================================================
 * profile.js —— 个人资料弹窗（头像 / 昵称 / 称号）
 * 从旧版 app.js 抽出，保留 WS.app.openProfile 接口，供设置页与用户菜单调用。
 * ==========================================================================*/
(function () {
  "use strict";

  var WS = window.WS = window.WS || {};
  var store = WS.store;
  var ui = WS.ui;

  var AVATAR_TONES = [
    { id: "a1", name: "粉雾" }, { id: "a2", name: "薄荷" }, { id: "a3", name: "丁香" },
    { id: "a4", name: "奶油" }, { id: "a5", name: "天空" }
  ];

  function initialsOf(name) {
    var n = String(name || "").trim();
    if (!n) return "PW";
    if (/^[\x00-\x7F]+$/.test(n)) {
      return n.split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase() || "PW";
    }
    return n.slice(0, 2);
  }

  function resizeAvatar(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var size = 200;
          var c = document.createElement("canvas");
          c.width = size; c.height = size;
          var ctx = c.getContext("2d");
          var min = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, size, size);
          cb(c.toDataURL("image/jpeg", 0.86));
        } catch (e) { cb(null); }
      };
      img.onerror = function () { cb(null); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(null); };
    reader.readAsDataURL(file);
  }

  function openProfile() {
    var s = store.state;
    var draft = {
      avatar: s.user.avatar || "",
      tone: s.user.avatarTone || "a1",
      name: s.user.name || "",
      title: s.user.title || "独立创作者",
      email: s.user.email || ""
    };

    function avatarMarkup(cls) {
      if (draft.avatar) {
        return '<span class="avatar ' + cls + ' has-img ' + draft.tone + '"><img src="' + ui.esc(draft.avatar) + '" alt="" /></span>';
      }
      return '<span class="avatar ' + cls + " " + draft.tone + '">' + ui.esc(initialsOf(draft.name)) + "</span>";
    }

    var html =
      '<div class="profile-edit">' +
      '<div class="pe-top">' +
      '<div class="pe-avatar-slot" id="peAvatarSlot">' + avatarMarkup("lg") + "</div>" +
      '<div class="pe-top-main"><strong id="peName">' + ui.esc(draft.name) + "</strong>" +
      '<span class="muted" id="peTitle">' + ui.esc(draft.title) + "</span>" +
      '<div class="pe-actions">' +
      '<button type="button" class="btn xs primary" data-pf-upload>' + ui.icon("upload") + " 上传头像</button>" +
      '<button type="button" class="btn xs ghost" data-pf-reset>' + ui.icon("refresh") + " 用文字头像</button>" +
      '<span class="faint">方形裁剪 · 仅存本机</span>' +
      "</div></div></div>" +
      '<div class="field"><span class="label">文字头像配色</span><div class="avatar-tones" id="peTones">' +
      AVATAR_TONES.map(function (t) {
        return '<button type="button" class="avatar-tone ' + t.id + (draft.tone === t.id ? " active" : "") + '" data-pf-tone="' + t.id + '" title="' + ui.esc(t.name) + '" aria-label="' + ui.esc(t.name) + '"><span></span>' + ui.esc(t.name) + "</button>";
      }).join("") + "</div></div>" +
      '<div class="form-grid">' +
      '<label class="field"><span class="label">昵称</span><input class="input" id="pfName" maxlength="16" value="' + ui.esc(draft.name) + '" placeholder="你的名字" /></label>' +
      '<label class="field"><span class="label">职位 / 称号</span><input class="input" id="pfTitle" maxlength="20" value="' + ui.esc(draft.title) + '" placeholder="例如：独立创作者 / 世界观作者" /></label>' +
      "</div>" +
      '<label class="field full"><span class="label">邮箱（可选，仅本机展示）</span><input class="input" id="pfEmail" maxlength="60" value="' + ui.esc(draft.email) + '" placeholder="you@example.com" /></label>' +
      '<p class="faint pe-note">资料与头像随业务数据一起保存；服务端模式下会写入你自己的数据库，不上传第三方。</p>' +
      '<input type="file" id="pfFile" accept="image/*" hidden />' +
      "</div>";

    var m = ui.modal({
      title: "个人资料",
      sub: "换一个头像，写下你的称号",
      body: html,
      size: "narrow",
      actions: [
        { label: "取消", kind: "ghost" },
        {
          label: "保存修改", kind: "primary", onClick: function (close) {
            var nameEl = m.body.querySelector("#pfName");
            var titleEl = m.body.querySelector("#pfTitle");
            var emailEl = m.body.querySelector("#pfEmail");
            var name = (nameEl ? nameEl.value : draft.name).trim();
            if (!name) { ui.toast("昵称不能为空", "warn"); if (nameEl) nameEl.focus(); return false; }
            var u = store.state.user;
            u.name = name.slice(0, 16);
            u.title = (titleEl ? titleEl.value : draft.title).trim().slice(0, 20) || "独立创作者";
            u.email = (emailEl ? emailEl.value : draft.email).trim().slice(0, 60);
            u.avatar = draft.avatar;
            u.avatarTone = draft.tone;
            if (!u.avatar) u.initials = initialsOf(u.name);
            store.addAudit("更新个人资料", u.name + " · " + u.title, "update");
            store.commit("profile");
            ui.toast("个人资料已更新", "ok");
            close();
          }
        }
      ]
    });

    function paintAvatar() {
      var slot = m.body.querySelector("#peAvatarSlot");
      if (slot) slot.innerHTML = avatarMarkup("lg");
      var tones = m.body.querySelectorAll("[data-pf-tone]");
      Array.prototype.forEach.call(tones, function (t) {
        t.classList.toggle("active", t.getAttribute("data-pf-tone") === draft.tone);
      });
      var nm = m.body.querySelector("#peName");
      var tt = m.body.querySelector("#peTitle");
      var nameEl = m.body.querySelector("#pfName");
      var titleEl = m.body.querySelector("#pfTitle");
      draft.name = nameEl ? nameEl.value : draft.name;
      draft.title = titleEl ? titleEl.value : draft.title;
      if (nm) nm.textContent = draft.name || "未命名";
      if (tt) tt.textContent = draft.title || "独立创作者";
    }

    var file = m.body.querySelector("#pfFile");
    ui.delegate(m.body, "[data-pf-upload]", "click", function () { if (file) file.click(); });
    ui.delegate(m.body, "[data-pf-reset]", "click", function () {
      draft.avatar = "";
      paintAvatar();
      ui.toast("已切回文字头像", "info");
    });
    ui.delegate(m.body, "[data-pf-tone]", "click", function (e, btn) {
      draft.tone = btn.getAttribute("data-pf-tone");
      paintAvatar();
    });
    if (file) {
      file.addEventListener("change", function () {
        var f = file.files && file.files[0];
        if (!f) return;
        if (!/^image\//.test(f.type)) { ui.toast("请选择图片文件", "warn"); return; }
        if (f.size > 6 * 1024 * 1024) { ui.toast("图片太大了，请选择 6MB 以内的图片", "warn"); return; }
        resizeAvatar(f, function (url) {
          if (!url) { ui.toast("这张图片读取失败，换一张试试", "error"); return; }
          draft.avatar = url;
          paintAvatar();
          ui.toast("头像已选择，保存后生效", "ok");
        });
      });
    }
    ["#pfName", "#pfTitle"].forEach(function (sel) {
      var el = m.body.querySelector(sel);
      if (el) el.addEventListener("input", paintAvatar);
    });
  }

  WS.app = WS.app || {};
  WS.app.openProfile = openProfile;
})();
