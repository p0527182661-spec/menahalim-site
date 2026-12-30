-- נוסח הקרדיט של המשחק, לפי בקשת עורך האתר
update public.games set content = jsonb_set(content, '{credit}', to_jsonb('התוכן מבוסס על "מדריך מתומצת ללקויות ולמאפייניהן", בעריכת פינחס וגשל'::text)) where slug = 'one-sign';
