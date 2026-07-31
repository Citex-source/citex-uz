import { User, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function ArticleAuthors({ article }) {
  const authors = article?.authors || []
  if (authors.length === 0) return null

  return (
    <div className="py-3 space-y-2.5">
      {authors.map((author, i) => (
        <div key={i} className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
            <span className="text-xs font-bold text-primary">
              {(author.name || '?')[0]}
            </span>
          </div>
          <div className="min-w-0">
            <Link
              to={author.authorId ? `/authors/${author.authorId}` : `/authors?search=${encodeURIComponent(author.name)}`}
              className="text-sm font-semibold text-foreground hover:text-primary transition-colors"
            >
              {author.name}
            </Link>
            {author.affiliation && (
              <p className="text-xs text-muted-foreground leading-snug">{author.affiliation}</p>
            )}
            {author.email && (
              <a
                href={`mailto:${author.email}`}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5"
              >
                <Mail size={11} /> {author.email}
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
