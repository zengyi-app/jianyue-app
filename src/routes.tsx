import HomePage from './pages/HomePage';
import TasksPage from './pages/TasksPage';
import PublishTaskPage from './pages/PublishTaskPage';
import EditTaskPage from './pages/EditTaskPage';
import TaskDetailPage from './pages/TaskDetailPage';
import TaskApplyPage from './pages/TaskApplyPage';
import TaskChatPage from './pages/TaskChatPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';
import ProfileEditPage from './pages/ProfileEditPage';
import MyTasksPage from './pages/MyTasksPage';
import PortfolioPage from './pages/PortfolioPage';
import WalletPage from './pages/WalletPage';
import WithdrawPage from './pages/wallet/WithdrawPage';
import WithdrawalAccountsPage from './pages/wallet/WithdrawalAccountsPage';
import LoginPage from './pages/LoginPage';
import TestNotificationPage from './pages/TestNotificationPage';
import TestDataPage from './pages/TestDataPage';
import ZonePage from './pages/ZonePage';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminDisputesPage from './pages/admin/AdminDisputesPage';
import AdminDisputeDetailPage from './pages/admin/AdminDisputeDetailPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminUserDetailPage from './pages/admin/AdminUserDetailPage';
import AdminReviewsPage from './pages/admin/AdminReviewsPage';
import AdminTasksPage from './pages/admin/AdminTasksPage';
import AdminWithdrawalsPage from './pages/admin/AdminWithdrawalsPage';
import AdminQuotaRulesPage from './pages/admin/AdminQuotaRulesPage';
import AdminRouteGuard from './components/admin/AdminRouteGuard';
import type { ReactNode } from 'react';

interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
}

const routes: RouteConfig[] = [
  {
    name: '首页',
    path: '/',
    element: <HomePage />
  },
  {
    name: '任务广场',
    path: '/tasks',
    element: <TasksPage />
  },
  {
    name: '专区页面',
    path: '/zones/:zoneType',
    element: <ZonePage />,
    visible: false
  },
  {
    name: '发布任务',
    path: '/publish',
    element: <PublishTaskPage />
  },
  {
    name: '任务详情',
    path: '/tasks/:id',
    element: <TaskDetailPage />,
    visible: false
  },
  {
    name: '编辑任务',
    path: '/tasks/:id/edit',
    element: <EditTaskPage />,
    visible: false
  },
  {
    name: '申请任务',
    path: '/tasks/:id/apply',
    element: <TaskApplyPage />,
    visible: false
  },
  {
    name: '任务聊天',
    path: '/tasks/:id/chat',
    element: <TaskChatPage />,
    visible: false
  },
  {
    name: '消息通知',
    path: '/notifications',
    element: <NotificationsPage />
  },
  {
    name: '个人中心',
    path: '/profile',
    element: <ProfilePage />
  },
  {
    name: '编辑资料',
    path: '/profile/edit',
    element: <ProfileEditPage />,
    visible: false
  },
  {
    name: '我的任务',
    path: '/my-tasks',
    element: <MyTasksPage />,
    visible: false
  },
  {
    name: '作品集管理',
    path: '/portfolio',
    element: <PortfolioPage />,
    visible: false
  },
  {
    name: '我的钱包',
    path: '/wallet',
    element: <WalletPage />,
    visible: false
  },
  {
    name: '提现',
    path: '/wallet/withdraw',
    element: <WithdrawPage />,
    visible: false
  },
  {
    name: '提现账户管理',
    path: '/wallet/accounts',
    element: <WithdrawalAccountsPage />,
    visible: false
  },
  {
    name: '登录',
    path: '/login',
    element: <LoginPage />,
    visible: false
  },
  {
    name: '测试通知',
    path: '/test-notification',
    element: <TestNotificationPage />,
    visible: false
  },
  {
    name: '测试数据生成',
    path: '/test-data',
    element: <TestDataPage />,
    visible: false
  },
  // 管理员路由
  {
    name: '管理员登录',
    path: '/admin/login',
    element: <AdminLoginPage />,
    visible: false
  },
  {
    name: '管理员仪表盘',
    path: '/admin/dashboard',
    element: (
      <AdminRouteGuard>
        <AdminDashboardPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '纠纷仲裁中心',
    path: '/admin/disputes',
    element: (
      <AdminRouteGuard>
        <AdminDisputesPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '纠纷详情',
    path: '/admin/disputes/:id',
    element: (
      <AdminRouteGuard>
        <AdminDisputeDetailPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '用户管理',
    path: '/admin/users',
    element: (
      <AdminRouteGuard>
        <AdminUsersPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '用户详情',
    path: '/admin/users/:id',
    element: (
      <AdminRouteGuard>
        <AdminUserDetailPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '内容审核',
    path: '/admin/reviews',
    element: (
      <AdminRouteGuard>
        <AdminReviewsPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '任务监控',
    path: '/admin/tasks',
    element: (
      <AdminRouteGuard>
        <AdminTasksPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '提现审核',
    path: '/admin/withdrawals',
    element: (
      <AdminRouteGuard>
        <AdminWithdrawalsPage />
      </AdminRouteGuard>
    ),
    visible: false
  },
  {
    name: '额度规则配置',
    path: '/admin/quota-rules',
    element: (
      <AdminRouteGuard>
        <AdminQuotaRulesPage />
      </AdminRouteGuard>
    ),
    visible: false
  }
];

export default routes;
