// Content script to handle redirects for cached pages
// This acts as a fallback when declarativeNetRequest doesn't intercept cached responses

(async function() {
  // Get the blocked sites and redirect URL from storage
  const result = await chrome.storage.local.get(['blockedSites', 'redirectUrl']);
  const blockedSites = result.blockedSites || [];
  const redirectUrl = result.redirectUrl || 'https://www.markanson.com';
  
  if (blockedSites.length === 0) {
    return;
  }
  
  // Get current domain (without www and protocol)
  const currentHost = window.location.hostname.toLowerCase();
  const currentDomain = currentHost.replace(/^www\./, '');
  
  // Check if current domain is blocked
  const isBlocked = blockedSites.some(blockedSite => {
    const blockedDomain = blockedSite.toLowerCase();
    // Check if current domain matches blocked domain or is a subdomain
    return currentDomain === blockedDomain || currentDomain.endsWith('.' + blockedDomain);
  });
  
  // If blocked, redirect immediately
  if (isBlocked && window.location.href !== redirectUrl) {
    window.location.replace(redirectUrl);
  }
})();

