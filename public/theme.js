// Applies the chosen theme before the first paint, so that no other one flashes. A file of its own,
// because the security policy of the page refuses a script that stands in it.
try {
  const theme = localStorage.getItem("theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {
  // Storage is blocked: the theme of the system stays.
}
