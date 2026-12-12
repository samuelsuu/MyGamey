-- =============================================================================
-- Harvest of LC – Games Arena: starter content
-- Categories and two published quizzes so the very first event can run immediately.
-- Idempotent: safe to run more than once. Runs as the service role (no auth.uid()),
-- which is allowed to publish (see public.guard_quiz_publish).
-- =============================================================================

insert into public.quiz_categories (name, slug, color) values
  ('Bible Knowledge', 'bible-knowledge', '#FF7A1A'),
  ('Church & Community', 'church-community', '#1FAE5B'),
  ('General Trivia', 'general-trivia', '#2F6FED'),
  ('Youth & Fun', 'youth-fun', '#E8436F')
on conflict (slug) do nothing;

do $$
declare
  v_quiz uuid;
  v_q uuid;
  v_question jsonb;
  v_pos integer;
  v_opt jsonb;
  v_opos integer;
  v_seed jsonb := '[
    {
      "title": "Harvest Bible Blitz",
      "description": "A warm-up round of well-known Bible facts for all ages.",
      "category": "bible-knowledge",
      "questions": [
        {"type": "multiple_choice", "prompt": "Who built the ark?", "time": 20, "points": 1000,
         "options": [["Moses", false], ["Noah", true], ["Abraham", false], ["David", false]]},
        {"type": "multiple_choice", "prompt": "How many books are in the Protestant Bible?", "time": 20, "points": 1000,
         "options": [["66", true], ["72", false], ["39", false], ["27", false]]},
        {"type": "true_false", "prompt": "Jonah was swallowed by a great fish.", "time": 10, "points": 1000,
         "options": [["True", true], ["False", false]]},
        {"type": "multiple_choice", "prompt": "Which disciple walked on water toward Jesus?", "time": 20, "points": 1000,
         "options": [["John", false], ["Thomas", false], ["Peter", true], ["Andrew", false]]},
        {"type": "multiple_choice", "prompt": "What did God create on the first day?", "time": 20, "points": 1000,
         "options": [["Animals", false], ["Light", true], ["Plants", false], ["Humans", false]]},
        {"type": "true_false", "prompt": "David defeated Goliath with a sword.", "time": 10, "points": 1000,
         "options": [["True", false], ["False", true]]},
        {"type": "multiple_choice", "prompt": "In which town was Jesus born?", "time": 15, "points": 1000,
         "options": [["Nazareth", false], ["Jerusalem", false], ["Bethlehem", true], ["Capernaum", false]]},
        {"type": "multiple_choice", "prompt": "Which fruit of the Spirit is listed first in Galatians 5:22?", "time": 20, "points": 2000,
         "options": [["Joy", false], ["Love", true], ["Peace", false], ["Patience", false]]}
      ]
    },
    {
      "title": "Harvest Festival Fun",
      "description": "Light-hearted trivia about harvest time, food and fellowship.",
      "category": "youth-fun",
      "questions": [
        {"type": "multiple_choice", "prompt": "Which of these is traditionally harvested in autumn?", "time": 15, "points": 1000,
         "options": [["Pumpkins", true], ["Snowdrops", false], ["Tulips", false], ["Daffodils", false]]},
        {"type": "true_false", "prompt": "Ruth gleaned in the fields of Boaz during the harvest.", "time": 10, "points": 1000,
         "options": [["True", true], ["False", false]]},
        {"type": "multiple_choice", "prompt": "Jesus said the harvest is plentiful but the ___ are few.", "time": 20, "points": 1000,
         "options": [["Seeds", false], ["Workers", true], ["Barns", false], ["Days", false]]},
        {"type": "multiple_choice", "prompt": "Which grain is used to make most bread?", "time": 15, "points": 1000,
         "options": [["Rice", false], ["Wheat", true], ["Oats", false], ["Corn", false]]},
        {"type": "true_false", "prompt": "A tithe means giving a tenth.", "time": 10, "points": 1000,
         "options": [["True", true], ["False", false]]}
      ]
    }
  ]'::jsonb;
  v_item jsonb;
begin
  for v_item in select * from jsonb_array_elements(v_seed) loop
    if exists (select 1 from public.quizzes where title = v_item ->> 'title') then
      continue;
    end if;

    insert into public.quizzes (title, description, category_id, is_published)
    values (v_item ->> 'title', v_item ->> 'description',
            (select id from public.quiz_categories where slug = v_item ->> 'category'), true)
    returning id into v_quiz;

    v_pos := 0;
    for v_question in select * from jsonb_array_elements(v_item -> 'questions') loop
      insert into public.quiz_questions (quiz_id, position, question_type, prompt, time_limit_seconds, points)
      values (v_quiz, v_pos, (v_question ->> 'type')::public.question_type, v_question ->> 'prompt',
              (v_question ->> 'time')::integer, (v_question ->> 'points')::integer)
      returning id into v_q;

      v_opos := 0;
      for v_opt in select * from jsonb_array_elements(v_question -> 'options') loop
        insert into public.quiz_options (question_id, position, label, is_correct)
        values (v_q, v_opos, v_opt ->> 0, (v_opt ->> 1)::boolean);
        v_opos := v_opos + 1;
      end loop;
      v_pos := v_pos + 1;
    end loop;
  end loop;
end;
$$;
