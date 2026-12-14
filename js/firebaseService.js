// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCWsxnWyju4BQf953wzuJu2ucUGxYA8ksg",
  authDomain: "pokechallenge-de93c.firebaseapp.com",
  projectId: "pokechallenge-de93c",
  storageBucket: "pokechallenge-de93c.firebasestorage.app",
  messagingSenderId: "375598075843",
  appId: "1:375598075843:web:6d6cce647d162901c67776",
  measurementId: "G-7YL7MW9PEB"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// --- Autenticación de Administrador ---
export function watchAdminAuth(callback) {
  return onAuthStateChanged(auth, (user) => callback(user));
}

export async function loginAdmin(email, password) {
  return await signInWithEmailAndPassword(auth, email, password);
}

export async function logoutAdmin() {
  return await signOut(auth);
}

// --- Sincronización en Tiempo Real con Firestore ---
export function subscribeToTournaments(onUpdateCallback) {
  const q = query(collection(db, "tournaments"), orderBy("createdAt", "desc"));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    onUpdateCallback(list);
  });
}

export async function createTournamentInDb(tournamentObj) {
  const ref = doc(db, "tournaments", tournamentObj.id);
  await setDoc(ref, {
    ...tournamentObj,
    createdAt: Date.now()
  });
}

export async function updateTournamentInDb(tournamentId, partialData) {
  const ref = doc(db, "tournaments", tournamentId);
  await updateDoc(ref, partialData);
}

export async function deleteTournamentInDb(tournamentId) {
  const ref = doc(db, "tournaments", tournamentId);
  await deleteDoc(ref);
}