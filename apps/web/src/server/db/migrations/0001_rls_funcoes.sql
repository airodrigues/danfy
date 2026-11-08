-- Escrita à mão. Aplica-se igual no Supabase real e no PGlite dos testes:
-- esta migração NÃO cria o esquema auth, os papéis (anon, authenticated, service_role)
-- nem auth.uid(); o Supabase já os fornece (os testes usam test/db/supabase-stub.sql).

-- 1) FKs para auth.users (esquema do Supabase, fora do Drizzle)
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES auth.users ("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES auth.users ("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "renders" ADD CONSTRAINT "renders_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES auth.users ("id") ON DELETE SET NULL;--> statement-breakpoint

-- 2) Funções atômicas de cota (só service_role executa)
CREATE FUNCTION public.reservar_cota_org(p_org uuid, p_periodo text, p_limite int)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qtd int;
BEGIN
  IF p_limite <= 0 THEN
    RETURN -1;
  END IF;
  -- upsert + incremento condicional numa única instrução: sob concorrência o
  -- Postgres reavalia o WHERE depois de obter o lock da linha, então nunca passa do limite.
  INSERT INTO public.usage_monthly AS u (org_id, periodo, quantidade)
  VALUES (p_org, p_periodo, 1)
  ON CONFLICT (org_id, periodo) DO UPDATE
    SET quantidade = u.quantidade + 1
    WHERE u.quantidade < p_limite
  RETURNING u.quantidade INTO v_qtd;
  RETURN COALESCE(v_qtd, -1);
END;
$$;--> statement-breakpoint

CREATE FUNCTION public.devolver_cota_org(p_org uuid, p_periodo text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.usage_monthly
     SET quantidade = GREATEST(quantidade - 1, 0)
   WHERE org_id = p_org AND periodo = p_periodo;
$$;--> statement-breakpoint

CREATE FUNCTION public.reservar_cota_anon(p_ip_hash text, p_dia date, p_limite int)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qtd int;
BEGIN
  IF p_limite <= 0 THEN
    RETURN -1;
  END IF;
  INSERT INTO public.anon_usage AS a (ip_hash, dia, quantidade)
  VALUES (p_ip_hash, p_dia, 1)
  ON CONFLICT (ip_hash, dia) DO UPDATE
    SET quantidade = a.quantidade + 1
    WHERE a.quantidade < p_limite
  RETURNING a.quantidade INTO v_qtd;
  RETURN COALESCE(v_qtd, -1);
END;
$$;--> statement-breakpoint

CREATE FUNCTION public.devolver_cota_anon(p_ip_hash text, p_dia date)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.anon_usage
     SET quantidade = GREATEST(quantidade - 1, 0)
   WHERE ip_hash = p_ip_hash AND dia = p_dia;
$$;--> statement-breakpoint

CREATE FUNCTION public.reservar_rajada(p_key uuid, p_minuto timestamptz, p_limite int)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qtd int;
BEGIN
  IF p_limite <= 0 THEN
    RETURN -1;
  END IF;
  INSERT INTO public.api_key_rate AS r (api_key_id, minuto, quantidade)
  VALUES (p_key, p_minuto, 1)
  ON CONFLICT (api_key_id, minuto) DO UPDATE
    SET quantidade = r.quantidade + 1
    WHERE r.quantidade < p_limite
  RETURNING r.quantidade INTO v_qtd;
  RETURN COALESCE(v_qtd, -1);
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION public.reservar_cota_org(uuid, text, int) FROM PUBLIC, anon, authenticated;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.devolver_cota_org(uuid, text) FROM PUBLIC, anon, authenticated;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.reservar_cota_anon(text, date, int) FROM PUBLIC, anon, authenticated;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.devolver_cota_anon(text, date) FROM PUBLIC, anon, authenticated;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.reservar_rajada(uuid, timestamptz, int) FROM PUBLIC, anon, authenticated;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.reservar_cota_org(uuid, text, int) TO service_role;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.devolver_cota_org(uuid, text) TO service_role;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.reservar_cota_anon(text, date, int) TO service_role;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.devolver_cota_anon(text, date) TO service_role;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.reservar_rajada(uuid, timestamptz, int) TO service_role;--> statement-breakpoint

-- 3) Toda conta nasce como uma organização de uma pessoa
CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_local  text := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'conta');
  v_slug   text;
  v_idioma text := NEW.raw_user_meta_data ->> 'idioma';
  v_org    uuid;
  v_try    text;
