import { api } from '../lib/api'

// Import article metadata by DOI (Crossref + Unpaywall)
export const importByDoi = (doi) =>
  api.get('/external/doi', { params: { doi } }).then((r) => r.data)

// Search papers in OpenAlex
export const searchExternal = (q, page = 1, perPage = 10) =>
  api.get('/external/search', { params: { q, page, perPage } }).then((r) => r.data)

// Get similar papers from Semantic Scholar (fallback: OpenAlex related)
export const getSimilarPapers = (doi) =>
  api.get('/external/similar', { params: { doi } }).then((r) => r.data)

// Search author in OpenAlex
export const searchAuthorExternal = (name) =>
  api.get('/external/author', { params: { name } }).then((r) => r.data)

// Quick OA check for a DOI
export const checkOA = (doi) =>
  api.get('/external/oa', { params: { doi } }).then((r) => r.data)
