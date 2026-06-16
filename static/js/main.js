// State Management
let releaseNotes = [];
let activeFilter = 'all';
let searchQuery = '';

// Selected item for tweeting
let selectedNote = {
    date: '',
    type: '',
    body: '',
    link: ''
};

// DOM Elements
const btnRefresh = document.getElementById('btn-refresh');
const refreshIcon = document.getElementById('refresh-icon');
const lastUpdatedEl = document.getElementById('last-updated');
const searchInput = document.getElementById('search-input');
const btnClearSearch = document.getElementById('btn-clear-search');
const filterPills = document.getElementById('filter-pills');
const notesList = document.getElementById('notes-list');
const statusAlert = document.getElementById('status-alert');
const statusMessage = document.getElementById('status-message');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnCancelTweet = document.getElementById('btn-cancel-tweet');
const btnPostTweet = document.getElementById('btn-post-tweet');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const tweetNoteDate = document.getElementById('tweet-note-date');
const tweetNoteType = document.getElementById('tweet-note-type');
const tweetNoteSnippet = document.getElementById('tweet-note-snippet');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh Button
    btnRefresh.addEventListener('click', fetchReleaseNotes);

    // Search Input
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        btnClearSearch.style.display = searchQuery ? 'block' : 'none';
        renderNotes();
    });

    // Clear Search Button
    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        btnClearSearch.style.display = 'none';
        searchInput.focus();
        renderNotes();
    });

    // Filter Pills
    filterPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;

        // Switch active class
        document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');

        activeFilter = pill.getAttribute('data-type');
        renderNotes();
    });

    // Twitter Modal Actions
    btnCloseModal.addEventListener('click', hideTweetModal);
    btnCancelTweet.addEventListener('click', hideTweetModal);
    
    // Close modal on overlay click
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            hideTweetModal();
        }
    });

    // Share / Post Tweet to Twitter
    btnPostTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > 280) return;
        
        const twitterUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        hideTweetModal();
    });

    // Textarea character count listener
    tweetTextarea.addEventListener('input', updateCharCounter);
}

// Show Status Alert
function showStatus(message, isError = false) {
    statusMessage.textContent = message;
    statusAlert.className = `status-alert ${isError ? 'error' : ''}`;
}

// Hide Status Alert
function hideStatus() {
    statusAlert.className = 'status-alert hide';
}

