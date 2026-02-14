-- 专区技能徽章系统

-- 1. 创建专业能力徽章表（企业/电商/短视频）
CREATE TABLE badge_professional (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zone_type TEXT NOT NULL CHECK (zone_type IN ('enterprise', 'ecommerce', 'short_video')),
  total_exp DECIMAL(10, 2) DEFAULT 0 CHECK (total_exp >= 0),
  current_level INTEGER DEFAULT 1 CHECK (current_level >= 1 AND current_level <= 4),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, zone_type)
);

COMMENT ON TABLE badge_professional IS '专业能力徽章表：记录用户在企业、电商、短视频专区的累计经验值和等级';
COMMENT ON COLUMN badge_professional.zone_type IS '专区类型：enterprise=企业专区, ecommerce=电商专区, short_video=短视频专区';
COMMENT ON COLUMN badge_professional.total_exp IS '累计经验值';
COMMENT ON COLUMN badge_professional.current_level IS '当前等级：1=新手, 2=达人, 3=专家, 4=大师';

-- 2. 创建活跃贡献徽章表（百元/免费）
CREATE TABLE badge_community (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zone_type TEXT NOT NULL CHECK (zone_type IN ('budget', 'free')),
  total_exp DECIMAL(10, 2) DEFAULT 0 CHECK (total_exp >= 0),
  current_level INTEGER DEFAULT 1 CHECK (current_level >= 1 AND current_level <= 4),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, zone_type)
);

COMMENT ON TABLE badge_community IS '活跃贡献徽章表：记录用户在百元、免费专区的累计经验值和等级';
COMMENT ON COLUMN badge_community.zone_type IS '专区类型：budget=百元专区, free=免费专区';
COMMENT ON COLUMN badge_community.total_exp IS '累计经验值';
COMMENT ON COLUMN badge_community.current_level IS '当前等级：1-4';

-- 3. 创建徽章配置表
CREATE TABLE badge_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  badge_track TEXT NOT NULL CHECK (badge_track IN ('professional', 'community')),
  level INTEGER NOT NULL CHECK (level >= 1 AND level <= 4),
  exp_threshold DECIMAL(10, 2) NOT NULL CHECK (exp_threshold >= 0),
  title_enterprise TEXT,
  title_ecommerce TEXT,
  title_short_video TEXT,
  title_budget TEXT,
  title_free TEXT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(badge_track, level)
);

COMMENT ON TABLE badge_config IS '徽章配置表：存储各等级的经验门槛和称号';
COMMENT ON COLUMN badge_config.badge_track IS '徽章轨道：professional=专业能力, community=活跃贡献';
COMMENT ON COLUMN badge_config.level IS '等级：1-4';
COMMENT ON COLUMN badge_config.exp_threshold IS '升级所需经验值';
COMMENT ON COLUMN badge_config.title_enterprise IS '企业专区称号';
COMMENT ON COLUMN badge_config.title_ecommerce IS '电商专区称号';
COMMENT ON COLUMN badge_config.title_short_video IS '短视频专区称号';
COMMENT ON COLUMN badge_config.title_budget IS '百元专区称号';
COMMENT ON COLUMN badge_config.title_free IS '免费专区称号';

-- 4. 插入专业能力徽章配置
INSERT INTO badge_config (badge_track, level, exp_threshold, title_enterprise, title_ecommerce, title_short_video, description) VALUES
  ('professional', 1, 0, '新手', '新手', '新手', '刚开始在该专区接单'),
  ('professional', 2, 30, '达人', '达人', '达人', '在该专区有一定经验'),
  ('professional', 3, 150, '专家', '专家', '专家', '在该专区经验丰富'),
  ('professional', 4, 600, '大师', '大师', '大师', '在该专区达到顶尖水平');

-- 5. 插入活跃贡献徽章配置
INSERT INTO badge_config (badge_track, level, exp_threshold, title_budget, title_free, description) VALUES
  ('community', 1, 5, '剪约新星', '练功房新人', '开始在社区贡献'),
  ('community', 2, 30, '剪约能手', '练功房侠客', '社区活跃成员'),
  ('community', 3, 100, '剪约达人', '练功房高手', '社区核心贡献者'),
  ('community', 4, 300, '剪约王牌', '练功房宗师', '社区顶级贡献者');

