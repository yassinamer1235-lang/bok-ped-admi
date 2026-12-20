// ⚠️ استبدل هذه القيم من Firebase Console:
// https://console.firebase.google.com/project/bok-ped/settings/general

const firebaseConfig = {
  apiKey: "YOUR_API_KEY_HERE",
  authDomain: "bok-ped.firebaseapp.com",
  databaseURL: "https://bok-ped-default-rtdb.firebaseio.com",
  projectId: "bok-ped",
  storageBucket: "bok-ped.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// التطبيق الرئيسي (للمدير)
firebase.initializeApp(firebaseConfig);

// تطبيق فرعي لإنشاء حسابات العملاء (حتى لا يُسجَّل خروج المدير)
firebase.initializeApp(firebaseConfig, 'customerAuth');
