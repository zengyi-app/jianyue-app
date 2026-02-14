
-- 授予必要的权限
GRANT ALL ON public.credit_scores TO postgres;
GRANT ALL ON public.credit_scores TO authenticated;
GRANT ALL ON public.credit_scores TO service_role;
GRANT SELECT, INSERT ON public.credit_scores TO anon;

-- 确保序列权限（如果有）
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'credit_scores_id_seq') THEN
        GRANT USAGE, SELECT ON SEQUENCE public.credit_scores_id_seq TO postgres;
        GRANT USAGE, SELECT ON SEQUENCE public.credit_scores_id_seq TO authenticated;
        GRANT USAGE, SELECT ON SEQUENCE public.credit_scores_id_seq TO service_role;
    END IF;
END $$;

-- 刷新权限
NOTIFY pgrst, 'reload schema';
