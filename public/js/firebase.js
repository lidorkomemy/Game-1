// All Firebase access lives here: anonymous sign-in, saving and reading scores.
// The SDK is loaded lazily from the official CDN, so the game still works
// (without a leaderboard) if Firebase is not configured or unreachable.

// Web app config from Firebase Console → Project settings → Your apps.
// This is not a secret: it identifies the project to the browser.
// Access is enforced by firestore.rules.
const firebaseConfig = {
  apiKey: 'AIzaSyD9h_e7kpyo6UBYvcK5Nek_JayRTdiVMb4',
  authDomain: 'card-game-war-4cd15.firebaseapp.com',
  projectId: 'card-game-war-4cd15',
  storageBucket: 'card-game-war-4cd15.firebasestorage.app',
  messagingSenderId: '124549740670',
  appId: '1:124549740670:web:e43d24aa749683c955802f',
};

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';

let ready = null; // Promise<{ auth, db, fs }>

export function isConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.appId);
}

function init() {
  if (!ready) {
    ready = (async () => {
      if (!isConfigured()) throw new Error('Firebase is not configured yet');
      const [appMod, authMod, fs] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`),
      ]);
      const app = appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      if (!auth.currentUser) await authMod.signInAnonymously(auth);
      const db = fs.getFirestore(app);
      return { auth, db, fs };
    })();
    ready.catch(() => { ready = null; }); // allow a retry later
  }
  return ready;
}

/** Signs in anonymously. Resolves to the user's uid. */
export async function signIn() {
  const { auth } = await init();
  return auth.currentUser.uid;
}

/** Saves one finished game. Only the nickname is stored – no personal data. */
export async function saveScore({ nickname, score, distance, coins }) {
  const { auth, db, fs } = await init();
  await fs.addDoc(fs.collection(db, 'scores'), {
    uid: auth.currentUser.uid,
    nickname,
    score,
    distance,
    coins,
    createdAt: fs.serverTimestamp(),
  });
}

/** Top scores, highest first. */
export async function getTopScores(count = 10) {
  const { auth, db, fs } = await init();
  const q = fs.query(fs.collection(db, 'scores'), fs.orderBy('score', 'desc'), fs.limit(count));
  const snap = await fs.getDocs(q);
  const myUid = auth.currentUser?.uid;
  return snap.docs.map((d) => {
    const s = d.data();
    return {
      nickname: s.nickname,
      score: s.score,
      distance: s.distance,
      coins: s.coins,
      date: s.createdAt?.toDate?.() ?? null,
      mine: s.uid === myUid,
    };
  });
}