BEGIN
  IF v_idioma IS NULL OR v_idioma NOT IN ('pt', 'en') THEN
    v_idioma := 'pt';
  END IF;

  v_slug := trim(BOTH '-' FROM regexp_replace(lower(v_local), '[^a-z0-9]+', '-', 'g'));
  IF v_slug = '' THEN
    v_slug := 'conta';
  END IF;
  INSERT INTO public.profiles (user_id, nome, idioma)
  VALUES (NEW.id, NULLIF(NEW.raw_user_meta_data ->> 'nome', ''), v_idioma);

  -- slug único sem corrida: tenta inserir e, se outro cadastro concorrente pegou o
  -- mesmo slug, repete com sufixo aleatório até uma linha voltar.
  v_try := v_slug;
  LOOP
    INSERT INTO public.organizations (nome, slug, idioma_padrao)
    VALUES (v_local, v_try, v_idioma)
    ON CONFLICT (slug) DO NOTHING
    RETURNING id INTO v_org;
    EXIT WHEN v_org IS NOT NULL;
    v_try := v_slug || '-' || substr(md5(random()::text || NEW.id::text), 1, 6);
  END LOOP;

  INSERT INTO public.memberships (org_id, user_id, papel)
  VALUES (v_org, NEW.id, 'owner');

  RETURN NEW;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;--> statement-breakpoint

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();--> statement-breakpoint

-- 4) Grants: defesa em profundidade além do RLS. O Supabase concede tudo em public a
--    anon/authenticated por padrão; aqui retiramos escrita (inclui TRUNCATE, que ignora RLS)
--    e deixamos só SELECT (sujeito ao RLS) nas tabelas de dados da organização.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;--> statement-breakpoint
REVOKE ALL ON "settings", "settings_audit", "anon_usage", "api_key_rate" FROM anon, authenticated;--> statement-breakpoint
-- Tabelas futuras: vale para objetos criados pelo papel que roda as migrações.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM authenticated;--> statement-breakpoint
-- Se uma tabela nova precisar ser invisível a authenticated, revogue SELECT na própria migração.

-- 5) RLS em todas as tabelas. Leituras por vínculo de organização; nenhuma política de
--    escrita para authenticated (toda escrita passa por server/ com a service role).
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "renders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usage_monthly" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "anon_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settings_audit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quota_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "api_key_rate" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- memberships: cada um lê só os próprios vínculos (as demais políticas dependem disso;
-- sem recursão, pois não consulta nenhuma outra tabela com RLS).
CREATE POLICY "memberships_select_proprio" ON "memberships" FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));--> statement-breakpoint
CREATE POLICY "profiles_select_proprio" ON "profiles" FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));--> statement-breakpoint
CREATE POLICY "organizations_select_membro" ON "organizations" FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.memberships m
                  WHERE m.org_id = organizations.id AND m.user_id = (SELECT auth.uid())));--> statement-breakpoint
CREATE POLICY "renders_select_membro" ON "renders" FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.memberships m
                  WHERE m.org_id = renders.org_id AND m.user_id = (SELECT auth.uid())));--> statement-breakpoint
CREATE POLICY "api_keys_select_membro" ON "api_keys" FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.memberships m
                  WHERE m.org_id = api_keys.org_id AND m.user_id = (SELECT auth.uid())));--> statement-breakpoint
CREATE POLICY "usage_monthly_select_membro" ON "usage_monthly" FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.memberships m
                  WHERE m.org_id = usage_monthly.org_id AND m.user_id = (SELECT auth.uid())));--> statement-breakpoint
CREATE POLICY "quota_requests_select_membro" ON "quota_requests" FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.memberships m
                  WHERE m.org_id = quota_requests.org_id AND m.user_id = (SELECT auth.uid())));--> statement-breakpoint
-- settings, settings_audit, anon_usage, api_key_rate: sem política => só service_role (bypassrls).

-- 6) Seed dos settings (a service role pode alterar depois; reaplicar não sobrescreve)
INSERT INTO "settings" ("chave", "valor") VALUES
  ('anon_limite_diario', '10'::jsonb),
  ('gratis_limite_mensal', '100'::jsonb),
  ('retencao_dias', '90'::jsonb),
  ('xml_tamanho_max', '1048576'::jsonb),
  ('api_rajada_por_minuto', '60'::jsonb)
ON CONFLICT ("chave") DO NOTHING;
