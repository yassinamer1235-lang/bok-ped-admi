// ======================================================
// لوحة الإدارة الشاملة - النسخة الكاملة النهائية
// ======================================================

const ADMIN_UID = "zuwXPgS4TPYF5GyAYEPEOrsYV0z1";
const durationNames = ["يوم واحد", "أسبوع", "شهر", "3 أشهر", "12 شهراً"];
const durationTypes = ["day", "week", "month", "3months", "year"];
const durationDays = [1, 7, 30, 90, 365];

const auth = firebase.auth();
const db = firebase.database();
const usersRef = db.ref("users");
const numbersRef = db.ref("accountNumbers");
const accountsRef = db.ref("accounts");
const requestsRef = db.ref("requests");
const updateRef = db.ref("app_update");
const messagesRef = db.ref("messages");
const customerAuth = firebase.app("customerAuth").auth();

let allRequests = [];

const $ = id => document.getElementById(id);

// ==================== أدوات مساعدة ====================

function showToast(msg, type = "info") {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast " + (type === "error" ? "error" : type === "success" ? "success" : "");
  t.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add("hidden"), 3500);
}

function openModal(title, html) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = html;
  $("modal").classList.remove("hidden");
}

function closeModal() {
  $("modal").classList.add("hidden");
  $("modalBody").innerHTML = "";
}

$("modalClose").onclick = closeModal;
$("modal").onclick = e => { if (e.target === $("modal")) closeModal(); };

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ==================== تسجيل الدخول ====================

$("loginBtn").onclick = async () => {
  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;

  if (!email) { $("loginError").textContent = "أدخل البريد الإلكتروني"; return; }
  if (!password) { $("loginError").textContent = "أدخل كلمة المرور"; return; }

  $("loginBtn").disabled = true;
  $("loginError").textContent = "";

  try {
    const cred = await auth.signInWithEmailAndPassword(email, password);
    if (cred.user.uid !== ADMIN_UID) {
      await auth.signOut();
      $("loginError").textContent = "غير مصرح بالدخول — UID غير مطابق";
      $("loginBtn").disabled = false;
    }
  } catch (e) {
    let msg = "خطأ غير معروف";
    if (e.code === "auth/wrong-password") msg = "كلمة المرور خاطئة";
    else if (e.code === "auth/user-not-found") msg = "المستخدم غير موجود";
    else if (e.code === "auth/invalid-email") msg = "البريد الإلكتروني غير صحيح";
    else if (e.code === "auth/invalid-credential") msg = "البريد أو كلمة المرور خاطئة";
    else if (e.code === "auth/unauthorized-domain") msg = "الدومين غير مصرح به في Firebase";
    else if (e.code === "auth/too-many-requests") msg = "محاولات كثيرة — حاول لاحقاً";
    else if (e.code === "auth/network-request-failed") msg = "فشل الاتصال بالإنترنت";
    else if (e.code === "auth/api-key-not-valid") msg = "مفتاح API غير صحيح";
    else if (e.code === "auth/operation-not-allowed") msg = "طريقة الدخول Email/Password غير مفعلة";
    else msg = e.message || msg;

    $("loginError").textContent = msg;
    $("loginBtn").disabled = false;
  }
};

$("logoutBtn").onclick = async () => { await auth.signOut(); };

auth.onAuthStateChanged(user => {
  if (user && user.uid === ADMIN_UID) {
    $("loginScreen").classList.add("hidden");
    $("dashboard").classList.remove("hidden");
    $("loginBtn").disabled = false;
  } else {
    if (user) auth.signOut();
    $("loginScreen").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
    $("loginBtn").disabled = false;
  }
});

// ==================== قائمة الأزرار ====================

document.querySelectorAll(".menu-btn").forEach(btn => {
  btn.onclick = () => {
    const a = btn.dataset.action;
    if (a === "createAccount") showCreateAccount();
    else if (a === "renewSubscription") showRenewSubscription();
    else if (a === "disableUser") showDisableUser();
    else if (a === "enableUser") showEnableUser();
    else if (a === "usersList") showUsersList();
    else if (a === "requestsList") showRequestsList();
    else if (a === "appUpdate") showAppUpdate();
    else if (a === "sendMessage") showSendMessage();
    else if (a === "manageBalance") showManageBalance();
  };
});

