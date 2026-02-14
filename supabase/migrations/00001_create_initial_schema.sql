-- 创建用户角色枚举
CREATE TYPE public.user_role AS ENUM ('user', 'admin');

-- 创建任务状态枚举
CREATE TYPE public.task_status AS ENUM ('published', 'in_progress', 'completed', 'cancelled');

-- 创建申请状态枚举
CREATE TYPE public.application_status AS ENUM ('pending', 'accepted', 'rejected');

-- 创建用户资料表
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone TEXT UNIQUE NOT NULL,
  nickname TEXT,
  avatar_url TEXT,
  bio TEXT,
  role public.user_role DEFAULT 'user'::public.user_role NOT NULL,
  -- 创作者信用数据
  creator_completion_rate DECIMAL(5,2) DEFAULT 0,
  creator_rating DECIMAL(3,2) DEFAULT 0,
  creator_ontime_rate DECIMAL(5,2) DEFAULT 0,
  creator_total_tasks INTEGER DEFAULT 0,
  -- 发布者信用数据
  publisher_completion_rate DECIMAL(5,2) DEFAULT 0,
  publisher_rating DECIMAL(3,2) DEFAULT 0,
  publisher_total_tasks INTEGER DEFAULT 0,
  -- 当前接取任务数量
  current_tasks_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建作品集表
CREATE TABLE public.portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  video_url TEXT,
  external_link TEXT,
  thumbnail_url TEXT,
  description TEXT,
  is_approved BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建任务表
CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  publisher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  budget DECIMAL(10,2) NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  reference_videos TEXT[], -- 参考视频URL数组
  reference_links TEXT[], -- 参考链接数组
  status public.task_status DEFAULT 'published'::public.task_status NOT NULL,
  selected_creator_id UUID REFERENCES public.profiles(id),
  applications_count INTEGER DEFAULT 0,
  max_applications INTEGER DEFAULT 15,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建任务申请表
CREATE TABLE public.task_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  portfolio_ids UUID[], -- 提交的作品集ID数组
  introduction TEXT NOT NULL,
  status public.application_status DEFAULT 'pending'::public.application_status NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id, creator_id)
);

-- 创建聊天记录表
CREATE TABLE public.task_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建评价表
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  is_ontime BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id, reviewer_id)
);

-- 创建通知表
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  related_id UUID,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_portfolios_user_id ON public.portfolios(user_id);
CREATE INDEX idx_tasks_publisher_id ON public.tasks(publisher_id);
CREATE INDEX idx_tasks_status ON public.tasks(status);
CREATE INDEX idx_task_applications_task_id ON public.task_applications(task_id);
CREATE INDEX idx_task_applications_creator_id ON public.task_applications(creator_id);
CREATE INDEX idx_task_chats_task_id ON public.task_chats(task_id);
CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_is_read ON public.notifications(is_read);

-- 创建用户同步触发器函数
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  user_count int;
BEGIN
  SELECT COUNT(*) INTO user_count FROM profiles;
  INSERT INTO public.profiles (id, phone, role)
  VALUES (
    NEW.id,
    NEW.phone,
    CASE WHEN user_count = 0 THEN 'admin'::public.user_role ELSE 'user'::public.user_role END
  );
  RETURN NEW;
END;
$$;

-- 创建触发器
DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_confirmed
  AFTER UPDATE ON auth.users
  FOR EACH ROW
  WHEN (OLD.confirmed_at IS NULL AND NEW.confirmed_at IS NOT NULL)
  EXECUTE FUNCTION handle_new_user();

-- 创建更新时间触发器函数
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 为需要的表添加更新时间触发器
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- 启用RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 创建辅助函数
CREATE OR REPLACE FUNCTION is_admin(uid uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = uid AND p.role = 'admin'::user_role
  );
$$;

-- Profiles 策略
CREATE POLICY "用户可以查看所有资料" ON profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "用户可以更新自己的资料" ON profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id)
  WITH CHECK (role IS NOT DISTINCT FROM (SELECT role FROM profiles WHERE id = auth.uid()));

CREATE POLICY "管理员可以完全访问" ON profiles
  FOR ALL TO authenticated USING (is_admin(auth.uid()));

-- Portfolios 策略
CREATE POLICY "所有人可以查看已审核作品" ON portfolios
  FOR SELECT TO authenticated USING (is_approved = true OR user_id = auth.uid());

CREATE POLICY "用户可以创建自己的作品" ON portfolios
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "用户可以更新自己的作品" ON portfolios
  FOR UPDATE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "用户可以删除自己的作品" ON portfolios
  FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "管理员可以审核作品" ON portfolios
  FOR UPDATE TO authenticated USING (is_admin(auth.uid()));

-- Tasks 策略
CREATE POLICY "所有人可以查看已发布任务" ON tasks
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "用户可以创建任务" ON tasks
  FOR INSERT TO authenticated WITH CHECK (publisher_id = auth.uid());

CREATE POLICY "发布者可以更新自己的任务" ON tasks
  FOR UPDATE TO authenticated USING (publisher_id = auth.uid());

CREATE POLICY "发布者可以删除自己的任务" ON tasks
  FOR DELETE TO authenticated USING (publisher_id = auth.uid());

-- Task Applications 策略
CREATE POLICY "创作者和发布者可以查看申请" ON task_applications
  FOR SELECT TO authenticated USING (
    creator_id = auth.uid() OR 
    EXISTS (SELECT 1 FROM tasks WHERE tasks.id = task_id AND tasks.publisher_id = auth.uid())
  );

CREATE POLICY "创作者可以创建申请" ON task_applications
  FOR INSERT TO authenticated WITH CHECK (creator_id = auth.uid());

CREATE POLICY "创作者可以更新自己的申请" ON task_applications
  FOR UPDATE TO authenticated USING (creator_id = auth.uid());

CREATE POLICY "发布者可以更新申请状态" ON task_applications
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM tasks WHERE tasks.id = task_id AND tasks.publisher_id = auth.uid())
  );

-- Task Chats 策略
CREATE POLICY "参与者可以查看聊天" ON task_chats
  FOR SELECT TO authenticated USING (sender_id = auth.uid() OR receiver_id = auth.uid());

CREATE POLICY "参与者可以发送消息" ON task_chats
  FOR INSERT TO authenticated WITH CHECK (sender_id = auth.uid());

-- Reviews 策略
CREATE POLICY "所有人可以查看评价" ON reviews
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "用户可以创建评价" ON reviews
  FOR INSERT TO authenticated WITH CHECK (reviewer_id = auth.uid());

-- Notifications 策略
CREATE POLICY "用户可以查看自己的通知" ON notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "用户可以更新自己的通知" ON notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- 创建存储桶
INSERT INTO storage.buckets (id, name, public) 
VALUES ('app-8htwje2398u9_videos', 'app-8htwje2398u9_videos', true);

INSERT INTO storage.buckets (id, name, public) 
VALUES ('app-8htwje2398u9_images', 'app-8htwje2398u9_images', true);

-- 存储桶策略
CREATE POLICY "所有人可以查看视频" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'app-8htwje2398u9_videos');

CREATE POLICY "认证用户可以上传视频" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'app-8htwje2398u9_videos');

CREATE POLICY "用户可以删除自己的视频" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'app-8htwje2398u9_videos' AND owner = auth.uid());

CREATE POLICY "所有人可以查看图片" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'app-8htwje2398u9_images');

CREATE POLICY "认证用户可以上传图片" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'app-8htwje2398u9_images');

CREATE POLICY "用户可以删除自己的图片" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'app-8htwje2398u9_images' AND owner = auth.uid());