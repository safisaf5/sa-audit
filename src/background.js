// Le panneau fait tout le travail. Ici : ouvrir le panneau au clic sur l'icône.
const setup = () => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