-- 6. 创建专区调节系数配置表
CREATE TABLE badge_zone_multiplier (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_type TEXT NOT NULL UNIQUE,
  multiplier DECIMAL(10, 4) NOT NULL CHECK (multiplier > 0),
  badge_track TEXT NOT NULL CHECK (badge_track IN ('professional', 'community')),
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

COMMENT ON TABLE badge_zone_multiplier IS '专区调节系数配置表';
COMMENT ON COLUMN badge_zone_multiplier.zone_type IS '专区类型';
COMMENT ON COLUMN badge_zone_multiplier.multiplier IS '调节系数';
COMMENT ON COLUMN badge_zone_multiplier.badge_track IS '所属徽章轨道';

-- 7. 插入专区调节系数
INSERT INTO badge_zone_multiplier (zone_type, multiplier, badge_track, description) VALUES
  ('enterprise', 1.5, 'professional', '企业专区：专业能力徽章，系数1.5'),
  ('ecommerce', 1.2, 'professional', '电商专区：专业能力徽章，系数1.2'),
  ('short_video', 1.0, 'professional', '短视频专区：专业能力徽章，系数1.0'),
  ('budget', 1.0, 'community', '百元专区：活跃贡献徽章，系数1.0'),
  ('free', 0.5, 'community', '免费专区：活跃贡献徽章，系数0.5');

-- 8. 创建徽章经验历史表（用于追踪经验值变化）
CREATE TABLE badge_exp_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  badge_track TEXT NOT NULL CHECK (badge_track IN ('professional', 'community')),
  zone_type TEXT NOT NULL,
  exp_gained DECIMAL(10, 2) NOT NULL,
  task_weight DECIMAL(10, 2),
  level_before INTEGER,
  level_after INTEGER,
  total_exp_after DECIMAL(10, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

COMMENT ON TABLE badge_exp_history IS '徽章经验历史表：记录每次经验值变化';
COMMENT ON COLUMN badge_exp_history.exp_gained IS '本次获得的经验值';
COMMENT ON COLUMN badge_exp_history.task_weight IS '任务权重';
COMMENT ON COLUMN badge_exp_history.level_before IS '升级前等级';
COMMENT ON COLUMN badge_exp_history.level_after IS '升级后等级';
COMMENT ON COLUMN badge_exp_history.total_exp_after IS '升级后总经验值';

-- 9. 创建索引
CREATE INDEX idx_badge_professional_user_id ON badge_professional(user_id);
CREATE INDEX idx_badge_professional_zone_type ON badge_professional(zone_type);
CREATE INDEX idx_badge_community_user_id ON badge_community(user_id);
CREATE INDEX idx_badge_community_zone_type ON badge_community(zone_type);
CREATE INDEX idx_badge_exp_history_user_id ON badge_exp_history(user_id);
CREATE INDEX idx_badge_exp_history_task_id ON badge_exp_history(task_id);
CREATE INDEX idx_badge_exp_history_created_at ON badge_exp_history(created_at DESC);

-- 10. 创建RLS策略
ALTER TABLE badge_professional ENABLE ROW LEVEL SECURITY;
ALTER TABLE badge_community ENABLE ROW LEVEL SECURITY;
ALTER TABLE badge_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE badge_zone_multiplier ENABLE ROW LEVEL SECURITY;
ALTER TABLE badge_exp_history ENABLE ROW LEVEL SECURITY;

-- 所有人可以查看徽章配置
CREATE POLICY "所有人可以查看徽章配置" ON badge_config FOR SELECT USING (true);
CREATE POLICY "所有人可以查看专区系数" ON badge_zone_multiplier FOR SELECT USING (true);

-- 所有人可以查看徽章信息
CREATE POLICY "所有人可以查看专业能力徽章" ON badge_professional FOR SELECT USING (true);
CREATE POLICY "所有人可以查看活跃贡献徽章" ON badge_community FOR SELECT USING (true);

-- 用户可以查看自己的徽章经验历史
CREATE POLICY "用户可以查看自己的徽章经验历史" ON badge_exp_history FOR SELECT USING (auth.uid() = user_id);

-- 11. 创建函数：获取用户的所有徽章
CREATE OR REPLACE FUNCTION get_user_badges(p_user_id UUID)
RETURNS JSON AS $$
DECLARE
  v_result JSON;
BEGIN
  SELECT json_build_object(
    'professional', (
      SELECT json_agg(
        json_build_object(
          'zone_type', bp.zone_type,
          'total_exp', bp.total_exp,
          'current_level', bp.current_level,
          'title', CASE bp.zone_type
            WHEN 'enterprise' THEN bc.title_enterprise
            WHEN 'ecommerce' THEN bc.title_ecommerce
            WHEN 'short_video' THEN bc.title_short_video
          END,
          'next_level_exp', (
            SELECT exp_threshold 
            FROM badge_config 
            WHERE badge_track = 'professional' 
              AND level = bp.current_level + 1
            LIMIT 1
          )
        )
      )
      FROM badge_professional bp
      LEFT JOIN badge_config bc ON bc.badge_track = 'professional' AND bc.level = bp.current_level
      WHERE bp.user_id = p_user_id
    ),
    'community', (
      SELECT json_agg(
        json_build_object(
          'zone_type', bc_table.zone_type,
          'total_exp', bc_table.total_exp,
          'current_level', bc_table.current_level,
          'title', CASE bc_table.zone_type
            WHEN 'budget' THEN bc.title_budget
            WHEN 'free' THEN bc.title_free
          END,
          'next_level_exp', (
            SELECT exp_threshold 
            FROM badge_config 
            WHERE badge_track = 'community' 
              AND level = bc_table.current_level + 1
            LIMIT 1
          )
        )
      )
      FROM badge_community bc_table
      LEFT JOIN badge_config bc ON bc.badge_track = 'community' AND bc.level = bc_table.current_level
      WHERE bc_table.user_id = p_user_id
    )
  ) INTO v_result;
  
  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_user_badges IS '获取用户的所有徽章信息（专业能力+活跃贡献）';