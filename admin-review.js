// Admin Review Page - JavaScript

let currentTab = 'pending';
let debates = { pending: [], approved: [], rejected: [] };

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupTabs();
    loadDebates();
});

function setupTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.dataset.tab;
            switchTab(tabName);
        });
    });
}

function switchTab(tabName) {
    currentTab = tabName;

    // Update tab buttons
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });

    // Update views
    document.querySelectorAll('.view-container').forEach(view => {
        view.style.display = 'none';
    });
    document.getElementById(`${tabName}-view`).style.display = 'block';
}

async function loadDebates() {
    try {
        const response = await fetch('http://localhost:3000/api/debates/review');
        const data = await response.json();

        if (data.success) {
            debates = data.debates;
            updateCounts();
            renderDebates('pending');
            renderDebates('approved');
            renderDebates('rejected');
        } else {
            showError('Kunne ikke laste debatter');
        }
    } catch (error) {
        console.error('Error loading debates:', error);
        showError('Nettverksfeil - sjekk at serveren kjører');
    }
}

function updateCounts() {
    document.getElementById('pending-count').textContent = debates.pending.length;
    document.getElementById('approved-count').textContent = debates.approved.length;
    document.getElementById('rejected-count').textContent = debates.rejected.length;
}

function renderDebates(tab) {
    const container = document.getElementById(`${tab}-view`);
    const debateList = debates[tab];

    if (debateList.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>${getEmptyMessage(tab)}</h3>
                <p>Ingen debatter å vise akkurat nå.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = debateList.map(debate => createDebateCard(debate, tab)).join('');

    // Setup action buttons
    setupActionButtons(tab);
}

function getEmptyMessage(tab) {
    switch (tab) {
        case 'pending': return 'Ingen debatter venter på godkjenning';
        case 'approved': return 'Ingen godkjente debatter ennå';
        case 'rejected': return 'Ingen avviste debatter';
        default: return 'Ingen debatter';
    }
}

function createDebateCard(debate, tab) {
    const confidenceClass = debate.confidence >= 0.85 ? 'confidence-high' :
                           debate.confidence >= 0.70 ? 'confidence-medium' : 'confidence-low';

    const confidenceLabel = debate.confidence >= 0.85 ? 'Høy tillit' :
                           debate.confidence >= 0.70 ? 'Medium tillit' : 'Lav tillit';

    const rejectionBadge = debate.rejection_reason ?
        `<span class="rejection-reason">${getRejectionReasonLabel(debate.rejection_reason)}</span>` : '';

    return `
        <div class="debate-card" data-debate-id="${debate.id}">
            <div class="debate-header">
                <div>
                    <h3 class="debate-title">${debate.title}${rejectionBadge}</h3>
                    <div class="debate-meta">
                        <span>📊 ${debate.article_count} artikler</span>
                        <span>📅 ${formatDate(debate.event_date)}</span>
                        <span class="confidence-badge ${confidenceClass}">${confidenceLabel} (${(debate.confidence * 100).toFixed(0)}%)</span>
                    </div>
                </div>
            </div>

            ${debate.description ? `
                <div style="margin: 16px 0; color: #6b7280; font-size: 14px; line-height: 1.6;">
                    ${debate.description}
                </div>
            ` : ''}

            <div class="event-context">
                <strong>Utløsende hendelse:</strong><br>
                ${debate.event_context}
            </div>

            <div class="articles-preview">
                <h4>Artikler i debatten:</h4>
                ${debate.articles.slice(0, 5).map(a => `
                    <div class="article-item">
                        <span class="article-source">${a.source}</span> •
                        <a href="${a.url}" target="_blank" style="color: #374151; text-decoration: none;">${a.title}</a>
                        ${a.published_at ? `<span style="color: #9ca3af; font-size: 13px;"> • ${formatDateTime(a.published_at)}</span>` : ''}
                    </div>
                `).join('')}
                ${debate.article_count > 5 ? `<div class="article-item" style="color: #9ca3af;">+ ${debate.article_count - 5} flere...</div>` : ''}
            </div>

            ${renderActions(debate, tab)}
        </div>
    `;
}

function renderActions(debate, tab) {
    if (tab === 'pending') {
        return `
            <div class="actions">
                <button class="btn btn-approve" data-action="approve" data-debate-id="${debate.id}">
                    ✓ Godkjenn
                </button>
                <button class="btn btn-simple-reject" data-action="simple-reject" data-debate-id="${debate.id}">
                    Bare avvis
                </button>
                <div style="position: relative;">
                    <button class="btn btn-reject" data-action="reject" data-debate-id="${debate.id}">
                        ✗ Avvis med grunn ▼
                    </button>
                    <div class="reject-dropdown" data-debate-id="${debate.id}">
                        <div class="reject-option" data-reason="no_trigger">Ingen konkret hendelse</div>
                        <div class="reject-option" data-reason="vague_theme">Vagt/generelt tema</div>
                        <div class="reject-option" data-reason="unrelated_articles">Urelaterte artikler</div>
                        <div class="reject-option" data-reason="duplicate">Duplikat</div>
                        <div class="reject-option" data-reason="other">Annet</div>
                    </div>
                </div>
            </div>
        `;
    } else if (tab === 'approved') {
        return `
            <div class="actions">
                <button class="btn btn-secondary" data-action="undo-approve" data-debate-id="${debate.id}">
                    ↩ Angre godkjenning
                </button>
            </div>
        `;
    } else if (tab === 'rejected') {
        return `
            <div class="actions">
                <button class="btn btn-secondary" data-action="undo-reject" data-debate-id="${debate.id}">
                    ↩ Angre avvisning
                </button>
            </div>
        `;
    }
    return '';
}

function setupActionButtons(tab) {
    const container = document.getElementById(`${tab}-view`);

    // Approve buttons
    container.querySelectorAll('[data-action="approve"]').forEach(btn => {
        btn.addEventListener('click', () => approveDebate(btn.dataset.debateId));
    });

    // Simple reject buttons (no reason, no training)
    container.querySelectorAll('[data-action="simple-reject"]').forEach(btn => {
        btn.addEventListener('click', () => simpleRejectDebate(btn.dataset.debateId));
    });

    // Reject buttons (show dropdown)
    container.querySelectorAll('[data-action="reject"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const dropdown = container.querySelector(`.reject-dropdown[data-debate-id="${btn.dataset.debateId}"]`);

            console.log('Reject button clicked, debate ID:', btn.dataset.debateId);
            console.log('Found dropdown:', dropdown);

            // Close all other dropdowns
            container.querySelectorAll('.reject-dropdown').forEach(d => d.classList.remove('show'));

            // Toggle this dropdown
            if (dropdown) {
                dropdown.classList.toggle('show');
                console.log('Dropdown shown:', dropdown.classList.contains('show'));
            } else {
                console.error('Dropdown not found for debate ID:', btn.dataset.debateId);
            }
        });
    });

    // Reject dropdown options
    container.querySelectorAll('.reject-option').forEach(option => {
        option.addEventListener('click', (e) => {
            const debateId = option.closest('.reject-dropdown').dataset.debateId;
            const reason = option.dataset.reason;
            rejectDebate(debateId, reason);
        });
    });

    // Undo buttons
    container.querySelectorAll('[data-action="undo-approve"]').forEach(btn => {
        btn.addEventListener('click', () => undoVerdict(btn.dataset.debateId));
    });
    container.querySelectorAll('[data-action="undo-reject"]').forEach(btn => {
        btn.addEventListener('click', () => undoVerdict(btn.dataset.debateId));
    });

    // Close dropdowns when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.btn-reject') && !e.target.closest('.reject-dropdown')) {
            container.querySelectorAll('.reject-dropdown').forEach(d => d.classList.remove('show'));
        }
    });
}

