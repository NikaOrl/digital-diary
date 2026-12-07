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

import { type Destination, routeFromHash, routeHash } from './routes';

function browserWindow() {
  return Platform.OS === 'web' && typeof window !== 'undefined'
    ? window
    : undefined;
}

type Router = {
  destination: Destination;
  navigate: (next: Destination) => void;
};
const DiaryRouter = createContext<Router | null>(null);

export function DiaryRouterProvider({ children }: { children: ReactNode }) {
  const [destination, setDestination] = useState(() =>
    routeFromHash(browserWindow()?.location.hash ?? ''),
  );
  const nativeHistory = useRef<Destination[]>(['Сегодня']);

  useEffect(() => {
    const browser = browserWindow();
    if (browser) {
      const previousScrollRestoration = browser.history.scrollRestoration;
      browser.history.scrollRestoration = 'manual';
      const locationChanged = () =>
        setDestination(routeFromHash(browser.location.hash));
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
      setDestination(nativeHistory.current[nativeHistory.current.length - 1]);
      return true;
    });
    return () => back.remove();
  }, []);

  const navigate = useCallback((next: Destination) => {
    const browser = browserWindow();
    if (browser) {
      if (routeFromHash(browser.location.hash) !== next)
        browser.history.pushState(null, '', routeHash(next));
    } else if (
      nativeHistory.current[nativeHistory.current.length - 1] !== next
    ) {
      nativeHistory.current.push(next);
    }
    setDestination(next);
  }, []);

  const router = useMemo(
    () => ({ destination, navigate }),
    [destination, navigate],
  );
  return <DiaryRouter.Provider value={router}>{children}</DiaryRouter.Provider>;
}

export function useDiaryRouter() {
  const router = useContext(DiaryRouter);
  if (!router) throw new Error('DiaryRouterProvider is missing.');
  return router;
}
