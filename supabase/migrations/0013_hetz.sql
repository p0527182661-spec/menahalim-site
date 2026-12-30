-- לפי תיקון של הרב בלוך: מובילי הקבוצות נקראים "מנהלי חץ"
update public.groups set name = 'מנהלי החץ' where kind = 'heads' and name = 'ראשי הח''';
update public.meetings set title = replace(replace(title, 'מנהלי הח''', 'מנהלי החץ'), 'ראשי הח''', 'מנהלי החץ') where title like '%הח''%';
update public.settings set value = (select jsonb_agg(case when x = '"ראש הח''"' then '"מנהל החץ"'::jsonb else x end order by n) from jsonb_array_elements(value) with ordinality t(x, n)) where key = 'glossary' and jsonb_typeof(value) = 'array';
