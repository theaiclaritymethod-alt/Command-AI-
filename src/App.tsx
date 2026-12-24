import * as React from 'react';
import { AuthProvider, useAuth } from './packages/auth/AuthContext.tsx';
import { RouterProvider, useRouter } from './packages/shared/router.tsx';
import { WorkspaceProvider } from './packages/shared/WorkspaceContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { WorkspaceLayout } from './components/WorkspaceLayout.tsx';
import { DepartmentBriefingProvider } from './components/DepartmentBriefingOverlay.tsx';

const LandingPage = React.lazy(() =>
  import('./pages/LandingPage.tsx').then((m) => ({ default: m.LandingPage }))
);
const LoginPage = React.lazy(() =>
  import('./pages/AuthPages.tsx').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = React.lazy(() =>
  import('./pages/AuthPages.tsx').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = React.lazy(() =>
  import('./pages/AuthPages.tsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = React.lazy(() =>
  import('./pages/AuthPages.tsx').then((m) => ({ default: m.ResetPasswordPage }))
);
const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage }))
);
const MissionControlPage = React.lazy(() =>
  import('./pages/MissionControlPage.tsx').then((m) => ({ default: m.MissionControlPage }))
);
const ProjectsPage = React.lazy(() =>
  import('./pages/ProjectsPage.tsx').then((m) => ({ default: m.ProjectsPage }))
);
const WorkflowPage = React.lazy(() =>
  import('./pages/WorkflowPage.tsx').then((m) => ({ default: m.WorkflowPage }))
);
const KnowledgePage = React.lazy(() =>
  import('./pages/KnowledgePage.tsx').then((m) => ({ default: m.KnowledgePage }))
);
const VideoStudioPage = React.lazy(() =>
  import('./pages/VideoStudioPage.tsx').then((m) => ({ default: m.VideoStudioPage }))
);
const WorkforcePage = React.lazy(() =>
  import('./pages/WorkforcePage.tsx').then((m) => ({ default: m.WorkforcePage }))
);
const CommandDeckPage = React.lazy(() =>
  import('./pages/CommandDeckPage.tsx').then((m) => ({ default: m.CommandDeckPage }))
);
const ApprovalsPage = React.lazy(() =>
  import('./pages/ApprovalsPage.tsx').then((m) => ({ default: m.ApprovalsPage }))
);
const AnalyticsPage = React.lazy(() =>
  import('./pages/AnalyticsPage.tsx').then((m) => ({ default: m.AnalyticsPage }))
);
const AiRouterPage = React.lazy(() =>
  import('./pages/AiRouterPage.tsx').then((m) => ({ default: m.AiRouterPage }))
);
const SettingsPage = React.lazy(() =>
  import('./pages/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage }))
);
const ContentCalendarPage = React.lazy(() =>
  import('./pages/ContentCalendarPage.tsx').then((m) => ({ default: m.ContentCalendarPage }))
);
const ProductionPage = React.lazy(() =>
  import('./pages/ProductionPage.tsx').then((m) => ({ default: m.ProductionPage }))
);

const PROTECTED_ROUTES = new Set([
  '/dashboard',
  '/mission-control',
  '/projects',
  '/workflow',
  '/content-calendar',
  '/production',
  '/knowledge',
  '/video-studio',
  '/workforce',
  '/command-deck',
  '/approvals',
  '/analytics',
  '/ai-router',
  '/settings',
]);

const AUTH_ROUTES = new Set(['/login', '/register']);

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-slate-950 text-sm text-slate-400">
      Loading view...
    </div>
  );
}

function AppRoutes() {
  const { route, navigate } = useRouter();
  const { user, authReady } = useAuth();

  React.useEffect(() => {
    if (!authReady) return;
    if (PROTECTED_ROUTES.has(route) && !user) {
      navigate('/login', { replace: true });
    } else if (AUTH_ROUTES.has(route) && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [authReady, user, route, navigate]);

  if (!authReady && PROTECTED_ROUTES.has(route)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading workspace...
      </div>
    );
  }

  let view: React.ReactNode;
  switch (route) {
    case '/':
      view = <LandingPage />;
      break;
    case '/login':
      view = <LoginPage />;
      break;
    case '/register':
      view = <RegisterPage />;
      break;
    case '/forgot-password':
      view = <ForgotPasswordPage />;
      break;
    case '/reset-password':
      view = <ResetPasswordPage />;
      break;
    case '/dashboard':
      view = (
        <WorkspaceLayout title="Dashboard">
          <DashboardPage />
        </WorkspaceLayout>
      );
      break;
    case '/mission-control':
      view = (
        <WorkspaceLayout title="Mission Control">
          <MissionControlPage />
        </WorkspaceLayout>
      );
      break;
    case '/projects':
      view = (
        <WorkspaceLayout title="Projects">
          <ProjectsPage />
        </WorkspaceLayout>
      );
      break;
    case '/workflow':
      view = (
        <WorkspaceLayout title="Workflow">
          <WorkflowPage />
        </WorkspaceLayout>
      );
      break;
    case '/content-calendar':
      view = (
        <WorkspaceLayout title="Content Calendar">
          <ContentCalendarPage />
        </WorkspaceLayout>
      );
      break;
    case '/production':
      view = (
        <WorkspaceLayout title="Production Pipeline">
          <ProductionPage />
        </WorkspaceLayout>
      );
      break;
    case '/knowledge':
      view = (
        <WorkspaceLayout title="Knowledge">
          <KnowledgePage />
        </WorkspaceLayout>
      );
      break;
    case '/video-studio':
      view = (
        <WorkspaceLayout title="Video Studio">
          <VideoStudioPage />
        </WorkspaceLayout>
      );
      break;
    case '/workforce':
      view = (
        <WorkspaceLayout title="AI Workforce">
          <WorkforcePage />
        </WorkspaceLayout>
      );
      break;
    case '/command-deck':
      view = (
        <WorkspaceLayout title="3D Command Deck">
          <CommandDeckPage />
        </WorkspaceLayout>
      );
      break;
    case '/approvals':
      view = (
        <WorkspaceLayout title="Approval Center">
          <ApprovalsPage />
        </WorkspaceLayout>
      );
      break;
    case '/analytics':
      view = (
        <WorkspaceLayout title="Analytics">
          <AnalyticsPage />
        </WorkspaceLayout>
      );
      break;
    case '/ai-router':
      view = (
        <WorkspaceLayout title="AI Router">
          <AiRouterPage />
        </WorkspaceLayout>
      );
      break;
    case '/settings':
      view = (
        <WorkspaceLayout title="Settings">
          <SettingsPage />
        </WorkspaceLayout>
      );
      break;
    default:
      view = <LandingPage />;
  }

  return <React.Suspense fallback={<RouteFallback />}>{view}</React.Suspense>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RouterProvider>
          <WorkspaceProvider>
            <DepartmentBriefingProvider>
              <AppRoutes />
            </DepartmentBriefingProvider>
          </WorkspaceProvider>
        </RouterProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
