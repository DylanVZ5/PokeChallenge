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

// En producción (GitHub Pages), deploy.yml reemplaza "__FIREBASE_ENV_JSON__" por el objeto JSON real.
// En local (localhost), sigue siendo string y carga ./env.local.js (ignorado por .gitignore).
let envConfig = "__FIREBASE_ENV_JSON__";

if (typeof envConfig === "string") {
  const localMod = await import('./env.local.js');
  envConfig = localMod.LOCAL_ENV;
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

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  if (result.user.email?.toLowerCase() === ADMIN_EMAIL) {
    await signOut(auth);
    throw new Error("La cuenta de administrador solo puede iniciar sesión en el Panel Admin.");
  }
  return result.user;
}

export async function loginWithEmail(email, password) {
  if (email.trim().toLowerCase() === ADMIN_EMAIL) {
    throw new Error("La cuenta de administrador solo puede usarse en admin.html.");
  }
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(username, email, password) {
  if (email.trim().toLowerCase() === ADMIN_EMAIL) {
    throw new Error("Este correo está reservado para administración.");
  }
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: username.trim() });
  return cred.user;
}

export async function logoutUser() {
  await signOut(auth);
}

// --- Autenticación Exclusiva Administrador (admin.html) ---
export function watchAdminAuth(callback) {
  return onAuthStateChanged(adminAuth, async (user) => {
    if (user && user.email?.toLowerCase() !== ADMIN_EMAIL) {
      await signOut(adminAuth);
      callback(null);
      return;
    }
    callback(user);
  });
}

export async function loginAdmin(email, password) {
  if (email.trim().toLowerCase() !== ADMIN_EMAIL) {
    throw new Error("Acceso denegado: correo no autorizado como administrador.");
  }
  const cred = await signInWithEmailAndPassword(adminAuth, email.trim(), password);
  return cred.user;
}

export async function logoutAdmin() {
  await signOut(adminAuth);
}

// --- Sanitizador para Firestore (Evita error "Nested arrays are not supported") ---
function sanitizeForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj, (key, value) => {
    if (Array.isArray(value)) {
      return value.map(item => Array.isArray(item) ? { items: item } : item);
    }
    return value;
  }));
}

// --- Gestión de Torneos en Tiempo Real ---
export function subscribeToTournaments(callback) {
  const q = query(collection(db, "tournaments"));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    list.sort((a, b) => (a.startTimestamp || 0) - (b.startTimestamp || 0));
    callback(list);
  });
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
  await deleteTicketsByTournament(tournamentId);
  const ref = doc(db, "tournaments", tournamentId);
  await deleteDoc(ref);
}

// --- Sistema de Reclamos y Chat en Vivo ---
export function subscribeToTickets(callback) {
  const q = query(collection(db, "tickets"));
  return onSnapshot(q, (snapshot) => {
    const list = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    callback(list);
  });
}

export async function createSupportTicket(ticketData) {
  const id = `ticket-${Date.now()}`;
  const ref = doc(db, "tickets", id);
  await setDoc(ref, {
    id,
    ...ticketData,
    status: "open",
    hiddenByAdmin: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
  return id;
}

export async function sendTicketMessage(ticketId, currentMessages, newMessage) {
  const ref = doc(db, "tickets", ticketId);
  await updateDoc(ref, {
    messages: [...(currentMessages || []), newMessage],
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

export async function deleteOrphanTickets(validTournamentIds) {
  const snap = await getDocs(collection(db, "tickets"));
  if (snap.empty) return;
  const validSet = new Set(validTournamentIds || []);
  const batch = writeBatch(db);
  let count = 0;

  snap.forEach((docSnap) => {
    const data = docSnap.data();
    if (!data.tournamentId || !validSet.has(data.tournamentId)) {
      batch.delete(docSnap.ref);
      count++;
    }
  });

  if (count > 0) await batch.commit();
}

// --- Alias de compatibilidad para evitar errores si algún módulo usa nombres alternativos ---
export const loginUserWithEmail = loginWithEmail;
export const registerUserWithEmail = registerWithEmail;
export const appendTicketMessage = sendTicketMessage;
export const createTicket = createSupportTicket;
export const deleteTicket = deleteSupportTicket;
export const updateTicketStatus = setTicketStatus;
export const watchAdminUser = watchAdminAuth;