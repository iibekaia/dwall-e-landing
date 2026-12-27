// Runs before the page is drawn: opens the chosen language and theme without a flash.
(() => {
  const read = (key) => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  // Georgian is the site root. It hands over to the English page when that was the last choice, or for old "?lang=en" links.
  if (document.documentElement.lang === 'ka' && location.protocol.startsWith('http')) {
    const asked = new URLSearchParams(location.search).get('lang');
    if ((asked ?? read('dwall-e-landing-lang')) === 'en') location.replace(new URL('en/' + location.hash, new URL('.', location.href)));
  }
  window.applyTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#faf8fc' : '#14101b';
  };
  window.applyTheme(read('dwall-e-landing-theme') === 'light' ? 'light' : 'dark');
})();
