// The first screen: the app name on a white page for a moment, then the login / home screen.
import { useEffect, useState, type ReactNode } from 'react';

export const DEFAULT_APP_NAME = 'Bharat Official';
export const APP_NAME_KEY = 'app_name';

export const cachedAppName = () => { try { return localStorage.getItem(APP_NAME_KEY) || DEFAULT_APP_NAME; } catch { return DEFAULT_APP_NAME; } };

const SHOW_MS = 1800;

/** The name is shown as one word: the first word in orange, the rest in green. */
export function Splash() {
  const [first, ...rest] = cachedAppName().trim().split(/\s+/);
  return (
    <div className="splash">
      <div className="splash-logo"><span>{first}</span>{rest.length > 0 && <span className="g">{rest.join('')}</span>}</div>
    </div>
  );
}

export function SplashGate({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  useEffect(() => { const id = setTimeout(() => setDone(true), SHOW_MS); return () => clearTimeout(id); }, []);
  return done ? <>{children}</> : <Splash />;
}
