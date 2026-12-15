import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  getDocs,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// --- AQUÍ VA EL BLOQUE DE RESPALDO ---
let envConfig = null;
try {
  // 1. Intenta cargar tu archivo local (cuando pruebas en VS Code / localhost)
  const localMod = await import('./env.local.js');
  envConfig = localMod.LOCAL_ENV;
} catch {
  // 2. Si no existe (en GitHub Pages), carga el generado por GitHub Actions
  const prodMod = await import('./env.prod.js');
  envConfig = prodMod.LOCAL_ENV;
}

const firebaseConfig = {
  apiKey: envConfig.apiKey,
  authDomain: envConfig.authDomain,
  projectId: envConfig.projectId,
  storageBucket: envConfig.storageBucket,
  messagingSenderId: envConfig.messagingSenderId,
  appId: envConfig.appId,
  measurementId: envConfig.measurementId
};

export const ADMIN_EMAIL = envConfig.adminEmail.toLowerCase();
// ------------------------------------

const app = initializeApp(firebaseConfig);
const adminApp = initializeApp(firebaseConfig, "PokeChallengeAdminInstance");

export const auth = getAuth(app);
export const adminAuth = getAuth(adminApp);
export const db = getFirestore(app);

setPersistence(adminAuth, browserLocalPersistence).catch(() => {});

// --- Autenticación de Jugadores (index.html) ---
export function watchAuthUser(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (user && user.email?.toLowerCase() === ADMIN_EMAIL) {
      await signOut(auth);
      callback(null);
      return;
    }
    callback(user);
  });
}

export async function registerWithEmail(displayName, email, password) {
  if (email.trim().toLowerCase() === ADMIN_EMAIL) {
    throw { code: "auth/admin-email-restricted" };
  }
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return cred;
}

export async function loginWithEmail(email, password) {
  if (email.trim().toLowerCase() === ADMIN_EMAIL) {
    throw { code: "auth/admin-email-restricted" };
  }
  return await signInWithEmailAndPassword(auth, email, password);
}

export async function loginWithGoogle() {
  const cred = await signInWithPopup(auth, googleProvider);
  if (cred.user?.email?.toLowerCase() === ADMIN_EMAIL) {
    await signOut(auth);
    throw { code: "auth/admin-email-restricted" };
  }
  return cred;
}

export async function logoutUser() {
  return await signOut(auth);
}

// --- Autenticación Exclusiva de Administrador (admin.html) ---
export function watchAdminUser(callback) {
  return onAuthStateChanged(adminAuth, (user) => {
    if (user && user.email?.toLowerCase() === ADMIN_EMAIL) {
      callback(user);
    } else {
      callback(null);
    }
  });
}

export async function loginAdmin(email, password) {
  if (email.trim().toLowerCase() !== ADMIN_EMAIL) {
    throw { code: "auth/not-admin-account" };
  }
  return await signInWithEmailAndPassword(adminAuth, email.trim(), password);
}

export async function logoutAdmin() {
  return await signOut(adminAuth);
}

// --- Torneos en Firestore ---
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

function sanitizeForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj, (key, value) => {
    if (Array.isArray(value)) {
      // Si un elemento dentro de un array es otro array, lo convierte en objeto seguro
      return value.map(item => Array.isArray(item) ? { items: item } : item);
    }
    return value;
  }));
}

export async function createTournamentInDb(tournamentObj) {
  const ref = doc(db, "tournaments", tournamentObj.id);
  await setDoc(ref, sanitizeForFirestore({
    ...tournamentObj,
    createdAt: Date.now()
  }));
}

export async function updateTournamentInDb(tournamentId, partialUpdates) {
  const ref = doc(db, "tournaments", tournamentId);
  await updateDoc(ref, sanitizeForFirestore(partialUpdates));
}

export async function deleteTournamentInDb(tournamentId) {
  const ref = doc(db, "tournaments", tournamentId);
  await deleteDoc(ref);
}

// --- Tickets y Chat en Vivo ---
export function subscribeToTickets(onUpdateCallback) {
  const q = query(collection(db, "tickets"), orderBy("updatedAt", "desc"));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    onUpdateCallback(list);
  });
}

export async function createSupportTicket(ticketObj) {
  const ref = doc(db, "tickets", ticketObj.id);
  await setDoc(ref, {
    ...ticketObj,
    status: "open",
    hiddenByAdmin: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
}

export async function sendTicketMessage(ticketId, senderRole, senderName, text) {
  const ref = doc(db, "tickets", ticketId);
  await updateDoc(ref, {
    messages: arrayUnion({
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderRole,
      senderName,
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }),
    updatedAt: Date.now()
  });
}

export async function setTicketStatus(ticketId, status) {
  const ref = doc(db, "tickets", ticketId);
  await updateDoc(ref, {
    status,
    ...(status === "open" ? { hiddenByAdmin: false } : {}),
    updatedAt: Date.now()
  });
}

export async function setTicketHiddenByAdmin(ticketId, isHidden) {
  const ref = doc(db, "tickets", ticketId);
  await updateDoc(ref, {
    hiddenByAdmin: isHidden,
    updatedAt: Date.now()
  });
}

export async function deleteSupportTicket(ticketId) {
  const ref = doc(db, "tickets", ticketId);
  await deleteDoc(ref);
}

export async function deleteTicketsByTournament(tournamentId) {
  if (!tournamentId) return;
  const q = query(collection(db, "tickets"), where("tournamentId", "==", tournamentId));
  const snap = await getDocs(q);
  if (snap.empty) return;

  const batch = writeBatch(db);
  snap.forEach((docSnap) => batch.delete(docSnap.ref));
  await batch.commit();
}