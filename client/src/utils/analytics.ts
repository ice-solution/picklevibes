type GtagParams = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    gtag?: (command: 'event', eventName: string, params?: GtagParams) => void;
  }
}

/** GA4 事件；`onceKey` 用於避免重新整理頁面時重複計算轉換 */
export function trackEvent(eventName: string, params: GtagParams = {}, onceKey?: string) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (onceKey) {
    const storageKey = `ga4:${eventName}:${onceKey}`;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      /* sessionStorage 不可用時照常送出 */
    }
  }
  window.gtag('event', eventName, { transport_type: 'beacon', ...params });
}
