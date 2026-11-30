import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
              locale?: string;
            }
          ) => void;
          cancel: () => void;
        };
      };
    };
  }
}

type Props = {
  onCredential: (credential: string) => Promise<void> | void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  className?: string;
  disabled?: boolean;
};

const GIS_SRC = 'https://accounts.google.com/gsi/client';

const LABEL: Record<NonNullable<Props['text']>, string> = {
  continue_with: '使用 Google 繼續',
  signin_with: '使用 Google 登入',
  signup_with: '使用 Google 註冊',
};

function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Google 腳本載入失敗')));
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google 腳本載入失敗'));
    document.head.appendChild(script);
  });
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * 自製完整按鈕外觀；實際點擊由底層 GIS renderButton 接收（避免官方掣被裁半／長文案溢出）
 */
const GoogleSignInButton: React.FC<Props> = ({
  onCredential,
  text = 'continue_with',
  className = '',
  disabled = false,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const gisRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const [error, setError] = useState('');
  const clientId = String(process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim();

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId || disabled) return;
    let cancelled = false;

    const paint = async () => {
      try {
        await loadGisScript();
        if (cancelled || !gisRef.current || !hostRef.current || !window.google?.accounts?.id) {
          return;
        }

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            void callbackRef.current(response.credential);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        const width = Math.max(240, Math.floor(hostRef.current.getBoundingClientRect().width));
        gisRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(gisRef.current, {
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width,
          locale: 'en',
        });

        // 令 GIS 掣完全覆蓋自製外觀，接收點擊
        const root = gisRef.current.firstElementChild as HTMLElement | null;
        if (root) {
          root.style.width = '100%';
          root.style.height = '48px';
          root.style.display = 'block';
        }
        const btn = gisRef.current.querySelector('[role="button"]') as HTMLElement | null;
        if (btn) {
          btn.style.width = '100%';
          btn.style.maxWidth = '100%';
          btn.style.height = '48px';
        }
        const iframe = gisRef.current.querySelector('iframe');
        if (iframe) {
          iframe.style.width = '100%';
          iframe.style.height = '48px';
          iframe.style.opacity = '0';
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : '無法載入 Google 登入');
        }
      }
    };

    void paint();
    const onResize = () => {
      void paint();
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
    };
  }, [clientId, disabled, text]);

  if (!clientId) {
    return (
      <div
        className={`rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 ${className}`}
        role="status"
      >
        Google 登入未啟用：請在 <code className="text-xs">client/.env.local</code> 設定{' '}
        <code className="text-xs">REACT_APP_GOOGLE_CLIENT_ID</code> 後重啟前端。
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        ref={hostRef}
        className={`relative w-full h-12 ${disabled ? 'pointer-events-none opacity-50' : ''}`}
      >
        {/* 可見外觀：永遠完整 */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 shadow-sm"
          aria-hidden
        >
          <GoogleMark />
          {LABEL[text]}
        </div>
        {/* 實際可點的 GIS 層 */}
        <div
          ref={gisRef}
          className="absolute inset-0 z-10 overflow-hidden rounded-xl opacity-[0.02]"
          aria-label={LABEL[text]}
        />
      </div>
      {error ? <p className="mt-2 text-sm text-red-600 text-center">{error}</p> : null}
    </div>
  );
};

export default GoogleSignInButton;