// Fetch Release Notes from backend
async function fetchReleaseNotes() {
    try {
        setLoadingState(true);
        showStatus('Fetching latest BigQuery release notes...');
        
        const response = await fetch('/api/release-notes');
        const result = await response.json();
        
        if (result.success) {
            releaseNotes = result.data;
            const now = new Date();
            lastUpdatedEl.textContent = `Last updated: ${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
            hideStatus();
        } else {
            console.error('Error fetching data:', result.error);
            showStatus(`Failed to load release notes: ${result.error}`, true);
        }
    } catch (error) {
        console.error('Network error:', error);
        showStatus('Failed to connect to the server. Please try again.', true);
    } finally {
        setLoadingState(false);
        renderNotes();
    }
}

// Set UI Loading State
function setLoadingState(isLoading) {
    if (isLoading) {
        btnRefresh.classList.add('loading');
        btnRefresh.disabled = true;
        
        // Show Skeletons if no existing notes
        if (releaseNotes.length === 0) {
            notesList.innerHTML = `
                <div class="skeleton-card">
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-item">
                        <div class="skeleton-line tag"></div>
                        <div class="skeleton-line text"></div>
                        <div class="skeleton-line text short"></div>
                    </div>
                </div>
                <div class="skeleton-card">
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-item">
                        <div class="skeleton-line tag"></div>
                        <div class="skeleton-line text"></div>
                    </div>
                </div>
            `;
        }
    } else {
        btnRefresh.classList.remove('loading');
        btnRefresh.disabled = false;
    }
}

// Helper: Strip HTML tags
function stripHtml(htmlString) {
    const div = document.createElement('div');
    div.innerHTML = htmlString;
    // Get text content, replacing tags with spaces
    let text = div.textContent || div.innerText || '';
    // Replace multiple spaces and newlines
    return text.replace(/\s+/g, ' ').trim();
}

// Helper: Format Date String
function formatDate(dateStr) {
    // BigQuery feeds dates like "June 15, 2026"
    return dateStr;
}

// Helper: Determine CSS Class for Item Types
function getTypeClass(type) {
    const t = type.toLowerCase();
    if (t.includes('feature')) return 'type-feature';
    if (t.includes('issue')) return 'type-issue';
    if (t.includes('deprecation') || t.includes('deprecated')) return 'type-deprecation';
    return 'type-general';
}

// Render Release Notes
function renderNotes() {
    if (!releaseNotes || releaseNotes.length === 0) {
        if (!btnRefresh.classList.contains('loading')) {
            renderEmptyState("No release notes found.", "Check your internet connection and refresh.");
        }
        updateStats();
        return;
    }

    let htmlContent = '';
    let renderedCount = 0;

    // We keep track of stats based on the complete dataset
    updateStats();

    // Iterate through date groups
    releaseNotes.forEach((group, groupIndex) => {
        // Filter items in this group
        const filteredItems = group.items.filter(item => {
            // Type Filter
            const itemTypeNormalized = item.type.toLowerCase();
            if (activeFilter !== 'all') {
                if (activeFilter === 'feature' && !itemTypeNormalized.includes('feature')) return false;
                if (activeFilter === 'issue' && !itemTypeNormalized.includes('issue')) return false;
                if (activeFilter === 'deprecation' && !(itemTypeNormalized.includes('deprecation') || itemTypeNormalized.includes('deprecated'))) return false;
                if (activeFilter === 'general' && (itemTypeNormalized.includes('feature') || itemTypeNormalized.includes('issue') || itemTypeNormalized.includes('deprecation') || itemTypeNormalized.includes('deprecated'))) return false;
            }

            // Search Query Filter
            if (searchQuery) {
                const typeMatch = item.type.toLowerCase().includes(searchQuery);
                const bodyText = stripHtml(item.body).toLowerCase();
                const bodyMatch = bodyText.includes(searchQuery);
                return typeMatch || bodyMatch;
            }

            return true;
        });

        // If this date has matching items, render it
        if (filteredItems.length > 0) {
            renderedCount += filteredItems.length;
            
            htmlContent += `
                <section class="date-group" style="animation-delay: ${groupIndex * 0.05}s">
                    <div class="date-header">
                        <h2 class="date-title">${formatDate(group.date)}</h2>
                        <div class="date-line"></div>
                    </div>
                    <div class="date-notes-list">
            `;

            filteredItems.forEach(item => {
                const typeClass = getTypeClass(item.type);
                const strippedText = stripHtml(item.body);
                
                // Highlight search match if search is active
                let displayBody = item.body;
                if (searchQuery) {
                    displayBody = highlightSearchText(displayBody, searchQuery);
                }

                htmlContent += `
                    <div class="note-item glass ${typeClass}">
                        <div class="note-header">
                            <span class="note-type-badge">${item.type}</span>
                            <button class="btn-tweet-action" onclick="openTweetModal('${group.date}', '${item.type}', ${JSON.stringify(strippedText).replace(/"/g, '&quot;')}, '${group.link}')" aria-label="Tweet this update">
                                <svg viewBox="0 0 24 24">
                                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                                </svg>
                                <span>Tweet</span>
                            </button>
                        </div>
                        <div class="note-body">
                            ${displayBody}
                        </div>
                    </div>
                `;
            });

            htmlContent += `
                    </div>
                </section>
            `;
        }
    });

    if (renderedCount === 0) {
        renderEmptyState(
            "No matching release notes.",
            "Try clearing your search query or selecting a different filter pill."
        );
    } else {
        notesList.innerHTML = htmlContent;
    }
}

// Highlight Search Query Match in HTML
function highlightSearchText(htmlText, query) {
    if (!query) return htmlText;
    
    // We want to avoid replacing HTML tags and attributes (e.g., href="...")
    // A robust way is to parse nodes, but a regex that skips tags is a fast alternative:
    // This regex matches query string, but only if it is outside HTML tags.
    try {
        const escapedQuery = query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        // Match occurrences that are not part of tags
        const regex = new RegExp(`(?![^<]*>)(${escapedQuery})`, 'gi');
        return htmlText.replace(regex, '<mark class="highlight">$1</mark>');
    } catch (e) {
        return htmlText;
    }
}

// Render Empty View
function renderEmptyState(title, subtitle) {
    notesList.innerHTML = `
        <div class="empty-view glass">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <h3>${title}</h3>
            <p>${subtitle}</p>
        </div>
    `;
}

// Update Counters in filter pills
function updateStats() {
    let counts = {
        all: 0,
        feature: 0,
        issue: 0,
        deprecation: 0,
        general: 0
    };

    releaseNotes.forEach(group => {
        group.items.forEach(item => {
            counts.all++;
            const t = item.type.toLowerCase();
            if (t.includes('feature')) {
                counts.feature++;
            } else if (t.includes('issue')) {
                counts.issue++;
            } else if (t.includes('deprecation') || t.includes('deprecated')) {
                counts.deprecation++;
            } else {
                counts.general++;
            }
        });
    });

    // Update UI elements
    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-feature').textContent = counts.feature;
    document.getElementById('count-issue').textContent = counts.issue;
    document.getElementById('count-deprecation').textContent = counts.deprecation;
    document.getElementById('count-general').textContent = counts.general;
}

// Open Tweet Modal
window.openTweetModal = function(date, type, bodyText, link) {
    selectedNote = { date, type, body: bodyText, link };

    // Format badge type
    tweetNoteDate.textContent = date;
    tweetNoteType.textContent = type;
    tweetNoteType.className = `badge ${getTypeClass(type).replace('type-', 'badge-')}`;
    
    // Set preview snippet
    tweetNoteSnippet.textContent = bodyText;

    // Compose Draft Tweet
    // We want the tweet to be snappy, professional, and well within standard bounds.
    // X handles URLs as 23 characters.
    // Header format: "BigQuery Update ([Date]) | [Type]:"
    // Footer format: "\n\nRead more: [Link]\n#BigQuery #GoogleCloud"
    const header = `BigQuery Update (${date}) | ${type}:\n\n`;
    const footer = `\n\nRead more: ${link}\n#BigQuery #GoogleCloud`;
    
    // Calculate character allowance
    // Total: 280. Link is counted as 23.
    // Footer length with 23 instead of actual link length:
    const footerLengthForX = `\n\nRead more: `.length + 23 + `\n#BigQuery #GoogleCloud`.length;
    const headerLength = header.length;
    
    const availableChars = 280 - headerLength - footerLengthForX;
    
    let draftBody = bodyText;
    if (draftBody.length > availableChars) {
        draftBody = draftBody.substring(0, availableChars - 4) + '...';
    }

    const defaultDraftText = `${header}${draftBody}${footer}`;
    
    tweetTextarea.value = defaultDraftText;
    updateCharCounter();

    // Show Modal
    tweetModal.classList.remove('hide');
    // Lock body scrolling
    document.body.style.overflow = 'hidden';
    
    // Focus textarea
    setTimeout(() => tweetTextarea.focus(), 100);
};

// Hide Tweet Modal
function hideTweetModal() {
    tweetModal.classList.add('hide');
    document.body.style.overflow = '';
}

// Character Counter Logic
function updateCharCounter() {
    const text = tweetTextarea.value;
    
    // Twitter character count counts URLs as 23 chars. Let's do a basic url-accounting count
    // Find URL matches in text
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    
    let textLengthWithoutUrls = text;
    urls.forEach(url => {
        textLengthWithoutUrls = textLengthWithoutUrls.replace(url, '');
    });
    
    // Total count for Twitter: remaining text length + 23 for each URL
    const totalCount = textLengthWithoutUrls.length + (urls.length * 23);
    const charsLeft = 280 - totalCount;

    charCounter.textContent = charsLeft;

    // Color feedback classes
    charCounter.className = 'char-counter';
    if (charsLeft <= 0) {
        charCounter.classList.add('danger');
        btnPostTweet.disabled = true;
    } else if (charsLeft <= 30) {
        charCounter.classList.add('warning');
        btnPostTweet.disabled = false;
    } else {
        btnPostTweet.disabled = false;
    }
}
