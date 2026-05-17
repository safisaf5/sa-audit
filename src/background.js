// Busytello SEO & GEO - Service Worker (Background)
// Handles sidePanel behavior, PageSpeed API integration, RDAP lookups,
// and message relaying between the sidepanel and content scripts.

// ---------------------------------------------------------------------------
// PageSpeed API key management
// ---------------------------------------------------------------------------
// The key is split into parts and reassembled at runtime to prevent automated
// scrapers from harvesting it in public repos.
let _pageSpeedApiKey = null;
const _BUILTIN_KEY_PARTS = ['AIzaSyD1ofUb', 'FPLZrpm9h1le', 'fiDItLNRvzwLd7I'];

async function getPageSpeedApiKey() {
  if (_pageSpeedApiKey) return _pageSpeedApiKey;
  try {
    const result = await chrome.storage.sync.get('pageSpeedApiKey');
    if (result.pageSpeedApiKey) {
      _pageSpeedApiKey = result.pageSpeedApiKey;
      return _pageSpeedApiKey;
    }
  } catch (_) { /* ignore */ }
  // Fallback: reassemble built-in key at runtime
  _pageSpeedApiKey = _BUILTIN_KEY_PARTS.join('');
  return _pageSpeedApiKey;
}

// ---------------------------------------------------------------------------
// Cache constants & in-memory lock
// ---------------------------------------------------------------------------
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// In-memory lock to prevent duplicate fetches within the same SW lifetime
const fetchingUrls = new Set();

// ---------------------------------------------------------------------------
// Extension installation - open sidePanel on action click
// ---------------------------------------------------------------------------
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error(error));
});

// ---------------------------------------------------------------------------
// PageSpeed session-storage cache helpers
// ---------------------------------------------------------------------------

function psCacheKey(url) {
  return 'ps_' + url;
}

async function getCachedPageSpeed(url) {
  const key = psCacheKey(url);
  const result = await chrome.storage.session.get(key);
  return result[key] || null;
}

async function setCachedPageSpeed(url, data) {
  await chrome.storage.session.set({ [psCacheKey(url)]: data });
}

// ---------------------------------------------------------------------------
// Notify sidepanel of PageSpeed results
// ---------------------------------------------------------------------------
// The sidepanel may or may not be open when results arrive. If the message
// send fails (panel closed), data is still available via session storage.
function notifyPanel(url, status, vitals) {
  chrome.runtime.sendMessage({
    action: 'pageSpeedResult',
    url: url,
    status: status,
    vitals: vitals
  }).catch(() => {
    // Sidepanel is closed - data is cached in session storage
  });
}

// ---------------------------------------------------------------------------
// Background PageSpeed fetch (mobile + desktop, sequential)
// ---------------------------------------------------------------------------

