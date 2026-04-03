const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const RetrievedDocumentSchema = new Schema({
  docName: { type: String },
  chunkIndex: { type: Number },
  chunkText: { type: String },
  relevanceScore: { type: Number }
}, { _id: false });

const ConfidenceMetricsSchema = new Schema({
  overallConfidence: { type: Number },
  retrievalConfidence: { type: Number },
  responseConfidence: { type: Number, default: null },
  retrievalMethod: { type: String }
}, { _id: false });

const InteractionSchema = new Schema({
  userInput: String,
  botResponse: String,
  timestamp: { type: Date, default: Date.now },
  retrievalMethod: { type: String },
  retrievedDocuments: { type: [RetrievedDocumentSchema], default: [] },
  confidenceMetrics: { type: ConfidenceMetricsSchema, default: null }
});

module.exports = mongoose.model('Interaction', InteractionSchema);
