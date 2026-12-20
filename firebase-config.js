// ======================================================
// Firebase Configuration - BOK-PED
// ======================================================

const firebaseConfig = {
  apiKey: "AIzaSyDnvmRTgZl1p325V3TmCjIH-PnPfjJPPpk",
  authDomain: "bok-ped.firebaseapp.com",
  databaseURL: "https://bok-ped-default-rtdb.firebaseio.com",
  projectId: "bok-ped",
  storageBucket: "bok-ped.firebasestorage.app",
  messagingSenderId: "812838230843",
  appId: "1:812838230843:web:f3bd5f59343db42b52b51e",
  measurementId: "G-26SMZR0QCC"
};

// التطبيق الرئيسي (للمدير)
firebase.initializeApp(firebaseConfig);

// تطبيق فرعي لإنشاء حسابات العملاء (حتى لا يُسجَّل خروج المدير)
firebase.initializeApp(firebaseConfig, 'customerAuth');