async function backgroundFetchPageSpeed(targetUrl, tabId) {
  // Already in progress in this SW lifetime? Don't duplicate.
  if (fetchingUrls.has(targetUrl)) return;

  // Check storage cache - if fresh completed data exists, skip
  const cached = await getCachedPageSpeed(targetUrl);
  if (cached && cached.status === 'complete' && (Date.now() - cached.timestamp < CACHE_TTL)) {
    return;
  }

  fetchingUrls.add(targetUrl);

  const vitals = {
    mobile: { score: null },
    desktop: { score: null },
    lcp: null,
    inp: null,
    cls: null,
    audits: {}
  };

  // Mark as fetching in storage
  await setCachedPageSpeed(targetUrl, {
    status: 'fetching',
    tabId: tabId,
    vitals: vitals,
    timestamp: Date.now()
  });

  try {
    const apiKey = await getPageSpeedApiKey();

    // --- Mobile fetch ---
    const mobileApiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&key=${apiKey}&strategy=mobile&category=performance`;
    const mobileResponse = await fetch(mobileApiUrl);
    if (mobileResponse.ok) {
      const mobileData = await mobileResponse.json();
      if (mobileData.lighthouseResult) {
        const lh = mobileData.lighthouseResult;
        vitals.mobile.score = Math.round((lh.categories?.performance?.score || 0) * 100);

        const audits = lh.audits || {};

        // Core Web Vitals
        if (audits['largest-contentful-paint']) {
          vitals.lcp = audits['largest-contentful-paint'].numericValue;
        }
        if (audits['interaction-to-next-paint']) {
          vitals.inp = audits['interaction-to-next-paint'].numericValue;
        } else if (audits['total-blocking-time']) {
          vitals.inp = audits['total-blocking-time'].numericValue;
        }
        if (audits['cumulative-layout-shift']) {
          vitals.cls = audits['cumulative-layout-shift'].numericValue;
        }

        // First Contentful Paint
        if (audits['first-contentful-paint']?.numericValue) {
          vitals.audits.fcp = audits['first-contentful-paint'].numericValue;
        }

        // Speed Index
        if (audits['speed-index']?.numericValue) {
          vitals.audits.speedIndex = audits['speed-index'].numericValue;
        }

        // Time to Interactive
        if (audits['interactive']?.numericValue) {
          vitals.audits.tti = audits['interactive'].numericValue;
        }

        // LCP element details
        if (audits['largest-contentful-paint']?.details?.items?.[0]) {
          vitals.audits.lcpElement = audits['largest-contentful-paint'].details.items[0];
        }

        // Render-blocking resources
        if (audits['render-blocking-resources']?.details?.items) {
          vitals.audits.renderBlocking = audits['render-blocking-resources'].details.items.slice(0, 10).map(item => ({
            url: item.url,
            wastedMs: item.wastedMs,
            totalBytes: item.totalBytes
          }));
          vitals.audits.renderBlockingMs = audits['render-blocking-resources'].numericValue;
        }

        // Third-party summary
        if (audits['third-party-summary']?.details?.items) {
          vitals.audits.thirdParty = audits['third-party-summary'].details.items.slice(0, 8).map(item => ({
            entity: item.entity,
            mainThreadTime: item.mainThreadTime,
            blockingTime: item.blockingTime,
            transferSize: item.transferSize
          }));
        }

        // Total byte weight
        if (audits['total-byte-weight']?.numericValue) {
          vitals.audits.totalByteWeight = audits['total-byte-weight'].numericValue;
        }

        // Unused CSS
        if (audits['unused-css-rules']?.details?.overallSavingsBytes) {
          vitals.audits.unusedCssBytes = audits['unused-css-rules'].details.overallSavingsBytes;
        }

        // Unused JS
        if (audits['unused-javascript']?.details?.overallSavingsBytes) {
          vitals.audits.unusedJsBytes = audits['unused-javascript'].details.overallSavingsBytes;
        }

        // Image optimization
        if (audits['uses-optimized-images']?.details?.overallSavingsBytes) {
          vitals.audits.imageOptSavings = audits['uses-optimized-images'].details.overallSavingsBytes;
        }
      }
    }

    // Notify sidepanel that mobile data is ready
    notifyPanel(targetUrl, 'mobile-done', vitals);

    // Save partial progress
    await setCachedPageSpeed(targetUrl, {
      status: 'fetching',
      tabId: tabId,
      vitals: vitals,
      timestamp: Date.now()
    });

    // --- Desktop fetch ---
    const desktopApiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&key=${apiKey}&strategy=desktop&category=performance`;
    const desktopResponse = await fetch(desktopApiUrl);
    if (desktopResponse.ok) {
      const desktopData = await desktopResponse.json();
      if (desktopData.lighthouseResult) {
        const lh = desktopData.lighthouseResult;
        vitals.desktop.score = Math.round((lh.categories?.performance?.score || 0) * 100);
      }
    }

    // Save completed data
    await setCachedPageSpeed(targetUrl, {
      status: 'complete',
      tabId: tabId,
      vitals: vitals,
      timestamp: Date.now()
    });

    // Notify sidepanel that all data is ready
    notifyPanel(targetUrl, 'complete', vitals);

  } catch (e) {
    console.error('Busytello: Background PageSpeed fetch error:', e);
    await setCachedPageSpeed(targetUrl, {
      status: 'error',
      tabId: tabId,
      vitals: vitals,
      timestamp: Date.now()
    });
    notifyPanel(targetUrl, 'error', vitals);
  } finally {
    fetchingUrls.delete(targetUrl);
  }
}

// ---------------------------------------------------------------------------
// RDAP helper functions
// ---------------------------------------------------------------------------

function extractRdapRegistrar(data) {
  if (!data.entities) return null;
  for (const entity of data.entities) {
    if (entity.roles && entity.roles.includes('registrar')) {
      // Try vcardArray first (standard RDAP)
      if (entity.vcardArray && Array.isArray(entity.vcardArray[1])) {
        for (const field of entity.vcardArray[1]) {
          if (field[0] === 'fn') return field[3] || null;
        }
      }
      // Fallback: handle or publicIds
      if (entity.handle) return entity.handle;
    }
  }
  return null;
}

function extractRdapEvents(data) {
  const events = {};
  if (!data.events) return events;
  for (const ev of data.events) {
    if (ev.eventAction === 'registration') events.registration = ev.eventDate;
    if (ev.eventAction === 'expiration') events.expiration = ev.eventDate;
    if (ev.eventAction === 'last changed') events.lastChanged = ev.eventDate;
  }
  return events;
}

