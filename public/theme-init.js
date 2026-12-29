(function () {
  try {
    if (localStorage.getItem('evernew_ev_theme_v1') === 'dark') {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
