import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BackHandler, Platform } from 'react-native';

import {
  type Destination,
  routeFromHash,
  routeHash,
  type TaskRoute,
  taskRouteFromHash,
  taskRouteHash,
} from './routes';

function browserWindow() {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    ? window
    : undefined;
}

type Router = {
  destination: Destination;
  taskRoute: TaskRoute;
  navigateTasks: (route: TaskRoute, replace?: boolean) => void;
  navigate: (next: Destination) => void;
};
const DiaryRouter = createContext<Router | null>(null);

export function DiaryRouterProvider({ children }: { children: ReactNode }) {
  const [hash, setHash] = useState(
    () => browserWindow()?.location.hash ?? routeHash('today'),
  );
  const nativeHistory = useRef<string[]>([routeHash('today')]);

  useEffect(() => {
    const browser = browserWindow();
    if (browser) {
      const previousScrollRestoration = browser.history.scrollRestoration;
      browser.history.scrollRestoration = 'manual';
      const locationChanged = () => setHash(browser.location.hash);
      browser.addEventListener('popstate', locationChanged);
      browser.addEventListener('hashchange', locationChanged);
      return () => {
        browser.history.scrollRestoration = previousScrollRestoration;
        browser.removeEventListener('popstate', locationChanged);
        browser.removeEventListener('hashchange', locationChanged);
      };
    }

    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (nativeHistory.current.length === 1) return false;
      nativeHistory.current.pop();
      setHash(nativeHistory.current[nativeHistory.current.length - 1]);
      return true;
    });
    return () => back.remove();
  }, []);

  const changeRoute = useCallback((next: string, replace = false) => {
    const browser = browserWindow();
    if (browser) {
      if (browser.location.hash !== next) {
        if (replace) browser.history.replaceState(null, '', next);
        else browser.history.pushState(null, '', next);
      }
    } else {
      const stack = nativeHistory.current;
      if (replace) stack[stack.length - 1] = next;
      else if (stack[stack.length - 1] !== next) stack.push(next);
    }
    setHash(next);
  }, []);
  const navigate = useCallback(
    (next: Destination) => {
      if (routeFromHash(hash) !== next) changeRoute(routeHash(next));
    },
    [hash, changeRoute],
  );
  const navigateTasks = useCallback(
    (route: TaskRoute, replace = false) =>
      changeRoute(taskRouteHash(route), replace),
    [changeRoute],
  );
  const router = useMemo(
    () => ({
      destination: routeFromHash(hash),
      taskRoute: taskRouteFromHash(hash),
      navigate,
      navigateTasks,
    }),
    [hash, navigate, navigateTasks],
  );
  return <DiaryRouter.Provider value={router}>{children}</DiaryRouter.Provider>;
}

export function useDiaryRouter() {
  const router = useContext(DiaryRouter);
  if (!router) throw new Error('DiaryRouterProvider is missing.');
  return router;
}
