// Debate Editor Modal Component
// Shared modal for editing debate details with Unsplash image search

class DebateEditorModal {
    constructor() {
        this.modal = null;
        this.debateId = null;
        this.onSaveCallback = null;
        this.init();
    }

    init() {
        // Create modal HTML and inject into body
        const modalHTML = `
            <div id="debate-editor-modal" class="modal-overlay" style="display: none;">
                <div class="modal-container">
                    <div class="modal-header">
                        <h2>Rediger debatt</h2>
                        <button class="modal-close" onclick="debateEditorModal.close()">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="debate-editor-form">
                            <div class="form-group">
                                <label for="debate-title">Tittel:</label>
                                <input type="text" id="debate-title" name="title" required>
                            </div>

                            <div class="form-group">
                                <label for="debate-description">Beskrivelse:</label>
                                <textarea id="debate-description" name="description" rows="3" required></textarea>
                            </div>

                            <div class="form-group">
                                <label for="debate-event-context">Utløsende hendelse:</label>
                                <textarea id="debate-event-context" name="event_context" rows="3"></textarea>
                            </div>

                            <div class="form-group">
                                <label for="debate-event-date">Hendelsesdato:</label>
                                <input type="date" id="debate-event-date" name="event_date">
                            </div>

                            <div class="form-section">
                                <h3>Bilde</h3>
                                <div id="current-image" style="display: none; margin-bottom: 16px;">
                                    <img id="current-image-preview" src="" alt="" style="max-width: 100%; max-height: 200px; border-radius: 8px;">
                                    <p id="current-image-credit" style="font-size: 13px; color: #6b7280; margin-top: 8px;"></p>
                                </div>

                                <div class="form-group">
                                    <label for="unsplash-search">🔍 Søk Unsplash:</label>
                                    <div style="display: flex; gap: 8px;">
                                        <input type="text" id="unsplash-search" placeholder="Søk etter bilder...">
                                        <button type="button" class="btn btn-secondary" onclick="debateEditorModal.searchUnsplash()">Søk</button>
                                    </div>
                                </div>

                                <div id="unsplash-results" class="image-grid" style="display: none;"></div>

                                <div class="form-group">
                                    <label for="image-url">Eller lim inn bilde-URL:</label>
                                    <input type="url" id="image-url" name="image_url" placeholder="https://...">
                                </div>

                                <input type="hidden" id="image-credit" name="image_credit">
                                <input type="hidden" id="image-alt" name="image_alt">
                            </div>

                            <div class="form-section">
                                <h3>Visningsinnstillinger</h3>
                                <div class="form-group checkbox-group">
                                    <label>
                                        <input type="checkbox" id="debate-pinned" name="pinned">
                                        Fest øverst
                                    </label>
                                </div>

                                <div class="form-group checkbox-group">
                                    <label>
                                        <input type="checkbox" id="debate-published" name="is_published">
                                        Publisert
                                    </label>
                                </div>

                                <div class="form-group">
                                    <label for="debate-order">Visningsrekkefølge:</label>
                                    <input type="number" id="debate-order" name="publish_order" min="0">
                                </div>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" onclick="debateEditorModal.close()">Avbryt</button>
                        <button type="button" class="btn btn-primary" onclick="debateEditorModal.save()">Lagre endringer</button>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHTML);
        this.modal = document.getElementById('debate-editor-modal');

        // Close on outside click
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.close();
            }
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal.style.display !== 'none') {
                this.close();
            }
        });
    }

    async open(debateId, onSave) {
        this.debateId = debateId;
        this.onSaveCallback = onSave;

        // Fetch debate data
        try {
            const response = await fetch(`http://localhost:3000/api/debates/${debateId}`);
            const data = await response.json();

            if (data.success && data.debate) {
                this.populateForm(data.debate);
                this.modal.style.display = 'flex';
            } else {
                alert('Kunne ikke laste debatt-data');
            }
        } catch (error) {
            console.error('Error loading debate:', error);
            alert('Nettverksfeil ved lasting av debatt');
        }
    }

    populateForm(debate) {
        document.getElementById('debate-title').value = debate.published_title || debate.title || '';
        document.getElementById('debate-description').value = debate.published_summary || debate.description || '';
        document.getElementById('debate-event-context').value = debate.event_context || '';
        document.getElementById('debate-event-date').value = debate.event_date || '';
        document.getElementById('debate-pinned').checked = debate.pinned === 1;
        document.getElementById('debate-published').checked = debate.is_published === 1;
        document.getElementById('debate-order').value = debate.publish_order || 0;
        document.getElementById('image-url').value = debate.image_url || '';
        document.getElementById('image-credit').value = debate.image_credit || '';
        document.getElementById('image-alt').value = debate.image_alt || '';

        // Show current image if exists
        if (debate.image_url) {
            document.getElementById('current-image').style.display = 'block';
            document.getElementById('current-image-preview').src = debate.image_url;
            document.getElementById('current-image-preview').alt = debate.image_alt || debate.title;
            document.getElementById('current-image-credit').textContent = debate.image_credit || '';
        } else {
            document.getElementById('current-image').style.display = 'none';
        }
    }

    async searchUnsplash() {
        const query = document.getElementById('unsplash-search').value.trim();
        if (!query) return;

        const resultsContainer = document.getElementById('unsplash-results');
        resultsContainer.innerHTML = '<p style="text-align: center; padding: 20px;">Søker...</p>';
        resultsContainer.style.display = 'grid';

        try {
            const response = await fetch(`http://localhost:3000/api/unsplash/search?q=${encodeURIComponent(query)}&per_page=12`);
            const data = await response.json();

            if (data.success && data.results.length > 0) {
                resultsContainer.innerHTML = data.results.map(img => `
                    <div class="image-result" onclick="debateEditorModal.selectImage('${img.urls.regular}', '${img.alt_description}', 'Photo from ${img.user.name}')">
                        <img src="${img.urls.small}" alt="${img.alt_description}">
                        <div class="image-overlay">Velg</div>
                    </div>
                `).join('');
            } else {
                resultsContainer.innerHTML = '<p style="text-align: center; padding: 20px;">Ingen resultater funnet</p>';
            }
        } catch (error) {
            console.error('Error searching Unsplash:', error);
            resultsContainer.innerHTML = '<p style="text-align: center; padding: 20px; color: #ef4444;">Feil ved søk</p>';
        }
    }

    selectImage(url, alt, credit) {
        document.getElementById('image-url').value = url;
        document.getElementById('image-alt').value = alt;
        document.getElementById('image-credit').value = credit;

        // Update preview
        document.getElementById('current-image').style.display = 'block';
        document.getElementById('current-image-preview').src = url;
        document.getElementById('current-image-preview').alt = alt;
        document.getElementById('current-image-credit').textContent = credit;

        // Scroll to preview
        document.getElementById('current-image').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    async save() {
        const form = document.getElementById('debate-editor-form');
        const formData = new FormData(form);

        const data = {
            published_title: formData.get('title'),
            published_summary: formData.get('description'),
            event_context: formData.get('event_context'),
            event_date: formData.get('event_date'),
            image_url: formData.get('image_url'),
            image_credit: formData.get('image_credit'),
            image_alt: formData.get('image_alt'),
            pinned: formData.get('pinned') ? 1 : 0,
            is_published: formData.get('is_published') ? 1 : 0,
            publish_order: parseInt(formData.get('publish_order')) || 0
        };

        try {
            const response = await fetch(`http://localhost:3000/api/admin/debates/${this.debateId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (result.success) {
                this.close();
                if (this.onSaveCallback) {
                    this.onSaveCallback(result.debate);
                }
                this.showNotification('Endringer lagret!', 'success');
            } else {
                alert('Kunne ikke lagre: ' + (result.error || 'Ukjent feil'));
            }
        } catch (error) {
            console.error('Error saving debate:', error);
            alert('Nettverksfeil ved lagring');
        }
    }

    close() {
        this.modal.style.display = 'none';
        this.debateId = null;
        this.onSaveCallback = null;

        // Clear form
        document.getElementById('debate-editor-form').reset();
        document.getElementById('unsplash-results').innerHTML = '';
        document.getElementById('unsplash-results').style.display = 'none';
        document.getElementById('current-image').style.display = 'none';
    }

    showNotification(message, type) {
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
            z-index: 10000;
            animation: slideIn 0.3s ease;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.remove();
        }, 3000);
    }
}

// Create global instance
const debateEditorModal = new DebateEditorModal();
