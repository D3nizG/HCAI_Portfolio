// 1. Add a navigation link hover effect

const navLinks = document.querySelectorAll('nav a');
navLinks.forEach(link => {
    link.addEventListener('mouseenter', function() {
        this.style.backgroundColor = 'rgba(0, 255, 255, 0.2)';
        this.style.transition = 'background-color 0.3s ease';
    });

    link.addEventListener('mouseleave', function() {
        this.style.backgroundColor = '';
    });
});


// 2. Handle the chatbot form submission on the contact page

const contactForm = document.getElementById('contact-form');
const submitButton = document.getElementById('submit');
const messageInput = document.getElementById('message');
const documentUpload = document.getElementById('document-upload');
const uploadButton = document.getElementById('upload-btn');
const documentsList = document.getElementById('documents-list');
const retrievalSelect = document.getElementById('retrieval-method');
const evidenceDiv = document.getElementById('evidence');
const confidenceDiv = document.getElementById('confidence');

if (submitButton) {
    submitButton.addEventListener('click', () => {
        logEvent('click', 'Send Button');
    });
}

if (messageInput) {
    messageInput.addEventListener('mouseover', () => {
        logEvent('hover', 'User Input');
    });

    messageInput.addEventListener('focus', () => {
        logEvent('focus', 'User Input');
    });

    messageInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            logEvent('keypress', 'Enter to Submit');
            contactForm.dispatchEvent(new Event('submit'));
        }
    });
}

function logEvent(type, element) {
    fetch('/log-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: type, elementName: element, timestamp: new Date() })
    });
}

if (contactForm) {
    contactForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const responseElement = document.getElementById('response');
        const userInput = document.getElementById('message').value.trim();

        if (!userInput) {
            responseElement.textContent = 'Please enter a message.';
            return;
        }

        messageInput.value = '';
        responseElement.textContent = 'Loading...';
        if (evidenceDiv) evidenceDiv.innerHTML = '';
        if (confidenceDiv) confidenceDiv.innerHTML = '';

        try {
            const response = await fetch('/submit-prompt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    input: userInput,
                    retrievalMethod: retrievalSelect ? retrievalSelect.value : 'semantic'
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                let data;
                try {
                    data = JSON.parse(errorText);
                } catch (parseError) {
                    data = { error: errorText };
                }
                throw new Error(data.error || 'Unable to get a response.');
            }

            const data = await response.json();
            responseElement.textContent = data.botResponse;

            // Display retrieved evidence
            if (evidenceDiv && data.retrievedDocuments && data.retrievedDocuments.length > 0) {
                let evidenceHTML = '<h3>Retrieved Evidence</h3>';
                data.retrievedDocuments.forEach((doc, i) => {
                    const pct = Math.min(Math.round((doc.relevanceScore || 0) * 100), 100);
                    const cleanText = (doc.chunkText || '')
                        .replace(/\s+/g, ' ')
                        .trim()
                        .slice(0, 300);
                    const preview = cleanText.length === 300 ? cleanText + '…' : cleanText;
                    evidenceHTML += `
                        <div class="evidence-chunk">
                            <div class="evidence-header">
                                <span class="evidence-label">[${i + 1}] ${doc.docName}</span>
                                <span class="relevance-score">Relevance: ${pct}%</span>
                            </div>
                            <p class="evidence-text">${preview}</p>
                        </div>`;
                });
                evidenceDiv.innerHTML = evidenceHTML;
            }

            // Display confidence metrics
            if (confidenceDiv && data.confidenceMetrics) {
                const cm = data.confidenceMetrics;
                const overallPct = Math.min(Math.round((cm.overallConfidence || 0) * 100), 100);
                const retrievalPct = Math.min(Math.round((cm.retrievalConfidence || 0) * 100), 100);
                const methodLabel = cm.retrievalMethod === 'tfidf' ? 'TF-IDF (Keyword)' : 'Semantic (Embeddings)';
                confidenceDiv.innerHTML = `
                    <h3>Confidence Metrics</h3>
                    <div class="confidence-grid">
                        <div class="confidence-item"><span class="confidence-label">Overall</span><span class="confidence-value">${overallPct}%</span></div>
                        <div class="confidence-item"><span class="confidence-label">Retrieval</span><span class="confidence-value">${retrievalPct}%</span></div>
                        <div class="confidence-item"><span class="confidence-label">Method</span><span class="confidence-value">${methodLabel}</span></div>
                    </div>`;
            }
        } catch (error) {
            responseElement.textContent = error.message || 'There was an error sending your message.';
        }
    });
}

if (uploadButton) {
    uploadButton.addEventListener('click', async () => {
        const fileInput = documentUpload;
        const file = fileInput.files[0];

        if (!file) {
            alert('Choose a file first.');
            return;
        }

        const formData = new FormData();
        formData.append('document', file);

        const response = await fetch('/upload-document', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();
        console.log('Data: ', data);

        loadDocuments();
    });
}

async function loadDocuments() {
    try {
        const docsRes = await fetch('/documents');
        const docs = await docsRes.json();
        console.log('Docs: ', docs);

        documentsList.innerHTML = '';

        for (const doc of docs) {
            const li = document.createElement('li');
            li.textContent = `${doc.filename} - ${doc.processingStatus}`;
            documentsList.appendChild(li);
        }
    } catch (error) {
        console.error('Error loading documents: ', error);
    }
}
