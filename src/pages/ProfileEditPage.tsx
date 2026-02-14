import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { updateProfile, uploadImage } from '@/db/api';
import { ArrowLeft, Upload, User } from 'lucide-react';
import { toast } from 'sonner';

export default function ProfileEditPage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  
  const [formData, setFormData] = useState({
    nickname: '',
    bio: '',
    avatar_url: '',
  });

  useEffect(() => {
    if (profile) {
      setFormData({
        nickname: profile.nickname || '',
        bio: profile.bio || '',
        avatar_url: profile.avatar_url || '',
      });
    }
  }, [profile]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    // 检查文件大小
    if (file.size > 1024 * 1024) {
      toast.error('图片大小不能超过1MB');
      return;
    }

    setUploading(true);
    try {
      const url = await uploadImage(file, user.id);
      setFormData({ ...formData, avatar_url: url });
      toast.success('头像上传成功');
    } catch (error) {
      console.error('上传头像失败:', error);
      toast.error('上传头像失败');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) return;

    setLoading(true);
    try {
      await updateProfile(user.id, {
        nickname: formData.nickname || undefined,
        bio: formData.bio || undefined,
        avatar_url: formData.avatar_url || undefined,
      });

      await refreshProfile();
      toast.success('资料更新成功');
      navigate('/profile');
    } catch (error) {
      console.error('更新资料失败:', error);
      toast.error('更新资料失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-bold">编辑资料</h1>
        </div>

        {/* 表单 */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>基本信息</CardTitle>
              <CardDescription>完善你的个人资料</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 头像 */}
              <div className="space-y-2">
                <Label>头像</Label>
                <div className="flex items-center gap-4">
                  <Avatar className="w-20 h-20">
                    <AvatarImage src={formData.avatar_url} />
                    <AvatarFallback>
                      <User className="w-10 h-10" />
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                      id="avatar-upload"
                      disabled={uploading}
                    />
                    <Label
                      htmlFor="avatar-upload"
                      className="inline-flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{uploading ? '上传中...' : '上传头像'}</span>
                    </Label>
                    <p className="text-xs text-muted-foreground mt-2">
                      支持 JPG、PNG，不超过1MB
                    </p>
                  </div>
                </div>
              </div>

              {/* 昵称 */}
              <div className="space-y-2">
                <Label htmlFor="nickname">昵称</Label>
                <Input
                  id="nickname"
                  placeholder="请输入昵称"
                  value={formData.nickname}
                  onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                />
              </div>

              {/* 个人简介 */}
              <div className="space-y-2">
                <Label htmlFor="bio">个人简介</Label>
                <Textarea
                  id="bio"
                  placeholder="介绍一下自己..."
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  rows={4}
                />
              </div>

              {/* 手机号（只读）*/}
              <div className="space-y-2">
                <Label>手机号</Label>
                <Input value={profile?.phone || ''} disabled />
                <p className="text-xs text-muted-foreground">
                  手机号不可修改
                </p>
              </div>
            </CardContent>
          </Card>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? '保存中...' : '保存'}
          </Button>
        </form>
      </div>
    </MainLayout>
  );
}
