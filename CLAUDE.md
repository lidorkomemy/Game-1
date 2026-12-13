# CLAUDE.md – הנחיות קבועות לסוכן

## הפרויקט
"מלחמה" – משחק קלפים בדפדפן נגד המחשב, עם לוח מובילים משותף ב-Firebase.
התכנון המלא נמצא ב-`PRD.md`. כל שינוי בחוקים או בניקוד מתעדכן שם קודם.

## מבנה
- `public/` – קובצי האתר הסטטי (נפרס ל-Firebase Hosting כמו שהוא, בלי build).
  - `js/game.js` – לוגיקת משחק טהורה, בלי DOM ובלי Firebase. חייבת להישאר ניתנת להרצה ב-Node.
  - `js/ui.js` – ציור מסכים בלבד.
  - `js/firebase.js` – כל הגישה ל-Firebase מרוכזת כאן.
  - `js/app.js` – מחבר בין השכבות.
- `tests/` – בדיקות Node (`node tests/game.test.mjs`).
- `firebase.json`, `firestore.rules`, `.firebaserc` – הגדרות Firebase.

## כללים
- ממשק המשתמש בעברית, `dir="rtl"`. קוד, שמות משתנים והערות באנגלית.
- JavaScript רגיל (ES modules), בלי פריימוורקים ובלי שלב build.
- עיצוב mobile-first; כל מסך חייב לעבוד ברוחב 360px.
- פרטיות: לא אוספים שום מידע אישי מעבר לכינוי. התחברות אנונימית בלבד.
- כל שדה חדש במסמך `scores` מחייב עדכון של `firestore.rules` (הכללים חוסמים שדות לא מוכרים).
- הניקוד המקסימלי חייב להישאר מתחת ל-1500 (הגבול ב-`firestore.rules`).
- להריץ את `node tests/game.test.mjs` לפני כל קומיט שנוגע ב-`game.js`.
- `firebaseConfig` ב-`firebase.js` אינו סוד; מפתחות service account לעולם לא נכנסים למאגר.
