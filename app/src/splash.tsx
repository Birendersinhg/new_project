// The first screen: the Shivam365 logo on a white page for a moment, then the login / home screen.
import { useEffect, useState, type ReactNode } from 'react';

export const DEFAULT_APP_NAME = 'Shivam365';
/** Any server-supplied text that still says the old name is shown as Shivam365. */
export const brand = (s: string) => s.replace(/bharat\s*official|rajan\s*567/gi, DEFAULT_APP_NAME);
export const APP_NAME_KEY = 'app_name';

export const cachedAppName = () => { try { const n = localStorage.getItem(APP_NAME_KEY); return n ? brand(n) : DEFAULT_APP_NAME; } catch { return DEFAULT_APP_NAME; } };

const SHOW_MS = 1800;

export function Splash() {
  return (
    <div className="splash">
      <img className="splash-img" src="/shivam365-logo.png" alt={DEFAULT_APP_NAME} />
    </div>
  );
}

export function SplashGate({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  useEffect(() => { const id = setTimeout(() => setDone(true), SHOW_MS); return () => clearTimeout(id); }, []);
  return done ? <>{children}</> : <Splash />;
}
