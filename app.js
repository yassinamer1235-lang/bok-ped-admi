// ======================================================
// لوحة الإدارة الشاملة - الكود الكامل النهائي
// مطابق لكود الأندرويد + دمج جداول الأرصدة (18 مستخدم)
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

// تطبيق Firebase الفرعي لإنشاء حسابات العملاء دون تسجيل خروج المدير
const customerAuth = firebase.app("customerAuth").auth();

let allRequests = [];
let requestItems = [];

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
$("modal").onclick = e => {
  if (e.target === $("modal")) closeModal();
};

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isAdmin() {
  const u = auth.currentUser;
  return u && u.uid === ADMIN_UID;
}

// ==================== تسجيل الدخول ====================

$("loginBtn").onclick = async () => {
  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;

  if (!email) {
    $("loginError").textContent = "أدخل البريد الإلكتروني";
    return;
  }
  if (!password) {
    $("loginError").textContent = "أدخل كلمة المرور";
    return;
  }

  $("loginBtn").disabled = true;
  $("loginError").textContent = "";

  try {
    const cred = await auth.signInWithEmailAndPassword(email, password);
    if (cred.user.uid !== ADMIN_UID) {
      await auth.signOut();
      $("loginError").textContent = "غير مصرح بالدخول";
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

$("logoutBtn").onclick = async () => {
  await auth.signOut();
};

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

// ==================== 1 - إنشاء حساب جديد ====================

async function generateUniqueNumber() {
  for (let i = 0; i < 15; i++) {
    const number = String(1000000 + Math.floor(Math.random() * 9000000));
    const res = await numbersRef.child(number).transaction(currentData => {
      if (currentData !== null) return; // abort
      return "pending";
    });
    if (res.committed) return number;
  }
  throw new Error("رقم الحساب مستخدم، حاول مرة أخرى");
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
    const name = $("ca_username").value.trim();
    const pass = $("ca_password").value;
    const selected = parseInt($("ca_duration").value);

    if (name.length === 0) return showToast("أدخل اسم المستخدم", "error");
    if (name.includes("/") || name.includes(".") || name.includes("#") || name.includes("$") || name.includes("[") || name.includes("]")) {
      return showToast("اسم المستخدم غير صالح", "error");
    }
    if (pass.length < 6) return showToast("الحد الأدنى 6 أحرف", "error");
    if (selected < 0 || selected >= durationDays.length) return;

    if (!isAdmin()) return showToast("انتهت جلسة المدير", "error");

    $("ca_submit").disabled = true;
    let number = null;
    let createdUid = null;

    try {
      number = await generateUniqueNumber();

      const now = Date.now();
      const end = now + ((long_days => long_days)(durationDays[selected]) * 86400000);
      const email = number + "@bok-ped.firebaseapp.com";

      const cred = await customerAuth.createUserWithEmailAndPassword(email, pass);
      createdUid = cred.user.uid;

      const data = {
        uid: createdUid,
        username: name,
        accountNumber: number,
        email: email,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
        subscriptionType: durationTypes[selected],
        subscriptionName: durationNames[selected],
        subscriptionStart: now,
        subscriptionEnd: end,
        active: true,
        disabled: false,
        balance: 0
      };

      const updates = {};
      updates["users/" + createdUid] = data;
      updates["accountNumbers/" + number] = { uid: createdUid };
      updates["accounts/" + number + "/balance"] = 0;

      await db.ref().update(updates);
      await customerAuth.signOut();

      openModal("تم إنشاء الحساب بنجاح", `
        <div class="info-box">
          رقم الحساب: ${number}<br>
          اسم المستخدم: ${escapeHtml(name)}<br>
          كلمة المرور: ${escapeHtml(pass)}<br>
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
      showToast("فشل إنشاء الحساب: " + (e.message || "خطأ غير معروف"), "error");
    }
  };
}

// ==================== 2 - تجديد الاشتراك ====================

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
    const selected = parseInt($("rs_duration").value);

    if (!/^[0-9]{7}$/.test(number)) return showToast("رقم الحساب غير صحيح", "error");
    if (selected < 0 || selected >= durationDays.length) return;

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
      if (!userSnap.exists()) {
        showToast("المستخدم غير موجود", "error");
        $("rs_submit").disabled = false;
        return;
      }

      const u = userSnap.val();
      const oldEnd = u.subscriptionEnd || 0;
      const now = Date.now();
      const base = oldEnd > now ? oldEnd : now;
      const end = base + durationDays[selected] * 86400000;

      await usersRef.child(uid).update({
        subscriptionType: durationTypes[selected],
        subscriptionName: durationNames[selected],
        subscriptionEnd: end,
        updatedAt: firebase.database.ServerValue.TIMESTAMP
      });

      showToast("تم تجديد الاشتراك بنجاح", "success");
      closeModal();
    } catch (e) {
      $("rs_submit").disabled = false;
      showToast("فشل تجديد الاشتراك: " + (e.message || "خطأ"), "error");
    }
  };
}

// ==================== 3 - تعطيل مستخدم ====================

function showDisableUser() {
  openModal("تعطيل مستخدم", `
    <input type="text" class="field" id="du_account" placeholder="رقم الحساب (لتعطيل مستخدم واحد)" maxlength="7">
    <button class="btn btn-danger" style="width:100%" id="du_all">⚠️ تعطيل جميع المستخدمين دفعة واحدة</button>
    <div class="btn-group">
      <button class="btn btn-primary" id="du_submit">تعطيل المستخدم المحدّد</button>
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

      showToast("تم تعطيل الحساب بنجاح", "success");
      closeModal();
    } catch (e) {
      $("du_submit").disabled = false;
      showToast("فشل تعطيل الحساب", "error");
    }
  };

  $("du_all").onclick = async () => {
    if (!confirm("هل أنت متأكد من رغبتك في تعطيل جميع المستخدمين في التطبيق؟ لن يتمكن أي شخص من تسجيل الدخول حتى تعيد تفعيلهم.")) return;

    $("du_all").disabled = true;
    try {
      const snapshot = await usersRef.once("value");
      const batchUpdates = {};

      snapshot.forEach(userSnap => {
        const uid = userSnap.key;
        if (uid) {
          batchUpdates[uid + "/active"] = false;
          batchUpdates[uid + "/disabled"] = true;
          batchUpdates[uid + "/updatedAt"] = firebase.database.ServerValue.TIMESTAMP;
        }
      });

      if (Object.keys(batchUpdates).length === 0) {
        showToast("لا يوجد مستخدمون لتعطيلهم", "error");
        $("du_all").disabled = false;
        return;
      }

      await usersRef.update(batchUpdates);
      showToast("تم تعطيل جميع المستخدمين بنجاح", "success");
      closeModal();
    } catch (e) {
      $("du_all").disabled = false;
      showToast("فشل التعطيل الجماعي", "error");
    }
  };
}

// ==================== 4 - تفعيل مستخدم ====================

function showEnableUser() {
  openModal("تفعيل مستخدم", `
    <input type="text" class="field" id="eu_account" placeholder="رقم الحساب (لتفعيل مستخدم واحد)" maxlength="7">
    <button class="btn btn-success" style="width:100%" id="eu_all">✅ تفعيل جميع المستخدمين دفعة واحدة</button>
    <div class="btn-group">
      <button class="btn btn-primary" id="eu_submit">تفعيل المستخدم المحدّد</button>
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

      showToast("تم تفعيل الحساب بنجاح", "success");
      closeModal();
    } catch (e) {
      $("eu_submit").disabled = false;
      showToast("فشل تفعيل الحساب", "error");
    }
  };

  $("eu_all").onclick = async () => {
    if (!confirm("هل أنت متأكد من رغبتك في تفعيل جميع المستخدمين في التطبيق دفعة واحدة؟")) return;

    $("eu_all").disabled = true;
    try {
      const snapshot = await usersRef.once("value");
      const batchUpdates = {};

      snapshot.forEach(userSnap => {
        const uid = userSnap.key;
        if (uid) {
          batchUpdates[uid + "/active"] = true;
          batchUpdates[uid + "/disabled"] = false;
          batchUpdates[uid + "/updatedAt"] = firebase.database.ServerValue.TIMESTAMP;
        }
      });

      if (Object.keys(batchUpdates).length === 0) {
        showToast("لا يوجد مستخدمون لتفعيلهم", "error");
        $("eu_all").disabled = false;
        return;
      }

      await usersRef.update(batchUpdates);
      showToast("تم تفعيل جميع المستخدمين بنجاح", "success");
      closeModal();
    } catch (e) {
      $("eu_all").disabled = false;
      showToast("فشل التفعيل الجماعي", "error");
    }
  };
}

// ==================== 5 - عرض جميع المستخدمين ====================

async function showUsersList() {
  openModal("جميع المستخدمين", '<p style="text-align:center;padding:20px">جارٍ تحميل المستخدمين...</p>');

  try {
    const [usersSnap, numbersSnap, accountsSnap] = await Promise.all([
      usersRef.once("value"),
      numbersRef.once("value").catch(() => null),
      accountsRef.once("value").catch(() => null)
    ]);

    const usersByUid = {};
    const usersByNumber = {};
    usersSnap.forEach(c => {
      const v = c.val();
      if (v && typeof v === "object") {
        const item = { ...v, uid: c.key };
        usersByUid[c.key] = item;
        if (v.accountNumber) usersByNumber[String(v.accountNumber)] = item;
      }
    });

    const numberToUid = {};
    if (numbersSnap) {
      numbersSnap.forEach(c => {
        const v = c.val();
        let uid = typeof v === "string" ? v : (v && v.uid ? v.uid : null);
        if (uid) numberToUid[String(c.key)] = uid;
      });
    }

    const merged = [];
    const seen = new Set();

    Object.values(usersByUid).forEach(u => {
      const num = u.accountNumber ? String(u.accountNumber) : "";
      const key = num || u.uid;
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(u);
    });

    Object.entries(numberToUid).forEach(([num, uid]) => {
      if (seen.has(num)) return;
      seen.add(num);
      const u = usersByUid[uid] || {};
      merged.push({
        uid,
        username: u.username || "-",
        accountNumber: num,
        subscriptionName: u.subscriptionName || "-",
        subscriptionEnd: u.subscriptionEnd || null,
        active: u.active === true,
        deviceId: u.deviceId || null
      });
    });

    if (accountsSnap) {
      accountsSnap.forEach(c => {
        const num = String(c.key);
        if (seen.has(num)) return;
        seen.add(num);
        const u = usersByNumber[num] || {};
        merged.push({
          uid: u.uid || numberToUid[num] || "-",
          username: u.username || "-",
          accountNumber: num,
          subscriptionName: u.subscriptionName || "-",
          subscriptionEnd: u.subscriptionEnd || null,
          active: u.active === true,
          deviceId: u.deviceId || null
        });
      });
    }

    let html = "";
    let count = 0;

    merged.forEach(u => {
      count++;
      const name = u.username || "-";
      const number = u.accountNumber || "-";
      const sub = u.subscriptionName || "-";
      const device = u.deviceId || "غير مرتبط";
      const active = u.active === true;
      const expiry = u.subscriptionEnd
        ? new Date(u.subscriptionEnd).toLocaleDateString("en-GB")
        : "غير محدد";

      html += `
        <div class="card">
          <div class="card-content">
            الاسم: ${escapeHtml(name)}<br>
            رقم الحساب: ${escapeHtml(number)}<br>
            الاشتراك: ${escapeHtml(sub)}<br>
            تاريخ الانتهاء: ${expiry}<br>
            الحالة: ${active ? "نشط" : "معطل"}<br>
            الجهاز: ${escapeHtml(device)}
          </div>
        </div>
      `;
    });

    openModal(
      `جميع المستخدمين (${count})`,
      `<div class="list-container">${html || '<p style="text-align:center;color:#888;padding:20px">لا يوجد مستخدمون</p>'}</div>`
    );
  } catch (e) {
    showToast("فشل تحميل المستخدمين: " + (e.message || ""), "error");
    closeModal();
  }
}

// ==================== 6 - إدارة الطلبات ====================

async function showRequestsList() {
  openModal("إدارة الطلبات", '<p style="text-align:center;padding:20px">جارٍ تحميل الطلبات...</p>');

  try {
    const snap = await requestsRef.once("value");
    requestItems = [];
    snap.forEach(item => requestItems.push(item));

    openModal("إدارة الطلبات", `
      <input type="text" class="field" id="rl_search" placeholder="ابحث برقم الحساب أو اسم العميل">
      <select class="field" id="rl_filter">
        <option value="all">جميع الطلبات</option>
        <option value="pending">الطلبات المعلقة</option>
        <option value="completed">الطلبات المكتملة</option>
        <option value="rejected">الطلبات المرفوضة</option>
      </select>
      <button class="btn btn-danger" style="width:100%;margin:10px 0" id="rl_delete_all">🗑️ حذف جميع (المعلقة والمرفوضة)</button>
      <div class="info-box" id="rl_count"></div>
      <div class="list-container" id="rl_list"></div>
    `);

    const render = () => {
      const query = ($("rl_search")?.value || "").trim().toLowerCase();
      const selectedStatus = $("rl_filter")?.value || "all";
      let html = "";
      let count = 0;

      requestItems.forEach(item => {
        const key = item.key;
        const v = item.val() || {};
        let number = v.accountNumber || key;
        let name = v.name || "-";
        let status = v.status || "pending";

        if (selectedStatus !== "all" && selectedStatus !== status) return;
        const searchText = (number + " " + name).toLowerCase();
        if (query && !searchText.includes(query)) return;

        count++;
        let statusText = "معلق";
        if (status === "completed") statusText = "مكتمل";
        else if (status === "rejected") statusText = "مرفوض";

        html += `
          <div class="card" style="cursor:pointer" data-key="${escapeHtml(key)}">
            <div class="card-content">
              رقم الحساب: ${escapeHtml(number)}<br>
              الاسم: ${escapeHtml(name)}<br>
              الحالة: ${statusText}<br>
              اضغط لعرض التفاصيل والتعديل أو الحذف
            </div>
          </div>
        `;
      });

      $("rl_count").textContent = "عدد الطلبات المعروضة: " + count;
      $("rl_list").innerHTML = html || '<p style="text-align:center;color:#888;padding:20px">لا توجد طلبات</p>';

      $("rl_list").querySelectorAll("[data-key]").forEach(el => {
        el.onclick = () => showRequestDetail(el.dataset.key);
      });
    };

    $("rl_search").oninput = render;
    $("rl_filter").onchange = render;

    $("rl_delete_all").onclick = async () => {
      if (!confirm("هل أنت متأكد من رغبتك في حذف جميع الطلبات المعلقة والمرفوضة دفعة واحدة؟")) return;

      const batchUpdates = {};
      let targetsCount = 0;

      requestItems.forEach(item => {
        const v = item.val() || {};
        let status = v.status || "pending";
        if (status === "pending" || status === "rejected") {
          batchUpdates[item.key] = null;
          targetsCount++;
        }
      });

      if (targetsCount === 0) return showToast("لا توجد طلبات معلقة أو مرفوضة للحذف", "error");

      $("rl_delete_all").disabled = true;
      try {
        await requestsRef.update(batchUpdates);
        showToast("تم حذف جميع الطلبات المعلقة والمرفوضة بنجاح", "success");
        closeModal();
      } catch (e) {
        $("rl_delete_all").disabled = false;
        showToast("فشل الحذف الجماعي", "error");
      }
    };

    render();
  } catch (e) {
    showToast("فشل تحميل الطلبات: " + (e.message || ""), "error");
    closeModal();
  }
}

async function showRequestDetail(requestKey) {
  try {
    const snap = await requestsRef.child(requestKey).once("value");
    if (!snap.exists()) return showToast("هذا الطلب لم يعد موجوداً", "error");

    const request = snap.val();
    const currentStatus = request.status || "pending";

    openModal("تعديل أو إدارة الطلب", `
      <input type="text" class="field" id="rd_16" placeholder="رقم الحساب المكون من 16 رقماً" maxlength="16" value="${escapeHtml(request.accountNumber16 || "")}">
      <input type="text" class="field" id="rd_name" placeholder="اسم العميل" value="${escapeHtml(request.name || "")}">
      <input type="text" class="field" id="rd_branch" placeholder="الفرع" value="${escapeHtml(request.branch || "")}">
      <input type="text" class="field" id="rd_type" placeholder="نوع الحساب" value="${escapeHtml(request.accountType || "")}">
      <div class="info-box">
        رقم الطلب: ${escapeHtml(requestKey)}<br>
        UID: ${escapeHtml(request.uid || "غير موجود في هذا الطلب")}<br>
        الحالة الحالية: ${escapeHtml(currentStatus)}
      </div>
      ${(currentStatus === "pending" || currentStatus === "rejected") ? '<button class="btn btn-danger" style="width:100%;margin-bottom:10px" id="rd_delete">حذف الطلب نهائياً</button>' : ""}
      <div class="btn-group">
        <button class="btn btn-primary" id="rd_save">حفظ التعديلات</button>
        <button class="btn btn-success" id="rd_accept">قبول وإكمال</button>
        <button class="btn btn-danger" id="rd_reject">رفض الطلب</button>
      </div>
    `);

    const getValues = () => {
      const v16 = $("rd_16").value.trim();
      const name = $("rd_name").value.trim();
      const branch = $("rd_branch").value.trim();
      const type = $("rd_type").value.trim();

      if (!/^[0-9]{16}$/.test(v16)) {
        showToast("أدخل 16 رقماً صحيحاً", "error");
        return null;
      }
      if (!name) { showToast("أدخل اسم العميل", "error"); return null; }
      if (!branch) { showToast("أدخل الفرع", "error"); return null; }
      if (!type) { showToast("أدخل نوع الحساب", "error"); return null; }

      return {
        accountNumber16: v16,
        name: name,
        branch: branch,
        accountType: type
      };
    };

    $("rd_save").onclick = async () => {
      const values = getValues();
      if (!values) return;

      $("rd_save").disabled = true;
      try {
        await requestsRef.child(requestKey).update({
          ...values,
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم حفظ التعديلات", "success");
        closeModal();
      } catch (e) {
        $("rd_save").disabled = false;
        showToast("فشل الحفظ: " + (e.message || ""), "error");
      }
    };

    $("rd_accept").onclick = async () => {
      const values = getValues();
      if (!values) return;

      $("rd_accept").disabled = true;
      try {
        await requestsRef.child(requestKey).update({
          ...values,
          status: "completed",
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم قبول الطلب وإكماله", "success");
        closeModal();
      } catch (e) {
        $("rd_accept").disabled = false;
        showToast("فشل تحديث الطلب", "error");
      }
    };

    $("rd_reject").onclick = async () => {
      if (!confirm("هل تريد رفض هذا الطلب؟")) return;

      try {
        await requestsRef.child(requestKey).update({
          status: "rejected",
          updatedAt: firebase.database.ServerValue.TIMESTAMP,
          updatedBy: ADMIN_UID
        });
        showToast("تم رفض الطلب", "success");
        closeModal();
      } catch (e) {
        showToast("فشل رفض الطلب", "error");
      }
    };

    if ($("rd_delete")) {
      $("rd_delete").onclick = async () => {
        if (!confirm("هل أنت متأكد من رغبتك في حذف هذا الطلب نهائياً؟")) return;

        try {
          await requestsRef.child(requestKey).remove();
          showToast("تم حذف الطلب بنجاح", "success");
          closeModal();
        } catch (e) {
          showToast("فشل الحذف", "error");
        }
      };
    }
  } catch (e) {
    showToast("فشل تحميل تفاصيل الطلب: " + (e.message || ""), "error");
  }
}

// ==================== 7 - إدارة تحديث التطبيق ====================

async function showAppUpdate() {
  if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

  let snapVal = {};
  try {
    snapVal = (await updateRef.once("value")).val() || {};
  } catch (_) {}

  openModal("إدارة تحديث التطبيق", `
    <input type="text" class="field" id="au_version" placeholder="رقم الإصدار - مثال 1.0.1" value="${escapeHtml(snapVal.version || "")}">
    <input type="text" class="field" id="au_code" placeholder="رقم الإصدار الداخلي - مثال 2" value="${snapVal.versionCode != null ? snapVal.versionCode : ""}">
    <input type="text" class="field" id="au_url" placeholder="رابط تحميل APK" value="${escapeHtml(snapVal.apkUrl || "")}">
    <textarea class="field" id="au_message" placeholder="رسالة التحديث">${escapeHtml(snapVal.message || "")}</textarea>
    <div class="checkbox-row">
      <input type="checkbox" id="au_force" ${snapVal.forceUpdate ? "checked" : ""}>
      <label for="au_force">إجبار المستخدم على التحديث</label>
    </div>
    <div class="btn-group">
      <button class="btn btn-primary" id="au_submit">نشر التحديث</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("au_submit").onclick = async () => {
    if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

    const versionValue = $("au_version").value.trim();
    const codeValue = $("au_code").value.trim();
    const urlValue = $("au_url").value.trim();
    const messageValue = $("au_message").value.trim();

    if (!versionValue) return showToast("أدخل رقم الإصدار", "error");
    if (!/^[0-9]+$/.test(codeValue)) return showToast("أدخل رقم إصدار داخلي صحيح", "error");
    if (!urlValue.startsWith("https://") && !urlValue.startsWith("http://")) {
      return showToast("أدخل رابط تحميل صحيحاً", "error");
    }
    if (!messageValue) return showToast("أدخل رسالة التحديث", "error");

    $("au_submit").disabled = true;
    try {
      await updateRef.set({
        version: versionValue,
        versionCode: parseInt(codeValue, 10),
        apkUrl: urlValue,
        message: messageValue,
        forceUpdate: $("au_force").checked,
        updatedAt: firebase.database.ServerValue.TIMESTAMP,
        updatedBy: ADMIN_UID
      });
      showToast("تم نشر بيانات التحديث بنجاح", "success");
      closeModal();
    } catch (e) {
      $("au_submit").disabled = false;
      showToast("فشل نشر التحديث: " + (e.message || ""), "error");
    }
  };
}

// ==================== 8 - إرسال رسالة لجميع المستخدمين ====================

function showSendMessage() {
  if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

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
    if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

    const titleValue = $("sm_title").value.trim();
    const bodyValue = $("sm_body").value.trim();

    if (!titleValue) return showToast("أدخل عنوان الرسالة", "error");
    if (!bodyValue) return showToast("اكتب محتوى الرسالة", "error");

    $("sm_submit").disabled = true;
    try {
      await messagesRef.push({
        title: titleValue,
        message: bodyValue,
        target: "all",
        pinned: $("sm_pin").checked,
        createdBy: ADMIN_UID,
        createdAt: firebase.database.ServerValue.TIMESTAMP
      });
      showToast("تم إرسال الرسالة لجميع المستخدمين", "success");
      closeModal();
    } catch (e) {
      $("sm_submit").disabled = false;
      showToast("فشل إرسال الرسالة: " + (e.message || ""), "error");
    }
  };
}

// ==================== 9 - إدارة أرصدة جميع المستخدمين ====================

async function showManageBalance() {
  if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

  openModal("إدارة أرصدة المستخدمين", '<p style="text-align:center;padding:20px">جارٍ تحميل المستخدمين...</p>');

  let usersSnap = null, numbersSnap = null, accountsSnap = null;

  try { usersSnap = await usersRef.once("value"); }
  catch (e) { console.error("[Balance] users error:", e); }

  try { numbersSnap = await numbersRef.once("value"); }
  catch (e) { console.error("[Balance] accountNumbers error:", e); }

  try { accountsSnap = await accountsRef.once("value"); }
  catch (e) { console.error("[Balance] accounts error:", e); }

  // 1) users
  const usersByUid = {};
  const usersByNumber = {};
  if (usersSnap) {
    usersSnap.forEach(c => {
      const v = c.val();
      if (v && typeof v === "object") {
        const item = { ...v, uid: c.key };
        usersByUid[c.key] = item;
        if (v.accountNumber) usersByNumber[String(v.accountNumber)] = item;
      }
    });
  }

  // 2) accountNumbers -> uid
  const numberToUid = {};
  if (numbersSnap) {
    numbersSnap.forEach(c => {
      const v = c.val();
      let uid = typeof v === "string" ? v : (v && v.uid ? v.uid : null);
      if (uid) numberToUid[String(c.key)] = uid;
    });
  }

  // 3) accounts -> balance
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

  // من users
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
        : (u.balance !== undefined && u.balance !== null ? u.balance : 0)
    });
  });

  // من accountNumbers
  Object.entries(numberToUid).forEach(([num, uid]) => {
    if (seen.has(num)) return;
    seen.add(num);
    const u = usersByUid[uid] || {};
    merged.push({
      uid,
      number: num,
      name: u.username || "-",
      balance: numberToBalance[num] !== undefined
        ? numberToBalance[num]
        : (u.balance !== undefined && u.balance !== null ? u.balance : 0)
    });
  });

  // من accounts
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

  console.log("[ManageBalance] إجمالي الحسابات المدمجة:", merged.length);

  openModal(`إدارة أرصدة المستخدمين (${merged.length})`, `
    <input type="text" class="field" id="mb_search" placeholder="ابحث برقم الحساب أو اسم المستخدم أو UID">
    <div class="info-box" id="mb_count"></div>
    <div class="list-container" id="mb_list"></div>
  `);

  const render = () => {
    const query = ($("mb_search")?.value || "").trim().toLowerCase();
    let html = "";
    let shown = 0;

    merged.forEach(item => {
      const searchText = `${item.name} ${item.number} ${item.uid}`.toLowerCase();
      if (query && !searchText.includes(query)) return;
      shown++;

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

    $("mb_count").textContent = `عدد المستخدمين المطابقين: ${shown} من ${merged.length}`;
    $("mb_list").innerHTML = html || '<p style="text-align:center;color:#888;padding:20px">لا يوجد مستخدمون مطابقون</p>';

    $("mb_list").querySelectorAll("button[data-number]").forEach(btn => {
      btn.onclick = () => showEditBalance(
        btn.dataset.uid,
        btn.dataset.name,
        btn.dataset.number,
        parseFloat(btn.dataset.balance) || 0
      );
    });
  };

  $("mb_search").oninput = render;
  render();
}

function showEditBalance(selectedUid, selectedName, selectedNumber, shownBalance) {
  if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");
  if (!/^[0-9]{7}$/.test(selectedNumber)) return showToast("رقم الحساب غير صحيح", "error");

  openModal("تعديل رصيد المستخدم", `
    <div class="info-box">
      المستخدم: ${escapeHtml(selectedName || "-")}<br>
      رقم الحساب: ${escapeHtml(selectedNumber)}<br>
      الرصيد الحالي: ${shownBalance}<br>
      UID: ${escapeHtml(selectedUid || "غير متوفر")}
    </div>
    <select class="field" id="eb_op">
      <option value="0">إضافة رصيد</option>
      <option value="1">خصم رصيد</option>
      <option value="2">تعيين رصيد جديد</option>
    </select>
    <input type="number" class="field" id="eb_amount" placeholder="المبلغ" step="0.01" min="0">
    <div class="btn-group">
      <button class="btn btn-primary" id="eb_submit">حفظ الرصيد</button>
      <button class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
    </div>
  `);

  $("eb_submit").onclick = async () => {
    if (!isAdmin()) return showToast("غير مصرح بالدخول", "error");

    const amountText = $("eb_amount").value.trim();
    if (!amountText) return showToast("أدخل المبلغ", "error");

    const selectedOperation = parseInt($("eb_op").value, 10);
    if (selectedOperation < 0 || selectedOperation > 2) return;

    const amountValue = parseFloat(amountText);
    if (isNaN(amountValue) || amountValue <= 0) return showToast("أدخل مبلغاً أكبر من صفر", "error");
    if (amountValue > 9000000000000000) return showToast("المبلغ كبير جداً", "error");

    $("eb_submit").disabled = true;

    try {
      const balanceSnap = await accountsRef.child(selectedNumber).child("balance").once("value");
      const oldObj = balanceSnap.val();
      const oldBalance = typeof oldObj === "number" ? oldObj : 0;

      let newBalance = oldBalance;
      if (selectedOperation === 0) newBalance = oldBalance + amountValue;
      else if (selectedOperation === 1) newBalance = oldBalance - amountValue;
      else newBalance = amountValue;

      if (newBalance < 0) {
        showToast("لا يمكن أن يصبح الرصيد أقل من صفر", "error");
        $("eb_submit").disabled = false;
        return;
      }

      if (isNaN(newBalance) || !isFinite(newBalance)) {
        showToast("قيمة الرصيد غير صالحة", "error");
        $("eb_submit").disabled = false;
        return;
      }

      if (!isAdmin()) {
        showToast("انتهت جلسة المدير", "error");
        $("eb_submit").disabled = false;
        return;
      }

      // إيجاد UID إذا لم يكن موجوداً
      let finalUid = selectedUid;
      if (!finalUid) {
        const mapSnap = await numbersRef.child(selectedNumber).once("value");
        const val = mapSnap.val();
        finalUid = (val && val.uid) ? val.uid : (typeof val === "string" ? val : "");
      }

      const balanceUpdates = {};
      balanceUpdates["accounts/" + selectedNumber + "/balance"] = newBalance;
      if (finalUid) {
        balanceUpdates["users/" + finalUid + "/balance"] = newBalance;
      }

      if (selectedOperation === 0 || selectedOperation === 2) {
        const addedAmount = selectedOperation === 0 ? amountValue : (newBalance - oldBalance);
        if (addedAmount > 0) {
          const depositKey = db.ref("accounts").child(selectedNumber).child("deposits").push().key;
          if (depositKey) {
            const dt = new Date();
            const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
            const dateTime =
              `${String(dt.getDate()).padStart(2,"0")}-${months[dt.getMonth()]}-${dt.getFullYear()} ` +
              `${String(dt.getHours()).padStart(2,"0")}:${String(dt.getMinutes()).padStart(2,"0")}:${String(dt.getSeconds()).padStart(2,"0")}`;

            const randomTransNo = "202" + String(Math.floor(Math.random() * 1000000000)).padStart(9, "0");

            balanceUpdates["accounts/" + selectedNumber + "/deposits/" + depositKey] = {
              amount: String(addedAmount),
              dateTime: dateTime,
              description: "تحويل نقدي-بنكك # Transfe," + randomTransNo
            };
          }
        }
      }

      await db.ref().update(balanceUpdates);

      showToast(
        selectedOperation === 0
          ? "تم زيادة رصيد المستخدم بنجاح"
          : selectedOperation === 1
          ? "تم خصم رصيد المستخدم بنجاح"
          : "تم تعيين رصيد المستخدم بنجاح",
        "success"
      );

      closeModal();
    } catch (e) {
      $("eb_submit").disabled = false;
      showToast("فشل تحديث الرصيد: " + (e.message || "خطأ غير معروف"), "error");
    }
  };
}
