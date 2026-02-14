
-- 修复get_user_badges函数，支持所有专区类型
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
            WHEN 'douyin' THEN bc.title_short_video  -- douyin使用short_video的称号
            ELSE '新手'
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
            WHEN 'budget_100' THEN bc.title_budget  -- budget_100使用budget的称号
            WHEN 'free' THEN bc.title_free
            ELSE '剪约新星'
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

COMMENT ON FUNCTION get_user_badges IS '获取用户的所有徽章信息（专业能力+活跃贡献），支持所有专区类型';