// ==================== 1. إنشاء حساب ====================

async function generateUniqueNumber() {
  for (let i = 0; i < 10; i++) {
    const num = String(1000000 + Math.floor(Math.random() * 9000000));
    const res = await numbersRef.child(num).transaction(cur => {
      if (cur !== null) return;
      return "pending";
    });
    if (res.committed) return num;
  }
  throw new Error("لم نتمكن من إيجاد رقم حساب فريد");
}

function showCreateAccount() {
  openModal("فتح حساب جديد", `
    <input type="text" class="field" id="ca_username" placeholder="اسم المستخدم">
    <input type="password" class="field" id="ca_password" placeholder="كلمة المرور - 6 أحرف على الأقل">
    <select class="field" id="ca_duration">
      ${durationNames.map((n, i) => `<option value="${i}">${n}</option>`).join("")}
    </select>
    <div class="btn-group">
      <button class="btn btn-primary" id="ca_submit">إنشاء الحساب</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("ca_submit").onclick = async () => {
    const username = $("ca_username").value.trim();
    const password = $("ca_password").value;
    const idx = parseInt($("ca_duration").value);

    if (!username) return showToast("أدخل اسم المستخدم", "error");
    if (/[\/.#$\[\]]/.test(username)) return showToast("اسم المستخدم غير صالح", "error");
    if (password.length < 6) return showToast("الحد الأدنى 6 أحرف", "error");

    $("ca_submit").disabled = true;
    let number = null, createdUid = null;

    try {
      number = await generateUniqueNumber();
      const now = Date.now();
      const end = now + durationDays[idx] * 86400000;
      const email = `${number}@bok-ped.firebaseapp.com`;

      const cred = await customerAuth.createUserWithEmailAndPassword(email, password);
      createdUid = cred.user.uid;

      const data = {
        uid: createdUid,
        username,
        accountNumber: number,
        email,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
        subscriptionType: durationTypes[idx],
        subscriptionName: durationNames[idx],
        subscriptionStart: now,
        subscriptionEnd: end,
        active: true,
        disabled: false,
        balance: 0
      };

      const updates = {};
      updates[`users/${createdUid}`] = data;
      updates[`accountNumbers/${number}`] = { uid: createdUid };
      updates[`accounts/${number}/balance`] = 0;

      await db.ref().update(updates);
      await customerAuth.signOut();

      openModal("تم إنشاء الحساب بنجاح", `
        <div class="info-box">
          رقم الحساب: ${number}<br>
          اسم المستخدم: ${escapeHtml(username)}<br>
          كلمة المرور: ${escapeHtml(password)}<br>
          الرصيد: 0
        </div>
        <button class="btn btn-primary" onclick="closeModal()">حسناً</button>
      `);
    } catch (e) {
      if (number) await numbersRef.child(number).remove().catch(() => {});
      if (createdUid) {
        try {
          if (customerAuth.currentUser) await customerAuth.currentUser.delete();
          await customerAuth.signOut();
        } catch (_) {}
      }
      $("ca_submit").disabled = false;
      showToast("فشل: " + (e.message || "خطأ"), "error");
    }
  };
}

// ==================== 2. تجديد الاشتراك ====================

function showRenewSubscription() {
  openModal("تجديد الاشتراك", `
    <input type="text" class="field" id="rs_account" placeholder="رقم الحساب المكون من 7 أرقام" maxlength="7">
    <select class="field" id="rs_duration">
      ${durationNames.map((n, i) => `<option value="${i}">${n}</option>`).join("")}
    </select>
    <div class="btn-group">
      <button class="btn btn-primary" id="rs_submit">تجديد</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("rs_submit").onclick = async () => {
    const number = $("rs_account").value.trim();
    const idx = parseInt($("rs_duration").value);
    if (!/^[0-9]{7}$/.test(number)) return showToast("رقم الحساب غير صحيح", "error");

    $("rs_submit").disabled = true;
    try {
      const snap = await numbersRef.child(number).once("value");
      let uid = null;
      const val = snap.val();
      if (typeof val === "string") uid = val;
      else if (val && val.uid) uid = val.uid;

      if (!uid) {
        showToast("الحساب غير موجود", "error");
        $("rs_submit").disabled = false;
        return;
      }

      const userSnap = await usersRef.child(uid).once("value");
      const u = userSnap.val();
      if (!u) {
        showToast("المستخدم غير موجود", "error");
        $("rs_submit").disabled = false;
        return;
      }

      const now = Date.now();
      const base = (u.subscriptionEnd && u.subscriptionEnd > now) ? u.subscriptionEnd : now;
      const end = base + durationDays[idx] * 86400000;

      await usersRef.child(uid).update({
        subscriptionType: durationTypes[idx],
        subscriptionName: durationNames[idx],
        subscriptionEnd: end,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });

      showToast("تم تجديد الاشتراك بنجاح", "success");
      closeModal();
    } catch (e) {
      $("rs_submit").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };
}

// ==================== 3. تعطيل ====================

function showDisableUser() {
  openModal("تعطيل مستخدم", `
    <input type="text" class="field" id="du_account" placeholder="رقم الحساب (لتعطيل مستخدم واحد)" maxlength="7">
    <button class="btn btn-danger" style="width:100%" id="du_all">⚠️ تعطيل جميع المستخدمين دفعة واحدة</button>
    <div class="btn-group">
      <button class="btn btn-primary" id="du_submit">تعطيل المستخدم المحدد</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("du_submit").onclick = async () => {
    const number = $("du_account").value.trim();
    if (!/^[0-9]{7}$/.test(number)) return showToast("رقم الحساب غير صحيح", "error");
    $("du_submit").disabled = true;

    try {
      const snap = await numbersRef.child(number).once("value");
      const val = snap.val();
      let uid = (val && val.uid) ? val.uid : (typeof val === "string" ? val : null);
      if (!uid) {
        showToast("الحساب غير موجود", "error");
        $("du_submit").disabled = false;
        return;
      }
      await usersRef.child(uid).update({
        active: false,
        disabled: true,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
      showToast("تم تعطيل الحساب", "success");
      closeModal();
    } catch (e) {
      $("du_submit").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };

  $("du_all").onclick = async () => {
    if (!confirm("تعطيل جميع المستخدمين؟ لن يتمكن أحد من الدخول.")) return;
    $("du_all").disabled = true;
    try {
      const snap = await usersRef.once("value");
      const batch = {};
      snap.forEach(c => {
        batch[`${c.key}/active`] = false;
        batch[`${c.key}/disabled`] = true;
        batch[`${c.key}/updatedAt`] = firebase.database.ServerValue.TIMESTAMP;
      });
      if (Object.keys(batch).length === 0) {
        showToast("لا يوجد مستخدمون", "error");
        $("du_all").disabled = false;
        return;
      }
      await usersRef.update(batch);
      showToast("تم تعطيل جميع المستخدمين", "success");
      closeModal();
    } catch (e) {
      $("du_all").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };
}

// ==================== 4. تفعيل ====================

function showEnableUser() {
  openModal("تفعيل مستخدم", `
    <input type="text" class="field" id="eu_account" placeholder="رقم الحساب (لتفعيل مستخدم واحد)" maxlength="7">
    <button class="btn btn-success" style="width:100%" id="eu_all">✅ تفعيل جميع المستخدمين</button>
    <div class="btn-group">
      <button class="btn btn-primary" id="eu_submit">تفعيل المستخدم المحدد</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("eu_submit").onclick = async () => {
    const number = $("eu_account").value.trim();
    if (!/^[0-9]{7}$/.test(number)) return showToast("رقم الحساب غير صحيح", "error");
    $("eu_submit").disabled = true;

    try {
      const snap = await numbersRef.child(number).once("value");
      const val = snap.val();
      let uid = (val && val.uid) ? val.uid : (typeof val === "string" ? val : null);
      if (!uid) {
        showToast("الحساب غير موجود", "error");
        $("eu_submit").disabled = false;
        return;
      }
      await usersRef.child(uid).update({
        active: true,
        disabled: false,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });
      showToast("تم تفعيل الحساب", "success");
      closeModal();
    } catch (e) {
      $("eu_submit").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };

  $("eu_all").onclick = async () => {
    if (!confirm("تفعيل جميع المستخدمين؟")) return;
    $("eu_all").disabled = true;
    try {
      const snap = await usersRef.once("value");
      const batch = {};
      snap.forEach(c => {
        batch[`${c.key}/active`] = true;
        batch[`${c.key}/disabled`] = false;
        batch[`${c.key}/updatedAt`] = firebase.database.ServerValue.TIMESTAMP;
      });
      if (Object.keys(batch).length === 0) {
        showToast("لا يوجد مستخدمون", "error");
        $("eu_all").disabled = false;
        return;
      }
      await usersRef.update(batch);
      showToast("تم تفعيل جميع المستخدمين", "success");
      closeModal();
    } catch (e) {
      $("eu_all").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };
}

// ==================== 5. عرض المستخدمين ====================

async function showUsersList() {
  openModal("جميع المستخدمين", '<p style="text-align:center;padding:20px">جارٍ التحميل...</p>');
  try {
    const snap = await usersRef.once("value");
    let html = "", count = 0;
    snap.forEach(c => {
      count++;
      const u = c.val();
      const active = u.active === true;
      const expiry = u.subscriptionEnd
        ? new Date(u.subscriptionEnd).toLocaleDateString("en-GB")
        : "غير محدد";
      html += `<div class="card"><div class="card-content">
        الاسم: ${escapeHtml(u.username || "-")}
        رقم الحساب: ${escapeHtml(u.accountNumber || "-")}
        الاشتراك: ${escapeHtml(u.subscriptionName || "-")}
        تاريخ الانتهاء: ${expiry}
        الحالة: ${active ? "نشط" : "معطل"}
        الجهاز: ${escapeHtml(u.deviceId || "غير مرتبط")}
      </div></div>`;
    });
    openModal(`جميع المستخدمين (${count})`,
      `<div class="list-container">${html || '<p style="text-align:center;color:#888;padding:20px">لا يوجد مستخدمون</p>'}</div>`);
  } catch (e) {
    showToast("فشل: " + e.message, "error");
    closeModal();
  }
}

// ==================== 6. إدارة الطلبات ====================

async function showRequestsList() {
  openModal("إدارة الطلبات", '<p style="text-align:center;padding:20px">جارٍ التحميل...</p>');
  try {
    const snap = await requestsRef.once("value");
    allRequests = [];
    snap.forEach(c => allRequests.push({ key: c.key, data: c.val() }));

    openModal("إدارة الطلبات", `
      <input type="text" class="field" id="rl_search" placeholder="ابحث برقم الحساب أو اسم العميل">
      <select class="field" id="rl_filter">
        <option value="all">جميع الطلبات</option>
        <option value="pending">المعلقة</option>
        <option value="completed">المكتملة</option>
        <option value="rejected">المرفوضة</option>
      </select>
      <button class="btn btn-danger" style="width:100%;margin:10px 0" id="rl_delete_all">🗑️ حذف (المعلقة والمرفوضة)</button>
      <div class="info-box" id="rl_count"></div>
      <div class="list-container" id="rl_list"></div>
    `);

    const render = () => {
      const q = ($("rl_search")?.value || "").toLowerCase();
      const f = $("rl_filter")?.value || "all";
      let html = "", n = 0;

      allRequests.forEach(it => {
        const r = it.data || {};
        const num = r.accountNumber || it.key;
        const nm = r.name || "-";
        const st = r.status || "pending";
        if (f !== "all" && f !== st) return;
        if (q && !((num + " " + nm).toLowerCase().includes(q))) return;
        n++;
        const stTxt = st === "completed" ? "مكتمل" : st === "rejected" ? "مرفوض" : "معلق";
        html += `<div class="card" style="cursor:pointer" data-key="${it.key}"><div class="card-content">
          رقم الحساب: ${escapeHtml(num)}
          الاسم: ${escapeHtml(nm)}
          الحالة: ${stTxt}
          اضغط لعرض التفاصيل
        </div></div>`;
      });

      $("rl_count").textContent = `عدد الطلبات المعروضة: ${n}`;
      $("rl_list").innerHTML = html || '<p style="text-align:center;color:#888;padding:20px">لا توجد طلبات</p>';

      $("rl_list").querySelectorAll("[data-key]").forEach(el => {
        el.onclick = () => showRequestDetail(el.dataset.key);
      });
    };

    $("rl_search").oninput = render;
    $("rl_filter").onchange = render;

    $("rl_delete_all").onclick = async () => {
      if (!confirm("حذف الطلبات المعلقة والمرفوضة؟")) return;
      const batch = {};
      let c = 0;
      allRequests.forEach(it => {
        const s = (it.data && it.data.status) || "pending";
        if (s === "pending" || s === "rejected") { batch[it.key] = null; c++; }
      });
      if (!c) return showToast("لا توجد طلبات للحذف", "error");
      try {
        await requestsRef.update(batch);
        showToast("تم الحذف", "success");
        closeModal();
      } catch (e) {
        showToast("فشل: " + e.message, "error");
      }
    };

    render();
  } catch (e) {
    showToast("فشل: " + e.message, "error");
    closeModal();
  }
}

async function showRequestDetail(key) {
  try {
    const snap = await requestsRef.child(key).once("value");
    if (!snap.exists()) return showToast("الطلب لم يعد موجوداً", "error");
    const r = snap.val();
    const st = r.status || "pending";

    openModal("تعديل أو إدارة الطلب", `
      <input type="text" class="field" id="rd_16" placeholder="رقم الحساب (16 رقماً)" maxlength="16" value="${escapeHtml(r.accountNumber16 || "")}">
      <input type="text" class="field" id="rd_name" placeholder="اسم العميل" value="${escapeHtml(r.name || "")}">
      <input type="text" class="field" id="rd_branch" placeholder="الفرع" value="${escapeHtml(r.branch || "")}">
      <input type="text" class="field" id="rd_type" placeholder="نوع الحساب" value="${escapeHtml(r.accountType || "")}">
      <div class="info-box">
        رقم الطلب: ${escapeHtml(key)}<br>
        UID: ${escapeHtml(r.uid || "غير موجود")}<br>
        الحالة: ${st}
      </div>
      ${(st === "pending" || st === "rejected") ? '<button class="btn btn-danger" style="width:100%" id="rd_delete">حذف الطلب نهائياً</button>' : ""}
      <div class="btn-group">
        <button class="btn btn-primary" id="rd_save">حفظ التعديلات</button>
        <button class="btn btn-success" id="rd_accept">قبول وإكمال</button>
        <button class="btn btn-danger" id="rd_reject">رفض</button>
      </div>
    `);

    const validate = () => {
      const v16 = $("rd_16").value.trim();
      const n = $("rd_name").value.trim();
      const b = $("rd_branch").value.trim();
      const t = $("rd_type").value.trim();
      if (!/^[0-9]{16}$/.test(v16)) { showToast("رقم الحساب يجب أن يكون 16 رقماً", "error"); return null; }
      if (!n || !b || !t) { showToast("أكمل جميع البيانات", "error"); return null; }
      return { accountNumber16: v16, name: n, branch: b, accountType: t };
    };

    $("rd_save").onclick = async () => {
      const d = validate();
      if (!d) return;
      $("rd_save").disabled = true;
      try {
        await requestsRef.child(key).update({
          ...d,
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم حفظ التعديلات", "success");
        closeModal();
      } catch (e) {
        $("rd_save").disabled = false;
        showToast("فشل: " + e.message, "error");
      }
    };

    $("rd_accept").onclick = async () => {
      const d = validate();
      if (!d) return;
      $("rd_accept").disabled = true;
      try {
        await requestsRef.child(key).update({
          ...d,
          status: "completed",
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم قبول الطلب", "success");
        closeModal();
      } catch (e) {
        $("rd_accept").disabled = false;
        showToast("فشل: " + e.message, "error");
      }
    };

    $("rd_reject").onclick = async () => {
      if (!confirm("رفض الطلب؟")) return;
      try {
        await requestsRef.child(key).update({
          status: "rejected",
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم رفض الطلب", "success");
        closeModal();
      } catch (e) {
        showToast("فشل: " + e.message, "error");
      }
    };

    if ($("rd_delete")) {
      $("rd_delete").onclick = async () => {
        if (!confirm("حذف الطلب نهائياً؟")) return;
        try {
          await requestsRef.child(key).remove();
          showToast("تم الحذف", "success");
          closeModal();
        } catch (e) {
          showToast("فشل: " + e.message, "error");
        }
      };
    }
  } catch (e) {
    showToast("فشل: " + e.message, "error");
  }
}

// ==================== 7. تحديث التطبيق ====================

async function showAppUpdate() {
  let c = {};
  try { c = (await updateRef.once("value")).val() || {}; } catch (_) {}

  openModal("إدارة تحديث التطبيق", `
    <input type="text" class="field" id="au_version" placeholder="رقم الإصدار - مثال 1.0.1" value="${escapeHtml(c.version || "")}">
    <input type="text" class="field" id="au_code" placeholder="رقم الإصدار الداخلي" value="${c.versionCode || ""}">
    <input type="text" class="field" id="au_url" placeholder="رابط تحميل APK" value="${escapeHtml(c.apkUrl || "")}">
    <textarea class="field" id="au_message" placeholder="رسالة التحديث">${escapeHtml(c.message || "")}</textarea>
    <div class="checkbox-row">
      <input type="checkbox" id="au_force" ${c.forceUpdate ? "checked" : ""}>
      <label for="au_force">إجبار المستخدم على التحديث</label>
    </div>
    <div class="btn-group">
      <button class="btn btn-primary" id="au_submit">نشر التحديث</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("au_submit").onclick = async () => {
    const v = $("au_version").value.trim();
    const code = $("au_code").value.trim();
    const u = $("au_url").value.trim();
    const m = $("au_message").value.trim();

    if (!v) return showToast("أدخل رقم الإصدار", "error");
    if (!/^[0-9]+$/.test(code)) return showToast("رقم الإصدار الداخلي غير صحيح", "error");
    if (!/^https?:\/\//.test(u)) return showToast("رابط التحميل غير صحيح", "error");
    if (!m) return showToast("أدخل رسالة التحديث", "error");

    $("au_submit").disabled = true;
    try {
      await updateRef.set({
        version: v,
        versionCode: parseInt(code),
        apkUrl: u,
        message: m,
        forceUpdate: $("au_force").checked,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
        updatedBy: ADMIN_UID
      });
      showToast("تم نشر التحديث", "success");
      closeModal();
    } catch (e) {
      $("au_submit").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };
}

// ==================== 8. إرسال رسالة ====================

function showSendMessage() {
  openModal("إرسال رسالة عامة", `
    <input type="text" class="field" id="sm_title" placeholder="عنوان الرسالة">
    <textarea class="field" id="sm_body" placeholder="اكتب الرسالة لجميع المستخدمين"></textarea>
    <div class="checkbox-row">
      <input type="checkbox" id="sm_pin">
      <label for="sm_pin">تثبيت الرسالة في كل دخول</label>
    </div>
    <div class="btn-group">
      <button class="btn btn-primary" id="sm_submit">إرسال</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("sm_submit").onclick = async () => {
    const t = $("sm_title").value.trim();
    const b = $("sm_body").value.trim();
    if (!t) return showToast("أدخل عنوان الرسالة", "error");
    if (!b) return showToast("اكتب محتوى الرسالة", "error");

    $("sm_submit").disabled = true;
    try {
      await messagesRef.push({
        title: t,
        message: b,
        target: "all",
        pinned: $("sm_pin").checked,
        createdBy: ADMIN_UID,
        createdAt: firebase.database.ServerValue.TIMESTAMP
      });
      showToast("تم إرسال الرسالة", "success");
      closeModal();
    } catch (e) {
      $("sm_submit").disabled = false;
      showToast("فشل: " + e.message, "error");
    }
  };
}

// ==================== 9. إدارة الأرصدة (دمج 3 جداول) ====================

async function showManageBalance() {
  openModal("إدارة الأرصدة", '<p style="text-align:center;padding:20px">جارٍ التحميل...</p>');

  let usersSnap = null, numbersSnap = null, accountsSnap = null;

  try { usersSnap = await usersRef.once("value"); }
  catch (e) { console.error("[ManageBalance] users error:", e); }

  try { numbersSnap = await db.ref("accountNumbers").once("value"); }
  catch (e) { console.error("[ManageBalance] accountNumbers error:", e); }

  try { accountsSnap = await accountsRef.once("value"); }
  catch (e) { console.error("[ManageBalance] accounts error:", e); }

  // 1) المستخدمون من users
  const usersByUid = {};
  const usersByNumber = {};

  if (usersSnap) {
    usersSnap.forEach(c => {
      const v = c.val();
      if (v && typeof v === "object") {
        const uid = c.key;
        const item = { ...v, uid };
        usersByUid[uid] = item;
        if (v.accountNumber) {
          usersByNumber[String(v.accountNumber)] = item;
        }
      }
    });
  }

  // 2) أرقام الحسابات -> uid
  const numberToUid = {};
  if (numbersSnap) {
    numbersSnap.forEach(c => {
      const v = c.val();
      let uid = null;
      if (typeof v === "string") uid = v;
      else if (v && typeof v === "object" && v.uid) uid = v.uid;
      if (uid) numberToUid[String(c.key)] = uid;
    });
  }

  // 3) الأرصدة من accounts
  const numberToBalance = {};
  if (accountsSnap) {
    accountsSnap.forEach(c => {
      const v = c.val();
      if (v && v.balance !== undefined && v.balance !== null) {
        numberToBalance[String(c.key)] = v.balance;
      }
    });
  }

  // 4) دمج الكل بدون تكرار
  const merged = [];
  const seen = new Set();

  // أ) من users
  Object.values(usersByUid).forEach(u => {
    const num = u.accountNumber ? String(u.accountNumber) : "";
    const key = num || u.uid;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({
      uid: u.uid,
      number: num,
      name: u.username || "-",
      balance: numberToBalance[num] !== undefined
        ? numberToBalance[num]
        : (u.balance !== undefined ? u.balance : 0)
    });
  });

  // ب) من accountNumbers (لو فيه أرقام مش في users)
  Object.entries(numberToUid).forEach(([num, uid]) => {
    if (seen.has(num)) return;
    seen.add(num);
    const u = usersByUid[uid] || {};
    merged.push({
      uid: uid,
      number: num,
      name: u.username || "-",
      balance: numberToBalance[num] !== undefined
        ? numberToBalance[num]
        : (u.balance !== undefined ? u.balance : 0)
    });
  });

  // ج) من accounts (لو فيه أرقام مش في الاثنين)
  Object.keys(numberToBalance).forEach(num => {
    if (seen.has(num)) return;
    seen.add(num);
    const u = usersByNumber[num] || {};
    merged.push({
      uid: u.uid || numberToUid[num] || "",
      number: num,
      name: u.username || "-",
      balance: numberToBalance[num]
    });
  });

  console.log("[ManageBalance] merged total:", merged.length);

  openModal(`إدارة الأرصدة (${merged.length} حساب)`, `
    <input type="text" class="field" id="mb_search" placeholder="ابحث بالرقم أو الاسم أو UID">
    <div class="info-box" id="mb_count"></div>
    <div class="list-container" id="mb_list"></div>
  `);

  const render = () => {
    const q = ($("mb_search")?.value || "").trim().toLowerCase();
    let html = "", n = 0;

    merged.forEach(item => {
      const txt = `${item.name} ${item.number} ${item.uid}`.toLowerCase();
      if (q && !txt.includes(q)) return;
      n++;

      html += `
        <div class="card">
          <div class="card-content">
            اسم المستخدم: ${escapeHtml(item.name || "-")}<br>
            رقم الحساب: ${escapeHtml(item.number || "-")}<br>
            الرصيد الحالي: ${item.balance}<br>
            UID: ${escapeHtml(item.uid || "-")}
          </div>
          <button class="btn btn-primary" style="width:100%;margin-top:10px"
            data-uid="${escapeHtml(item.uid || "")}"
            data-number="${escapeHtml(item.number || "")}"
            data-name="${escapeHtml(item.name || "")}"
            data-balance="${item.balance}">إدارة الرصيد</button>
        </div>
      `;
    });

    $("mb_count").textContent = `عدد المستخدمين المعروضين: ${n} من ${merged.length}`;
    $("mb_list").innerHTML = html || '<p style="text-align:center;color:#888;padding:20px">لا يوجد مستخدمون مطابقون</p>';

    $("mb_list").querySelectorAll("button[data-number]").forEach(b => {
      b.onclick = () => showEditBalance(
        b.dataset.uid,
        b.dataset.name,
        b.dataset.number,
        parseFloat(b.dataset.balance) || 0
      );
    });
  };

  $("mb_search").oninput = render;
  render();
}

function showEditBalance(uid, name, number, currentBalance) {
  if (!/^[0-9]{7}$/.test(number)) {
    return showToast("رقم الحساب غير صحيح: " + number, "error");
  }

  openModal("تعديل رصيد المستخدم", `
    <div class="info-box">
      المستخدم: ${escapeHtml(name || "-")}<br>
      رقم الحساب: ${escapeHtml(number)}<br>
      الرصيد الحالي: ${currentBalance}<br>
      UID: ${escapeHtml(uid || "غير متوفر")}
    </div>
    <select class="field" id="eb_op">
      <option value="0">إضافة رصيد</option>
      <option value="1">خصم رصيد</option>
      <option value="2">تعيين رصيد جديد</option>
    </select>
    <input type="number" class="field" id="eb_amount" placeholder="المبلغ" step="0.01" min="0">
    <div class="btn-group">
      <button class="btn btn-primary" id="eb_submit">حفظ</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("eb_submit").onclick = async () => {
    const op = parseInt($("eb_op").value);
    const txt = $("eb_amount").value.trim();
    if (!txt) return showToast("أدخل المبلغ", "error");

    const amount = parseFloat(txt);
    if (isNaN(amount) || amount <= 0) return showToast("أدخل مبلغاً أكبر من صفر", "error");
    if (amount > 9000000000000000) return showToast("المبلغ كبير جداً", "error");

    $("eb_submit").disabled = true;

    try {
      const snap = await accountsRef.child(number).child("balance").once("value");
      const oldBal = typeof snap.val() === "number" ? snap.val() : 0;
      let newBal = op === 0 ? oldBal + amount : op === 1 ? oldBal - amount : amount;

      if (newBal < 0) {
        showToast("الرصيد لا يمكن أن يكون سالباً", "error");
        $("eb_submit").disabled = false;
        return;
      }

      const updates = {};
      updates[`accounts/${number}/balance`] = newBal;
      if (uid) updates[`users/${uid}/balance`] = newBal;

      const added = op === 0 ? amount : (op === 2 ? newBal - oldBal : 0);
      if (added > 0) {
        const dKey = accountsRef.child(number).child("deposits").push().key;
        const dt = new Date();
        const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const dateTime =
          `${String(dt.getDate()).padStart(2,"0")}-${months[dt.getMonth()]}-${dt.getFullYear()} ` +
          `${String(dt.getHours()).padStart(2,"0")}:${String(dt.getMinutes()).padStart(2,"0")}:${String(dt.getSeconds()).padStart(2,"0")}`;
        const rnd = "202" + String(Math.floor(Math.random() * 1000000000)).padStart(9, "0");
        updates[`accounts/${number}/deposits/${dKey}`] = {
          amount: String(added),
          dateTime,
          description: "تحويل نقدي-بنكك # Transfe," + rnd
        };
      }

      await db.ref().update(updates);
      showToast(
        op === 0 ? "تمت زيادة الرصيد" : op === 1 ? "تم خصم الرصيد" : "تم تعيين الرصيد",
        "success"
      );
      closeModal();
    } catch (e) {
      $("eb_submit").disabled = false;
      showToast("فشل: " + (e.message || "خطأ"), "error");
    }
  };
}
