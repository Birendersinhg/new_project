// The first screen: the Rajan567 logo on a white page for a moment, then the login / home screen.
import { useEffect, useState, type ReactNode } from 'react';

export const DEFAULT_APP_NAME = 'Rajan567';
const LEGACY_APP_NAME = 'Bharat Official';
export const APP_NAME_KEY = 'app_name';

export const cachedAppName = () => { try { const n = localStorage.getItem(APP_NAME_KEY); return !n || n === LEGACY_APP_NAME ? DEFAULT_APP_NAME : n; } catch { return DEFAULT_APP_NAME; } };

const SHOW_MS = 1800;

export function Splash() {
  return (
    <div className="splash">
      <img className="splash-img" src="/rajan567-logo.jpg" alt={DEFAULT_APP_NAME} />
    </div>
  );
}

export function SplashGate({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  useEffect(() => { const id = setTimeout(() => setDone(true), SHOW_MS); return () => clearTimeout(id); }, []);
  return done ? <>{children}</> : <Splash />;
}
