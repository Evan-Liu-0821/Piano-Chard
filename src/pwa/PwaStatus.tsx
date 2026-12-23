import { useEffect, useRef, useState } from 'react';

type CacheState = 'preparing' | 'ready' | 'unavailable';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function verifyCache(worker: ServiceWorker, repair: boolean): Promise<boolean> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    let finished = false;
    function complete(ready: boolean) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      channel.port1.close();
      resolve(ready);
    }
    const timeout = window.setTimeout(() => complete(false), 8000);
    channel.port1.onmessage = event => complete(event.data?.type === 'CACHE_STATUS' && event.data.ready === true);
    try {
      worker.postMessage({ type: 'CHECK_CACHE', repair }, [channel.port2]);
    } catch {
      complete(false);
    }
  });
}

export function PwaStatus({ practiceActive }: { practiceActive: boolean }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [state, setState] = useState<CacheState>('preparing');
  const [waiting, setWaiting] = useState(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [reloadPending, setReloadPending] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [standalone, setStandalone] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true,
  );
  const [retry, setRetry] = useState(0);
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const requestedUpdate = useRef(false);
  const activePractice = useRef(practiceActive);
  activePractice.current = practiceActive;

  useEffect(() => {
    function onOnline() { setOnline(navigator.onLine); }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOnline);
    };
  }, []);

  useEffect(() => {
    function onInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    }
    function onInstalled() { setStandalone(true); setInstallPrompt(null); }
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let serviceWorker: ServiceWorkerContainer;
    try {
      if (!window.isSecureContext || !navigator.serviceWorker) {
        setState('unavailable');
        return;
      }
      serviceWorker = navigator.serviceWorker;
    } catch {
      setState('unavailable');
      return;
    }

    let disposed = false;
    let checkGeneration = 0;
    const cleanups: (() => void)[] = [];

    async function checkCache(repair: boolean) {
      const worker = serviceWorker.controller;
      if (!worker || disposed) return;
      const generation = ++checkGeneration;
      const ready = await verifyCache(worker, repair);
      if (!disposed && generation === checkGeneration) setState(ready ? 'ready' : 'unavailable');
    }

    function watchRegistration(reg: ServiceWorkerRegistration) {
      const watched = new Set<ServiceWorker>();
      function inspect() {
        if (disposed) return;
        setWaiting(Boolean(reg.waiting && serviceWorker.controller));
        const installing = reg.installing;
        if (!installing || watched.has(installing)) return;
        watched.add(installing);
        const onState = () => {
          if (disposed) return;
          if (installing.state === 'installed') setWaiting(Boolean(serviceWorker.controller));
          if (installing.state === 'redundant' && !serviceWorker.controller) setState('unavailable');
        };
        installing.addEventListener('statechange', onState);
        cleanups.push(() => installing.removeEventListener('statechange', onState));
        onState();
      }
      reg.addEventListener('updatefound', inspect);
      cleanups.push(() => reg.removeEventListener('updatefound', inspect));
      inspect();
    }

    function onControllerChange() {
      if (disposed) return;
      setWaiting(false);
      setUpdateMessage('');
      if (requestedUpdate.current) {
        requestedUpdate.current = false;
        if (!activePractice.current) {
          window.location.reload();
          return;
        }
        setReloadPending(true);
      }
      void checkCache(navigator.onLine);
    }

    function onMessage(event: MessageEvent) {
      if (event.data?.type === 'UPDATE_BLOCKED') {
        requestedUpdate.current = false;
        setUpdateMessage('請先關閉其他使用此網頁的分頁，再更新。');
      }
    }

    function onOnline() {
      void registration.current?.update().catch(() => {});
      void checkCache(true);
    }

    serviceWorker.addEventListener('controllerchange', onControllerChange);
    serviceWorker.addEventListener('message', onMessage);
    window.addEventListener('online', onOnline);
    cleanups.push(() => serviceWorker.removeEventListener('controllerchange', onControllerChange));
    cleanups.push(() => serviceWorker.removeEventListener('message', onMessage));
    cleanups.push(() => window.removeEventListener('online', onOnline));

    const installTimeout = window.setTimeout(() => {
      if (!disposed && !serviceWorker.controller) setState('unavailable');
    }, 15000);
    cleanups.push(() => clearTimeout(installTimeout));

    const script = new URL('./sw.js', document.baseURI);
    void serviceWorker.register(script, { updateViaCache: 'none' }).then(reg => {
      if (disposed) return;
      registration.current = reg;
      watchRegistration(reg);
      if (serviceWorker.controller) {
        void checkCache(navigator.onLine);
      } else if (!reg.installing && !reg.active && !reg.waiting) {
        setState('unavailable');
      }
    }).catch(() => {
      if (!disposed) {
        if (serviceWorker.controller) void checkCache(false);
        else setState('unavailable');
      }
    });

    return () => {
      disposed = true;
      for (const cleanup of cleanups) cleanup();
    };
  }, [retry]);

  async function install() {
    const prompt = installPrompt;
    if (!prompt) return;
    setInstallPrompt(null);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      // Browsers may dismiss the native installation dialog.
    }
  }

  function update() {
    if (practiceActive) return;
    if (reloadPending) {
      window.location.reload();
      return;
    }
    const worker = registration.current?.waiting;
    if (!worker) return;
    requestedUpdate.current = true;
    setUpdateMessage('正在準備更新…');
    try { worker.postMessage({ type: 'ACTIVATE_UPDATE' }); }
    catch {
      requestedUpdate.current = false;
      setUpdateMessage('暫時無法更新，請稍後重試。');
    }
  }

  if (!import.meta.env.PROD) return null;
  const status = !online
    ? state === 'ready' ? '離線模式 · 核心功能可用' : '目前離線 · 快取尚未確認'
    : state === 'ready' ? '離線資源已就緒' : state === 'preparing' ? '正在準備離線資源…' : '離線資源暫不可用';

  return (
    <aside className="pwa-strip" aria-label="網頁 App 狀態">
      <div className="pwa-inner">
        <div className={`pwa-state pwa-state--${state}`} role="status" data-testid="pwa-state" data-cache-state={state} data-online={online}>
          <i aria-hidden="true" /> <span>{status}</span>
          {state === 'unavailable' && online && <button type="button" className="text-button" onClick={() => { setState('preparing'); setRetry(value => value + 1); }}>重試</button>}
        </div>
        {!standalone && (installPrompt
          ? <button className="secondary-button pwa-install" type="button" onClick={() => void install()}>安裝網頁 App</button>
          : <details className="pwa-install-help">
              <summary>安裝方式</summary>
              <div>
                <p>iPhone／iPad：在 Safari 分享選單加入主畫面。</p>
                <p>macOS Sonoma 14 或以上：Safari「檔案」選單加入 Dock。</p>
                <p>首次連線並等待離線資源就緒後，可離線使用。</p>
              </div>
            </details>)}
      </div>
      {state === 'unavailable' && <p className="pwa-note">請使用 HTTPS 或 localhost，並確認瀏覽器允許離線儲存。線上查詢與練習仍可使用。</p>}
      {(waiting || reloadPending) && (
        <div className="pwa-update" role="status">
          <div><strong>新版本已準備好</strong><p>{practiceActive ? '結束本次練習後即可更新。' : updateMessage || '更新將重新載入頁面。'}</p></div>
          <button type="button" className="primary-button" disabled={practiceActive} onClick={update}>更新版本</button>
        </div>
      )}
    </aside>
  );
}
