# מרחב המנהלים
אתר סגור למפגש מפקח ומנהליו. אתר על Cloudflare Pages, ומאגר Supabase (פרויקט menahalim-hanam, ארגון Matya).

- `src/` קוד המקור. `python3 build.py` בונה ל-`dist/live`, התיקייה היחידה שעולה לאוויר. לא עורכים את `dist/live` ידנית.
- דחיפה ל-`main` עולה מיד לאתר החי.
- `supabase/migrations/` מבנה המאגר וההרשאות. 0001 הורץ במאגר האמיתי בשתי מיגרציות (tables_and_functions, permissions) ובלי הערות, והושווה לקובץ. לא משנים קובץ שהופעל, מוסיפים חדש.
- `supabase/functions/admin-users` הנפקת קודים אישיים.
- `src/room.js` חדר הקבוצה. כל שינוי נכנס לתור שנשמר במחשב ונשלח לפי הסדר, ולכן עובדים גם בלי אינטרנט.
- `src/record.js` הקלטה: תמלול חי מול Soniox, ומקטעי גיבוי שנשמרים בדפדפן (IndexedDB), עולים למאגר הקול ומתומללים רק היכן שהתמלול החי חסר.
- `supabase/functions/discussion-ai` מפתח זמני לתמלול, תמלול מהגיבוי, סיכומים, קווים משותפים ומחיקת הקול. המפתחות SONIOX_API_KEY ו-ANTHROPIC_API_KEY נמצאים רק ב-Edge Functions Secrets.
- בדיקת ההקלטה: `tests/e2e_record.py`, עם הפונקציה האמיתית ושירותים מדומים.
- בדיקות: `tests/e2e.py` מפגש שלם מול Postgres ו-PostgREST מקומיים, `tests/permissions.py` הרשאות.
- אין לשמור במאגר הקוד שמות, טלפונים, קודים או מפתחות. בבדיקות רק נתונים מומצאים.
