import ArticleAuthor from '../models/ArticleAuthor.js'
import ArticleKeyword from '../models/ArticleKeyword.js'
import ArticleContent from '../models/ArticleContent.js'
import ArticleSource from '../models/ArticleSource.js'
import ArticleRelatedCategory from '../models/ArticleRelatedCategory.js'

/**
 * Default includes for loading article with all child data.
 */
export const articleIncludes = [
  { model: ArticleAuthor, order: [['sortOrder', 'ASC']] },
  { model: ArticleKeyword },
  { model: ArticleContent, order: [['sortOrder', 'ASC']] },
  { model: ArticleSource },
  { model: ArticleRelatedCategory },
]

/**
 * Lightweight includes for article lists (cards) — only authors.
 */
export const articleListIncludes = [
  { model: ArticleAuthor, order: [['sortOrder', 'ASC']] },
]

/**
 * Save child arrays (authors, keywords, content, sources, relatedCategories)
 * for a given articleId. Replaces existing data.
 */
export async function saveArticleChildren(articleId, data, transaction = null) {
  const opts = transaction ? { transaction } : {}

  // Authors
  if (data.authors !== undefined) {
    await ArticleAuthor.destroy({ where: { articleId }, ...opts })
    if (Array.isArray(data.authors) && data.authors.length) {
      await ArticleAuthor.bulkCreate(
        data.authors.map((a, i) => ({
          articleId,
          name: a.name || '',
          affiliation: a.affiliation || '',
          email: a.email || '',
          sortOrder: i,
        })),
        opts
      )
    }
  }

  // Keywords
  if (data.keywords !== undefined) {
    await ArticleKeyword.destroy({ where: { articleId }, ...opts })
    if (Array.isArray(data.keywords) && data.keywords.length) {
      await ArticleKeyword.bulkCreate(
        data.keywords.map(k => ({ articleId, keyword: typeof k === 'string' ? k : k.keyword || '' })),
        opts
      )
    }
  }

  // Content sections
  if (data.content !== undefined) {
    await ArticleContent.destroy({ where: { articleId }, ...opts })
    if (Array.isArray(data.content) && data.content.length) {
      await ArticleContent.bulkCreate(
        data.content.map((c, i) => ({
          articleId,
          heading: c.heading || '',
          text: c.text || '',
          sortOrder: i,
        })),
        opts
      )
    }
  }

  // Sources
  if (data.sources !== undefined) {
    await ArticleSource.destroy({ where: { articleId }, ...opts })
    if (Array.isArray(data.sources) && data.sources.length) {
      await ArticleSource.bulkCreate(
        data.sources.map(s => ({ articleId, name: s.name || '', url: s.url || '' })),
        opts
      )
    }
  }

  // Related categories
  if (data.relatedCategories !== undefined) {
    await ArticleRelatedCategory.destroy({ where: { articleId }, ...opts })
    if (Array.isArray(data.relatedCategories) && data.relatedCategories.length) {
      await ArticleRelatedCategory.bulkCreate(
        data.relatedCategories.map(name => ({ articleId, categoryName: typeof name === 'string' ? name : name.categoryName || '' })),
        opts
      )
    }
  }
}
