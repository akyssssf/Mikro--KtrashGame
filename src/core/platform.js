// Jembatan platform native (Capacitor Android) dengan fallback aman untuk browser web.
export const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

export function bindLifecycle({ onHide, onShow }) {
  let hidden = false;
  const hide = () => {
    if (hidden) return;
    hidden = true;
    onHide?.();
  };
  const show = () => {
    if (!hidden) return;
    hidden = false;
    onShow?.();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide();
    else show();
  });
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', show);

  if (isNativeApp()) {
    import('@capacitor/app')
      .then(({ App }) => App.addListener('appStateChange', ({ isActive }) => (isActive ? show() : hide())))
      .catch(() => {});
  }
}

export function bindBackButton(onBack) {
  if (!isNativeApp()) return;
  import('@capacitor/app')
    .then(({ App }) => App.addListener('backButton', () => onBack?.()))
    .catch(() => {});
}

export async function exitNativeApp() {
  if (!isNativeApp()) return;
  try {
    const { App } = await import('@capacitor/app');
    await App.exitApp();
  } catch {
    // Abaikan jika plugin tidak tersedia.
  }
}