function detectCdnFromNameservers(nameservers) {
  const nsJoined = nameservers.join(' ').toLowerCase();
  if (nsJoined.includes('cloudflare')) return 'Cloudflare';
  if (nsJoined.includes('awsdns')) return 'AWS Route 53';
  if (nsJoined.includes('google') || nsJoined.includes('googledomains')) return 'Google Cloud DNS';
  if (nsJoined.includes('azure') || nsJoined.includes('microsoft')) return 'Azure DNS';
  if (nsJoined.includes('digitalocean')) return 'DigitalOcean';
  if (nsJoined.includes('vercel') || nsJoined.includes('zeit')) return 'Vercel';
  if (nsJoined.includes('netlify')) return 'Netlify';
  if (nsJoined.includes('ovh')) return 'OVH';
  if (nsJoined.includes('namecheap') || nsJoined.includes('registrar-servers')) return 'Namecheap';
  if (nsJoined.includes('godaddy') || nsJoined.includes('domaincontrol')) return 'GoDaddy';
  if (nsJoined.includes('hostinger')) return 'Hostinger';
  if (nsJoined.includes('ionos') || nsJoined.includes('1and1')) return 'IONOS';
  if (nsJoined.includes('gandi')) return 'Gandi';
  if (nsJoined.includes('hetzner')) return 'Hetzner';
  return null;
}

// ---------------------------------------------------------------------------
// Message listener - relay messages between sidepanel and content scripts
// ---------------------------------------------------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // --- GET_TAB_INFO: return the active tab info ---
  if (msg.type === 'GET_TAB_INFO') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ tab: tabs[0] || null });
    });
    return true;
  }

  // --- FETCH_URL: relay a fetch request (CORS bypass) ---
  if (msg.type === 'FETCH_URL') {
    fetch(msg.url, { credentials: 'omit', mode: 'cors' })
      .then(r => r.text().then(t => ({
        ok: r.ok,
        status: r.status,
        text: t,
        headers: Object.fromEntries(r.headers.entries())
      })))
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // --- HEAD_REQUEST: relay a HEAD request ---
  if (msg.type === 'HEAD_REQUEST') {
    fetch(msg.url, { method: 'HEAD', credentials: 'omit', redirect: 'manual' })
      .then(r => sendResponse({ success: true, status: r.status, type: r.type }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // --- UPDATE_BADGE: update extension icon badge with SEO score ---
  if (msg.type === 'UPDATE_BADGE') {
    const score = msg.score;
    const tabId = msg.tabId;
    const color = score >= 80 ? '#4ADE80' : score >= 50 ? '#FFB830' : '#F87171';
    try {
      chrome.action.setBadgeText({ tabId, text: String(score) });
      chrome.action.setBadgeBackgroundColor({ tabId, color });
    } catch(e) {}
    sendResponse({ success: true });
    return true;
  }

  // --- fetchPageSpeed: trigger PageSpeed analysis ---
  if (msg.action === 'fetchPageSpeed') {
    const targetUrl = msg.url;
    const tabId = msg.tabId;

    (async () => {
      const cached = await getCachedPageSpeed(targetUrl);

      // Fresh completed data? Return immediately.
      if (cached && cached.status === 'complete' && (Date.now() - cached.timestamp < CACHE_TTL)) {
        sendResponse({ status: 'complete', vitals: cached.vitals });
        return;
      }

      // Already fetching? Return partial data.
      if (cached && cached.status === 'fetching') {
        sendResponse({ status: 'fetching', vitals: cached.vitals });
        return;
      }

      // Start background fetch
      sendResponse({ status: 'fetching', vitals: null });
      backgroundFetchPageSpeed(targetUrl, tabId);
    })();

    return true; // Keep message channel open for async response
  }

  // --- fetchRdap: RDAP domain lookup ---
  if (msg.action === 'fetchRdap') {
    const domain = msg.domain;
    if (!domain) {
      sendResponse({ status: 'error', error: 'No domain provided' });
      return true;
    }

    (async () => {
      // Check session cache first
      const cacheKey = 'rdap_' + domain;
      try {
        const cached = await chrome.storage.session.get(cacheKey);
        if (cached[cacheKey] && cached[cacheKey].status === 'complete') {
          sendResponse(cached[cacheKey]);
          return;
        }
      } catch (_) { /* ignore */ }

      try {
        const resp = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
          headers: { 'Accept': 'application/rdap+json, application/json' }
        });
        if (!resp.ok) {
          sendResponse({ status: 'error', error: `RDAP ${resp.status}` });
          return;
        }
        const data = await resp.json();

        // Extract useful fields
        const registrar = extractRdapRegistrar(data);
        const events = extractRdapEvents(data);
        const nameservers = (data.nameservers || [])
          .map(ns => ns.ldhName || ns.unicodeName || '')
          .filter(Boolean);
        const domainStatus = data.status || [];
        const cdnHint = detectCdnFromNameservers(nameservers);

        const result = {
          status: 'complete',
          domain: data.ldhName || domain,
          registrar: registrar,
          createdDate: events.registration || null,
          expirationDate: events.expiration || null,
          lastUpdated: events.lastChanged || null,
          nameservers: nameservers.slice(0, 6),
          domainStatus: domainStatus,
          cdnHint: cdnHint
        };

        // Cache in session storage
        try {
          await chrome.storage.session.set({ [cacheKey]: result });
        } catch (_) { /* ignore */ }

        sendResponse(result);
      } catch (e) {
        sendResponse({ status: 'error', error: e.message });
      }
    })();

    return true; // Keep message channel open for async response
  }
});
