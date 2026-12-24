import * as React from 'react';
import type { AppRoute } from './types.ts';

const VALID_ROUTES = new Set<string>([
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/dashboard',
  '/mission-control',
  '/projects',
  '/workflow',
  '/content-calendar',
  '/knowledge',
  '/video-studio',
  '/workforce',
  '/command-deck',
  '/approvals',
  '/analytics',
  '/ai-router',
  '/settings',
]);

function normalizePath(pathname: string): AppRoute {
  if (VALID_ROUTES.has(pathname)) {
    return pathname as AppRoute;
  }
  return '/';
}

interface RouterContextValue {
  route: AppRoute;
  searchParams: URLSearchParams;
  navigate: (to: AppRoute | string, options?: { replace?: boolean }) => void;
}

const RouterContext = React.createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [locationState, setLocationState] = React.useState(() => ({
    pathname: normalizePath(window.location.pathname),
    search: window.location.search,
  }));

  React.useEffect(() => {
    const handlePopState = () => {
      setLocationState({
        pathname: normalizePath(window.location.pathname),
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = React.useCallback(
    (to: AppRoute | string, options?: { replace?: boolean }) => {
      const url = new URL(to, window.location.origin);
      const nextPath = normalizePath(url.pathname);
      if (options?.replace) {
        window.history.replaceState({}, '', `${nextPath}${url.search}`);
      } else {
        window.history.pushState({}, '', `${nextPath}${url.search}`);
      }
      setLocationState({
        pathname: nextPath,
        search: url.search,
      });
      window.scrollTo({ top: 0 });
    },
    []
  );

  const searchParams = React.useMemo(
    () => new URLSearchParams(locationState.search),
    [locationState.search]
  );

  const value = React.useMemo(
    () => ({
      route: locationState.pathname,
      searchParams,
      navigate,
    }),
    [locationState.pathname, searchParams, navigate]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = React.useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider.');
  }
  return ctx;
}

export function Link({
  to,
  children,
  className,
  onClick,
}: {
  to: AppRoute | string;
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const { navigate } = useRouter();
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        onClick?.();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