async function approveDebate(debateId) {
    try {
        const response = await fetch(`http://localhost:3000/api/debates/${debateId}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reviewedBy: 'admin' })
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Debatt godkjent! Rediger detaljer nå.', 'success');

            // Open editor modal to let user edit details
            debateEditorModal.open(debateId, async (updatedDebate) => {
                await loadDebates(); // Reload all after editing
                showNotification('Endringer lagret!', 'success');
            });
        } else {
            showError(data.message || 'Kunne ikke godkjenne');
        }
    } catch (error) {
        console.error('Error approving debate:', error);
        showError('Nettverksfeil');
    }
}

async function simpleRejectDebate(debateId) {
    try {
        // Archive the debate without setting a verdict (no training data)
        const response = await fetch(`http://localhost:3000/api/admin/debates/${debateId}/archive`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            await loadDebates();
            showNotification('Debatt arkivert (uten læring)', 'success');
        } else {
            showError(data.message || 'Kunne ikke arkivere');
        }
    } catch (error) {
        console.error('Error archiving debate:', error);
        showError('Nettverksfeil');
    }
}

async function rejectDebate(debateId, reason) {
    try {
        const response = await fetch(`http://localhost:3000/api/debates/${debateId}/reject`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                reason: reason,
                reviewedBy: 'admin'
            })
        });

        const data = await response.json();

        if (data.success) {
            await loadDebates();
            showNotification('Debatt avvist', 'success');
        } else {
            showError(data.message || 'Kunne ikke avvise');
        }
    } catch (error) {
        console.error('Error rejecting debate:', error);
        showError('Nettverksfeil');
    }
}

async function undoVerdict(debateId) {
    try {
        const response = await fetch(`http://localhost:3000/api/debates/${debateId}/undo-verdict`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        if (data.success) {
            await loadDebates();
            showNotification('Vurdering angret', 'success');
        } else {
            showError(data.message || 'Kunne ikke angre');
        }
    } catch (error) {
        console.error('Error undoing verdict:', error);
        showError('Nettverksfeil');
    }
}

function formatDate(dateStr) {
    if (!dateStr) return 'Ukjent dato';
    const date = new Date(dateStr);
    return date.toLocaleDateString('no-NO', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatDateTime(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('no-NO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function getRejectionReasonLabel(reason) {
    const labels = {
        'no_trigger': 'Ingen konkret hendelse',
        'vague_theme': 'Vagt tema',
        'unrelated_articles': 'Urelaterte artikler',
        'duplicate': 'Duplikat',
        'other': 'Annet'
    };
    return labels[reason] || reason;
}

function showNotification(message, type) {
    // Simple notification (you can enhance this)
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        background: ${type === 'success' ? '#10b981' : '#ef4444'};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        z-index: 1000;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3000);
}

function showError(message) {
    showNotification(message, 'error');
}
