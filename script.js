// static/script.js

class StrokePredictorApp {
    constructor() {
        this.currentResult = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.initializeForm();
        this.showWelcomeMessage();
    }

    bindEvents() {
        // Form submission
        const form = document.getElementById('predictionForm');
        if (form) {
            form.addEventListener('submit', (e) => this.handleFormSubmit(e));
        }

        // Setup slider-input sync for Age and BMI
        this.setupSliderSync();

        // Real-time form validation
        this.setupRealTimeValidation();

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyboardShortcuts(e));

        // Print functionality
        this.setupPrintFunctionality();

        // Analytics (optional)
        this.trackUserInteractions();
    }

    setupSliderSync() {
        // Age Sync (number input ↔ range slider)
        const ageInput = document.getElementById('age');
        const ageRange = document.getElementById('age_range');

        if (ageInput && ageRange) {
            // Input → Range
            ageInput.addEventListener('input', (e) => {
                let value = parseInt(e.target.value, 10);
                if (!isNaN(value)) {
                    value = Math.max(1, Math.min(120, value));
                    ageInput.value = value;
                    ageRange.value = value;
                }
            });

            // Range → Input
            ageRange.addEventListener('input', (e) => {
                ageInput.value = e.target.value;
            });
        }

        // BMI Sync (number input ↔ range slider)
        const bmiInput = document.getElementById('bmi');
        const bmiRange = document.getElementById('bmi_range');

        if (bmiInput && bmiRange) {
            // Input → Range
            bmiInput.addEventListener('input', (e) => {
                let value = parseFloat(e.target.value);
                if (!isNaN(value)) {
                    value = Math.max(10, Math.min(70, value));
                    bmiInput.value = value.toFixed(1);
                    bmiRange.value = value;
                }
            });

            // Range → Input
            bmiRange.addEventListener('input', (e) => {
                bmiInput.value = parseFloat(e.target.value).toFixed(1);
            });
        }
    }

    setupRealTimeValidation() {
        const inputs = document.querySelectorAll('input, select');
        inputs.forEach(input => {
            input.addEventListener('blur', (e) => this.validateField(e.target));
        });
    }

    validateField(field) {
        const value = field.value.trim();
        const fieldName = field.name;

        // Clear previous errors
        this.clearFieldError(field);

        // Required field validation
        if (field.required && !value) {
            this.showFieldError(field, 'This field is required');
            return false;
        }

        // Specific field validations
        switch (fieldName) {
            case 'age':
                const age = parseInt(value, 10);
                if (isNaN(age) || age < 1 || age > 120) {
                    this.showFieldError(field, 'Please enter a valid age (1-120)');
                    return false;
                }
                break;
            case 'avg_glucose_level':
                const glucose = parseFloat(value);
                if (isNaN(glucose) || glucose < 0) {
                    this.showFieldError(field, 'Please enter a valid glucose level');
                    return false;
                }
                break;
            case 'bmi':
                const bmi = parseFloat(value);
                if (isNaN(bmi) || bmi < 10 || bmi > 70) {
                    this.showFieldError(field, 'Please enter a valid BMI (10-70)');
                    return false;
                }
                break;
        }

        return true;
    }

    showFieldError(field, message) {
        field.classList.add('is-invalid');
        
        let feedback = field.parentNode.querySelector('.invalid-feedback');
        if (!feedback) {
            feedback = document.createElement('div');
            feedback.className = 'invalid-feedback';
            field.parentNode.appendChild(feedback);
        }
        feedback.textContent = message;
    }

    clearFieldError(field) {
        field.classList.remove('is-invalid');
        const feedback = field.parentNode.querySelector('.invalid-feedback');
        if (feedback) {
            feedback.textContent = '';
        }
    }

    async handleFormSubmit(e) {
        e.preventDefault();
        
        // Validate all fields
        const form = e.target;
        const inputs = form.querySelectorAll('input[required], select[required]');
        let isValid = true;

        inputs.forEach(input => {
            if (!this.validateField(input)) {
                isValid = false;
            }
        });

        // Validate consent checkbox
        const consent = document.getElementById('consent');
        if (!consent || !consent.checked) {
            this.showNotification('Please accept the consent to proceed', 'error');
            isValid = false;
        }

        if (!isValid) {
            this.showNotification('Please fill in all required fields correctly', 'error');
            return;
        }

        // Show loading state
        this.showLoading();

        try {
            // Collect form data
            const formData = new FormData(form);
            
            // Send to backend
            const response = await fetch('/predict', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error('Prediction failed');
            }

            const result = await response.json();

            if (result.error) {
                this.showError(result.error);
            } else {
                this.displayResult(result);
            }
        } catch (error) {
            this.showError('Error making prediction: ' + error.message);
        } finally {
            this.hideLoading();
        }
    }

    showLoading() {
        const loading = document.getElementById('resultsLoading');
        const initial = document.getElementById('resultsInitial');
        
        if (loading) loading.style.display = 'block';
        if (initial) initial.style.display = 'none';

        const submitBtn = document.getElementById('submitBtn');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.classList.add('loading');
        }
    }

    hideLoading() {
        const loading = document.getElementById('resultsLoading');
        if (loading) loading.style.display = 'none';

        const submitBtn = document.getElementById('submitBtn');
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.classList.remove('loading');
        }
    }

    displayResult(result) {
        const loading = document.getElementById('resultsLoading');
        const initial = document.getElementById('resultsInitial');
        
        if (loading) loading.style.display = 'none';
        if (initial) initial.style.display = 'none';

        // Build result HTML
        const resultHTML = `
            <div class="results-content">
                <div class="risk-summary">
                    <div class="risk-icon ${result.risk_level}">
                        <i class="fas ${result.risk_level === 'high' ? 'fa-exclamation-circle' : 'fa-check-circle'}"></i>
                    </div>
                    <div class="risk-header">
                        <h4 class="risk-title">${result.prediction}</h4>
                    </div>
                </div>
                
                <div class="probability-visualization">
                    <div class="probability-bar">
                        <div class="probability-fill" style="width: ${result.probability}%"></div>
                    </div>
                    <div class="probability-markers">
                        <span class="score-value">${result.probability.toFixed(1)}%</span>
                        <span class="score-label">Stroke Risk Probability</span>
                    </div>
                </div>

                <div class="risk-interpretation">
                    <p><strong>Assessment:</strong> ${result.interpretation}</p>
                </div>

                <div class="recommendations-section">
                    <h5>Recommended Actions</h5>
                    <ul class="recommendations-list">
                        <li><i class="fas fa-check"></i> Consult with healthcare provider</li>
                        <li><i class="fas fa-check"></i> Monitor blood pressure regularly</li>
                        <li><i class="fas fa-check"></i> Maintain healthy lifestyle</li>
                        <li><i class="fas fa-check"></i> Follow medical advice</li>
                    </ul>
                </div>

                <div class="results-actions mt-3">
                    <button type="button" class="btn btn-secondary" onclick="location.reload()">
                        <i class="fas fa-redo me-2"></i>New Assessment
                    </button>
                </div>
            </div>
        `;

        const panel = document.getElementById('resultsPanel');
        if (panel) {
            panel.innerHTML += resultHTML;
        }
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showNotification(message, type = 'info') {
        const alertClass = type === 'error' ? 'alert-danger' : `alert-${type}`;
        const icon = type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle';
        
        const alertHTML = `
            <div class="alert ${alertClass} alert-dismissible fade show" role="alert">
                <i class="fas ${icon} me-2"></i>${message}
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        `;
        
        const form = document.getElementById('predictionForm');
        if (form) {
            form.insertAdjacentHTML('beforebegin', alertHTML);
        }
    }

    setDemoValues() {
        // Set some default values for demo
        const demoData = {
            gender: 'Male',
            age: '45',
            ever_married: 'Yes',
            work_type: 'Private',
            Residence_type: 'Urban',
            smoking_status: 'never smoked',
            hypertension: '0',
            heart_disease: '0',
            avg_glucose_level: '100',
            bmi: '24.5'
        };

        Object.entries(demoData).forEach(([name, value]) => {
            const field = document.querySelector(`[name="${name}"]`);
            if (field) {
                if (field.type === 'radio') {
                    document.querySelector(`[name="${name}"][value="${value}"]`).checked = true;
                } else {
                    field.value = value;
                }
            }
        });

        // Sync sliders after demo values set
        const ageInput = document.getElementById('age');
        const ageRange = document.getElementById('age_range');
        if (ageInput && ageRange) {
            ageRange.value = ageInput.value;
        }

        const bmiInput = document.getElementById('bmi');
        const bmiRange = document.getElementById('bmi_range');
        if (bmiInput && bmiRange) {
            bmiRange.value = bmiInput.value;
        }
    }

    setupInputFormatting() {
        // Format number inputs to prevent invalid characters
        const numberInputs = document.querySelectorAll('input[type="number"]');
        numberInputs.forEach(input => {
            input.addEventListener('keypress', (e) => {
                if (!/[\d.]/.test(e.key) && e.key !== 'Backspace') {
                    e.preventDefault();
                }
            });
        });
    }

    handleKeyboardShortcuts(e) {
        // Ctrl/Cmd + Enter to submit form
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            const form = document.getElementById('predictionForm');
            if (form) form.dispatchEvent(new Event('submit'));
        }
    }

    clearForm() {
        const form = document.getElementById('predictionForm');
        if (form) form.reset();
    }

    setupPrintFunctionality() {
        // Optional: Print results
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
                e.preventDefault();
                window.print();
            }
        });
    }

    addToHistory(result) {
        // Optional: Store in localStorage for history
        let history = JSON.parse(localStorage.getItem('predictions') || '[]');
        history.push({
            timestamp: new Date().toISOString(),
            result: result
        });
        localStorage.setItem('predictions', JSON.stringify(history.slice(-10)));
    }

    trackUserInteractions() {
        // Optional: Basic interaction tracking
        document.addEventListener('change', (e) => {
            if (e.target.matches('input, select')) {
                console.log('User interacted with:', e.target.name);
            }
        });
    }

    initializeForm() {
        // Basic input formatting
        this.setupInputFormatting();

        // Quick test scenarios
        document.querySelectorAll('.scenario-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const scenario = btn.dataset.scenario;
                this.applyScenario(scenario);
            });
        });

        // New assessment / reset button
        const newBtn = document.getElementById('newAssessment');
        if (newBtn) {
            newBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.clearForm();

                const initial = document.getElementById('resultsInitial');
                const content = document.getElementById('resultsContent');
                if (initial) initial.style.display = 'block';
                if (content) content.style.display = 'none';

                // Remove any notifications
                document.querySelectorAll('.alert').forEach(a => a.remove());
            });
        }

        // Resources handlers (model info modal etc.)
        this.setupResources();
    }

    applyScenario(name) {
        const scenarios = {
            elderly_diabetic: {gender:'Female', age:'75', ever_married:'Yes', work_type:'Private', Residence_type:'Urban', smoking_status:'formerly smoked', hypertension:'1', heart_disease:'1', avg_glucose_level:'180', bmi:'30'},
            hypertensive_smoker: {gender:'Male', age:'58', ever_married:'Yes', work_type:'Self-employed', Residence_type:'Urban', smoking_status:'smokes', hypertension:'1', heart_disease:'0', avg_glucose_level:'110', bmi:'27'},
            obese_heart: {gender:'Male', age:'62', ever_married:'Yes', work_type:'Private', Residence_type:'Urban', smoking_status:'formerly smoked', hypertension:'1', heart_disease:'1', avg_glucose_level:'130', bmi:'35'},
            young_healthy: {gender:'Male', age:'25', ever_married:'No', work_type:'Private', Residence_type:'Urban', smoking_status:'never smoked', hypertension:'0', heart_disease:'0', avg_glucose_level:'85', bmi:'22'},
            middle_normal: {gender:'Female', age:'45', ever_married:'Yes', work_type:'Private', Residence_type:'Urban', smoking_status:'never smoked', hypertension:'0', heart_disease:'0', avg_glucose_level:'95', bmi:'24.5'}
        };

        const data = scenarios[name];
        if (!data) return;

        Object.entries(data).forEach(([k, v]) => {
            const field = document.querySelector(`[name="${k}"]`);
            if (field) {
                if (field.type === 'radio') {
                    const radio = document.querySelector(`[name="${k}"][value="${v}"]`);
                    if (radio) radio.checked = true;
                } else {
                    field.value = v;
                }
            }
        });

        // Sync related sliders
        const ageInput = document.getElementById('age');
        const ageRange = document.getElementById('age_range');
        if (ageInput && ageRange) ageRange.value = ageInput.value;

        const bmiInput = document.getElementById('bmi');
        const bmiRange = document.getElementById('bmi_range');
        if (bmiInput && bmiRange) bmiRange.value = bmiInput.value;

        // Submit the form automatically for quick testing (small delay to allow UI updates)
        const form = document.getElementById('predictionForm');
        if (form) {
            setTimeout(() => form.dispatchEvent(new Event('submit', { cancelable: true })), 200);
        }
    }

    setupResources() {
        const viewBtn = document.getElementById('viewModelBtn');
        if (!viewBtn) return;

        viewBtn.addEventListener('click', async (e) => {
            // Show modal immediately with spinner
            const modalEl = document.getElementById('modelInfoModal');
            const modal = new bootstrap.Modal(modalEl);
            modal.show();

            try {
                const resp = await fetch('/model_info');
                const data = await resp.json();
                this.showModelInfoModal(data);
            } catch (err) {
                this.showNotification('Unable to load model details', 'error');
            }
        });
    }

    showModelInfoModal(data) {
        const modalEl = document.getElementById('modelInfoModal');
        if (!modalEl) return;
        const body = modalEl.querySelector('.modal-body');

        // Build friendly HTML from JSON
        const features = (data.features_used || []).slice(0, 20).join(', ');
        body.innerHTML = `
            <div class="container-fluid">
                <div class="row">
                    <div class="col-md-8">
                        <h5>Model Type</h5>
                        <p><strong>${data.model_type || 'Unknown'}</strong></p>

                        <h5>Features Used</h5>
                        <p>${features || 'Not available'}</p>

                        <h5>Description</h5>
                        <p>${data.description || 'No description provided.'}</p>
                    </div>
                    <div class="col-md-4">
                        <h5>Notes</h5>
                        <ul>
                            <li>Intended for educational use</li>
                            <li>Not a clinical diagnosis</li>
                        </ul>
                    </div>
                </div>
            </div>
        `;
    }

    showWelcomeMessage() {
        console.log('NeuroScan AI - Stroke Risk Prediction Tool');
        console.log('Ready for patient assessment');
    }

    /* ===== Users page helpers ===== */
    initUsersPage() {
        const search = document.getElementById('usersSearch');
        if (!search) return; // not on users page

        // Debounced search handler
        const debounced = this.debounce((q) => {
            const filter = document.getElementById('usersFilter').value;
            this.filterUsers(q, filter);
        }, 250);

        // Bind search
        search.addEventListener('input', (e) => debounced(e.target.value));

        // Keyboard shortcut: Press / to focus search
        document.addEventListener('keydown', (e) => {
            if (e.key === '/' && document.activeElement.tagName.toLowerCase() !== 'input' && document.activeElement.tagName.toLowerCase() !== 'textarea') {
                e.preventDefault();
                search.focus();
                search.select();
            }
        });

        // Clear search button
        const clearBtn = document.getElementById('clearUsersSearch');
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                const s = document.getElementById('usersSearch');
                const f = document.getElementById('usersFilter');
                if (s) { s.value = ''; }
                if (f) { f.value = ''; }
                this.filterUsers('', '');
                search.focus();
            });
        }

        // Filter select
        const filterSelect = document.getElementById('usersFilter');
        if (filterSelect) {
            filterSelect.addEventListener('change', (e) => {
                const q = document.getElementById('usersSearch').value;
                this.filterUsers(q, e.target.value);
            });
        }

        // Export button
        const exportBtn = document.getElementById('exportUsersBtn');
        if (exportBtn) exportBtn.addEventListener('click', () => this.exportUsersCSV());

        // Row view buttons (highlight row briefly when opening modal)
        document.querySelectorAll('.view-user-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = btn.dataset.userId;
                const name = btn.dataset.userName;
                const tr = btn.closest('tr');
                if (tr) {
                    tr.classList.add('row-highlight');
                    setTimeout(() => tr.classList.remove('row-highlight'), 1400);
                }
                this.showUserHistoryModal(id, name);
            });
        });

        // Simple column sorting by clicking headers
        document.querySelectorAll('table.users-table thead th.sortable').forEach((th, idx) => {
            th.style.cursor = 'pointer';
            th.addEventListener('click', () => this.sortTable(idx));
        });

        // Initialize match count
        this.updateMatchCount();
    }

    filterUsers(query, riskFilter = '') {
        const q = (query || '').trim().toLowerCase();
        const rows = Array.from(document.querySelectorAll('table.users-table tbody tr'));
        let visible = 0;
        rows.forEach(r => {
            const name = r.dataset.name || '';
            const email = r.dataset.email || '';
            const catCell = r.querySelectorAll('td')[2];
            const category = catCell ? (catCell.innerText || '').trim().toLowerCase() : '';

            // Filter by risk if set
            if (riskFilter && category !== riskFilter) {
                r.style.display = 'none';
                r.classList.remove('user-highlight');
                return;
            }

            // Match query
            if (!q || name.includes(q) || email.includes(q)) {
                r.style.display = '';
                visible += 1;
                // highlight matches
                this.highlightMatches(r, q);
            } else {
                r.style.display = 'none';
                r.classList.remove('user-highlight');
            }
        });

        // Update match count
        const countEl = document.getElementById('usersMatchCount');
        if (countEl) countEl.innerText = visible;
    }

    updateMatchCount() {
        const rows = Array.from(document.querySelectorAll('table.users-table tbody tr'));
        const visible = rows.filter(r => r.style.display !== 'none').length;
        const countEl = document.getElementById('usersMatchCount');
        if (countEl) countEl.innerText = visible;
    }

    highlightMatches(row, q) {
        // highlight name and email
        if (!q) {
            row.querySelectorAll('.fw-semibold, .text-muted.small').forEach(el => {
                el.innerHTML = el.textContent; // reset
            });
            return;
        }
        const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
        const nameEl = row.querySelector('.fw-semibold');
        const emailEl = row.querySelector('.text-muted.small');
        if (nameEl) nameEl.innerHTML = nameEl.textContent.replace(re, '<mark>$1</mark>');
        if (emailEl) emailEl.innerHTML = emailEl.textContent.replace(re, '<mark>$1</mark>');
    }

    debounce(fn, wait) {
        let t = null;
        return function(...args) {
            clearTimeout(t);
            t = setTimeout(() => fn.apply(this, args), wait);
        };
    }

    exportUsersCSV() {
        const rows = Array.from(document.querySelectorAll('table.users-table tbody tr'))
            .filter(r => r.style.display !== 'none')
            .map(r => {
                const cells = r.querySelectorAll('td');
                const id = cells[0].innerText.trim();
                // Name cell contains name and email lines
                const nameCell = cells[1].innerText.trim().split('\n').map(s => s.trim());
                const name = nameCell[0] || '';
                const email = nameCell[1] || '';
                const lastPred = cells[2].innerText.trim();
                const prob = cells[3].innerText.trim();
                const when = cells[4].innerText.trim();
                return [id, name, email, lastPred, prob, when];
            });

        const header = ['ID','Name','Email','Last Prediction','Probability','When'];
        const csv = [header.join(','), ...rows.map(r => r.map(v => '"' + v.replace(/"/g,'""') + '"').join(','))].join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'registered_users.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    async showUserHistoryModal(userId, userName) {
        const modalEl = document.getElementById('userHistoryModal');
        const modal = new bootstrap.Modal(modalEl);
        const content = document.getElementById('userHistoryContent');
        content.innerHTML = `<p class="text-muted">Loading history for <strong>${userName}</strong>…</p>`;
        modal.show();

        try {
            const resp = await fetch(`/api/users/${userId}/predictions`);
            const data = await resp.json();
            if (data.error) {
                content.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
                return;
            }

            const preds = data.predictions || [];
            if (!preds.length) {
                content.innerHTML = `<p class="text-muted">No predictions found for <strong>${userName}</strong>.</p>`;
                return;
            }

            // Build table
            const rowsHtml = preds.map(p => {
                const prob = (p.probability * 100).toFixed(1) + '%';
                const badge = p.category === 'high' ? '<span class="badge bg-danger">High</span>' : (p.category === 'moderate' ? '<span class="badge bg-warning text-dark">Moderate</span>' : '<span class="badge bg-success">Low</span>');
                return `<tr><td>${p.id}</td><td>${prob}</td><td>${badge}</td><td>${p.created_at}</td></tr>`;
            }).join('');

            content.innerHTML = `
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead><tr><th>#</th><th>Probability</th><th>Category</th><th>When</th></tr></thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;

            // Ensure modal is accessible and focusable
            const modalDialog = modalEl.querySelector('.modal-dialog');
            if (modalDialog) modalDialog.focus();
        } catch (err) {
            content.innerHTML = `<div class="alert alert-danger">Unable to load history: ${err.message}</div>`;
        }
    }

    // Simple client-side sort for users table
    sortTable(columnIndex) {
        const table = document.querySelector('table.users-table');
        if (!table) return;
        const tbody = table.tBodies[0];
        const rows = Array.from(tbody.querySelectorAll('tr'));
        const dir = table.dataset.sortDir === 'asc' ? 'desc' : 'asc';
        rows.sort((a,b) => {
            const aCell = a.querySelectorAll('td')[columnIndex];
            const bCell = b.querySelectorAll('td')[columnIndex];
            const aText = aCell ? aCell.innerText.trim() : '';
            const bText = bCell ? bCell.innerText.trim() : '';

            // Try numeric compare
            const aNum = parseFloat(aText.replace('%',''));
            const bNum = parseFloat(bText.replace('%',''));
            if (!isNaN(aNum) && !isNaN(bNum)) {
                return dir === 'asc' ? aNum - bNum : bNum - aNum;
            }
            return dir === 'asc' ? aText.localeCompare(bText) : bText.localeCompare(aText);
        });
        // Reattach in new order
        rows.forEach(r => tbody.appendChild(r));
        table.dataset.sortDir = dir;
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.strokePredictorApp = new StrokePredictorApp();
    // Kick off users page helpers if present
    if (window.strokePredictorApp && typeof window.strokePredictorApp.initUsersPage === 'function') {
        window.strokePredictorApp.initUsersPage();
    }
});