// DOM elements
const siteInput = document.getElementById('siteInput');
const addBtn = document.getElementById('addBtn');
const siteList = document.getElementById('siteList');
const emptyMessage = document.getElementById('emptyMessage');
const redirectInput = document.getElementById('redirectInput');

// Load and display blocked sites and redirect URL
async function loadSites() {
  const result = await chrome.storage.local.get(['blockedSites', 'redirectUrl']);
  const sites = result.blockedSites || [];
  const redirectUrl = result.redirectUrl || 'https://www.markanson.com';
  
  redirectInput.value = redirectUrl;
  displaySites(sites);
}

// Save redirect URL and update rules
async function saveRedirectUrl() {
  let redirectUrl = redirectInput.value.trim();
  
  // Basic validation
  if (!redirectUrl) {
    showError('Please enter a redirect URL');
    return;
  }
  
  // Add protocol if missing
  if (!redirectUrl.match(/^https?:\/\//)) {
    redirectUrl = 'https://' + redirectUrl;
  }
  
  // Validate URL format
  try {
    new URL(redirectUrl);
  } catch (e) {
    showError('Please enter a valid URL');
    return;
  }
  
  await chrome.storage.local.set({ redirectUrl: redirectUrl });
  
  // Update rules with new redirect URL
  const result = await chrome.storage.local.get(['blockedSites']);
  const sites = result.blockedSites || [];
  if (sites.length > 0) {
    chrome.runtime.sendMessage({ action: 'updateRules', sites: sites });
  }
  
  hideError();
}

// Display sites in the list
function displaySites(sites) {
  siteList.innerHTML = '';
  
  if (sites.length === 0) {
    emptyMessage.classList.remove('hidden');
    return;
  }
  
  emptyMessage.classList.add('hidden');
  
  sites.forEach((site, index) => {
    const li = document.createElement('li');
    li.className = 'site-item';
    
    const siteName = document.createElement('span');
    siteName.className = 'site-name';
    siteName.textContent = site;
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn btn-delete';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => deleteSite(index));
    
    li.appendChild(siteName);
    li.appendChild(deleteBtn);
    siteList.appendChild(li);
  });
}

// Add a new site to the block list
async function addSite() {
  let site = siteInput.value.trim().toLowerCase();
  
  // Basic validation
  if (!site) {
    showError('Please enter a domain');
    return;
  }
  
  // Remove protocol if present
  site = site.replace(/^https?:\/\//, '');
  // Remove www. if present
  site = site.replace(/^www\./, '');
  // Remove trailing slash
  site = site.replace(/\/$/, '');
  
  // Validate domain format
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,}$/i.test(site)) {
    showError('Please enter a valid domain (e.g., facebook.com)');
    return;
  }
  
  const result = await chrome.storage.local.get(['blockedSites']);
  const sites = result.blockedSites || [];
  
  // Check if site already exists
  if (sites.includes(site)) {
    showError('This site is already in your block list');
    return;
  }
  
  sites.push(site);
  await chrome.storage.local.set({ blockedSites: sites });
  
  // Notify background script to update rules
  chrome.runtime.sendMessage({ action: 'updateRules', sites: sites });
  
  siteInput.value = '';
  displaySites(sites);
  hideError();
}

// Delete a site from the block list
async function deleteSite(index) {
  const result = await chrome.storage.local.get(['blockedSites']);
  const sites = result.blockedSites || [];
  
  sites.splice(index, 1);
  await chrome.storage.local.set({ blockedSites: sites });
  
  // Notify background script to update rules
  chrome.runtime.sendMessage({ action: 'updateRules', sites: sites });
  
  displaySites(sites);
}

// Show error message
function showError(message) {
  let errorDiv = document.querySelector('.error-message');
  if (!errorDiv) {
    errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    addBtn.parentElement.appendChild(errorDiv);
  }
  errorDiv.textContent = message;
  errorDiv.classList.add('show');
  
  setTimeout(hideError, 3000);
}

// Hide error message
function hideError() {
  const errorDiv = document.querySelector('.error-message');
  if (errorDiv) {
    errorDiv.classList.remove('show');
  }
}

// Event listeners
addBtn.addEventListener('click', addSite);
siteInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    addSite();
  }
});

redirectInput.addEventListener('blur', saveRedirectUrl);
redirectInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    saveRedirectUrl();
  }
});

// Load sites on popup open
loadSites();

