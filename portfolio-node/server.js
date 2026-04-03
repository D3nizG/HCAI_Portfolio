const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const mongoose = require('mongoose');
const { OpenAI } = require('openai');
const Interaction = require('./models/Interaction');
const EventLog = require('./models/EventLog');
const Document = require('./models/Document');
const multer = require('multer');
const documentProcessor = require('./services/documentProcessor');
const embeddingService = require('./services/embeddingService');
const retrievalService = require('./services/retrievalService');
const confidenceCalculator = require('./services/confidenceCalculator');

const app = express();

const upload = multer({ dest: 'uploads/' });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/contact', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'contact.html'));
});

app.post('/submit-prompt', async (req, res) => {
  const { input, retrievalMethod } = req.body;

  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OpenAI API key is missing.' });
  }

  if (!input || !input.trim()) {
    return res.status(400).json({ error: 'Invalid input' });
  }

  try {
    const message = input.trim();

    const topK = await retrievalService.retrieve(message, {
      method: retrievalMethod || 'semantic',
      topK: 3
    });

    const context = topK
      .map((c, i) => `[${i + 1}] ${c.documentName}\n${c.chunkText}`)
      .join('\n\n');

    const prompt = `Answer the question using the context below as your primary source. The context may include technical notation or fragmented text — interpret it as best you can and explain what it suggests. Only say you lack evidence if the context is entirely unrelated to the question.\nCONTEXT:\n${context}\nQUESTION:\n${message}`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant. Answer questions clearly and concisely using only the provided context. Use plain sentences. Do not repeat the context back verbatim — summarize and explain it. If the context does not contain enough information to answer, say so briefly.'
        },
        { role: 'user', content: prompt }
      ]
    });

    const botResponse = response.choices[0].message.content.trim();

    const confidenceMetrics = confidenceCalculator.calculate({
      retrievedDocs: topK,
      retrievalMethod: retrievalMethod || 'semantic'
    });

    const retrievedDocuments = topK.map(c => ({
      docName: c.documentName,
      chunkIndex: c.chunkIndex,
      chunkText: c.chunkText,
      relevanceScore: c.relevanceScore
    }));

    const interaction = new Interaction({
      userInput: message,
      botResponse,
      retrievalMethod: retrievalMethod || 'semantic',
      retrievedDocuments,
      confidenceMetrics
    });
    await interaction.save();

    res.json({ botResponse, retrievedDocuments, confidenceMetrics });
  } catch (error) {
    console.error('Error interacting with OpenAI API:', error.message);
    res.status(500).send('Server Error');
  }
});

app.post('/log-event', async (req, res) => {
  const { eventType, elementName, timestamp } = req.body;

  try {
    const event = new EventLog({ eventType, elementName, timestamp });
    await event.save();
    res.status(200).send('Event logged successfully');
  } catch (error) {
    console.error('Error logging event:', error.message);
    res.status(500).send('Server Error');
  }
});

app.post('/upload-document', upload.single('document'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  try {
    const processed = await documentProcessor.processDocument(req.file);

    const doc = await Document.create({
      filename: req.file.originalname,
      text: processed.fullText,
      chunks: processed.chunks.map((chunk, index) => ({
        chunkIndex: index,
        text: chunk.text
      })),
      processingStatus: 'processing'
    });

    const chunkObjects = doc.chunks.map(c => ({
      chunkIndex: c.chunkIndex,
      text: c.text
    }));

    const chunksWithEmbeddings = await embeddingService.generateEmbeddings(chunkObjects);

    doc.chunks = chunksWithEmbeddings;
    doc.processingStatus = 'completed';
    doc.markModified('chunks');
    await doc.save();

    await retrievalService.initialize();

    res.json({
      status: 'success',
      filename: req.file.originalname,
      chunkCount: doc.chunks.length
    });
  } catch (error) {
    console.error('Error uploading document:', error.message);
    res.status(500).json({ error: 'Failed to process document' });
  }
});

app.get('/documents', async (req, res) => {
  const docs = await Document.find({})
    .select('_id filename processingStatus processedAt')
    .sort({ processedAt: -1 });
  res.json(docs);
});

const PORT = process.env.PORT || 3000;

mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    await retrievalService.initialize();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch(err => console.error(err));
