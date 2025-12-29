// Track initialization to prevent race conditions
let isInitializing = false;

// Initialize blocked sites from storage or default rules
async function initializeRules() {
  // Prevent multiple simultaneous initializations
  if (isInitializing) {
    return;
  }
  
  isInitializing = true;
  try {
    const result = await chrome.storage.local.get(['blockedSites', 'redirectUrl']);
    let sites = result.blockedSites;
    let redirectUrl = result.redirectUrl;
    
    // If no redirect URL in storage, initialize with default
    if (!redirectUrl) {
      redirectUrl = 'https://www.markanson.com';
      await chrome.storage.local.set({ redirectUrl: redirectUrl });
    }
    
    // If no sites in storage, initialize with default sites
    if (!sites || sites.length === 0) {
      sites = ['facebook.com', 'youtube.com'];
      await chrome.storage.local.set({ blockedSites: sites });
    }
    
    await updateRules(sites);
  } catch (error) {
    console.error('Error initializing rules:', error);
  } finally {
    isInitializing = false;
  }
}

// Update declarativeNetRequest rules
async function updateRules(sites) {
  try {
    // Get redirect URL from storage
    const result = await chrome.storage.local.get(['redirectUrl']);
    const redirectUrl = result.redirectUrl || 'https://www.markanson.com';
    
    // Remove all existing dynamic rules
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const ruleIds = existingRules.map(rule => rule.id);
    if (ruleIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ruleIds
      });
    }
    
    // Create comprehensive rules for each blocked site
    // Use IDs starting from 1000 to avoid conflicts with any static rules
    // Create multiple rules with different patterns to ensure all cases are caught
    const allRules = [];
    let ruleId = 1000;
    
    sites.forEach((site) => {
      // Rule 1: Match domain and all subdomains with trailing slash (||domain.com/)
      allRules.push({
        id: ruleId++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            url: redirectUrl
          }
        },
        condition: {
          urlFilter: `||${site}/`,
          resourceTypes: ['main_frame']
        }
      });
      
      // Rule 2: Match domain and all subdomains without trailing slash (||domain.com)
      // This catches cases where the URL doesn't have a trailing slash
      allRules.push({
        id: ruleId++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            url: redirectUrl
          }
        },
        condition: {
          urlFilter: `||${site}`,
          resourceTypes: ['main_frame']
        }
      });
      
      // Rule 3: Use requestDomains as a fallback (matches domain and subdomains)
      allRules.push({
        id: ruleId++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            url: redirectUrl
          }
        },
        condition: {
          requestDomains: [site],
          resourceTypes: ['main_frame']
        }
      });
    });
    
    // Add new rules
    if (allRules.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        addRules: allRules
      });
    }
    
    console.log(`Updated ${allRules.length} rules for ${sites.length} sites:`, sites);
    
    // Inject content script into any open tabs that match blocked sites
    // This ensures cached pages are also redirected
    await injectContentScripts(sites);
  } catch (error) {
    console.error('Error updating rules:', error);
    throw error;
  }
}

// Inject content script into tabs that match blocked sites
async function injectContentScripts(blockedSites) {
  try {
    const tabs = await chrome.tabs.query({});
    
    for (const tab of tabs) {
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
        continue;
      }
      
      try {
        const url = new URL(tab.url);
        const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
        
        const isBlocked = blockedSites.some(site => {
          const blockedDomain = site.toLowerCase();
          return hostname === blockedDomain || hostname.endsWith('.' + blockedDomain);
        });
        
        if (isBlocked) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js']
          });
        }
      } catch (e) {
        // Ignore errors for tabs we can't access
      }
    }
  } catch (error) {
    console.error('Error injecting content scripts:', error);
  }
}

// Listen for tab updates to inject content script on navigation
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && tab.url) {
    const result = await chrome.storage.local.get(['blockedSites']);
    const blockedSites = result.blockedSites || [];
    
    if (blockedSites.length === 0) {
      return;
    }
    
    try {
      const url = new URL(tab.url);
      const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
      
      const isBlocked = blockedSites.some(site => {
        const blockedDomain = site.toLowerCase();
        return hostname === blockedDomain || hostname.endsWith('.' + blockedDomain);
      });
      
      if (isBlocked) {
        await chrome.scripting.executeScript({
          target: { tabId: tabId },
          files: ['content.js']
        });
      }
    } catch (e) {
      // Ignore errors
    }
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'updateRules') {
    updateRules(message.sites).then(() => {
      sendResponse({ success: true });
    });
    return true; // Keep the message channel open for async response
  }
});

// Initialize rules when extension is installed or updated
chrome.runtime.onInstalled.addListener(() => {
  initializeRules();
});

// Also initialize on startup
chrome.runtime.onStartup.addListener(() => {
  initializeRules();
});

// Initialize immediately (for when service worker wakes up)
initializeRules();

