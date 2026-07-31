import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { articlesApi } from '../../lib/api'
import { ArticleForm } from '../../pages/admin/ArticleForm'
import { AdminSidebar } from '../../pages/admin/AdminSidebar'
import { Loader2 } from 'lucide-react'

export default function ArticleEditPage() {
  const { id } = useParams()
  const [article, setArticle] = useState(null)
  const [loading, setLoading] = useState(!!id)

  useEffect(() => {
    if (id) {
      articlesApi.get(id)
        .then(r => setArticle(r.data))
        .catch(err => console.error('Failed to load article:', err))
        .finally(() => setLoading(false))
    }
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex">
        <AdminSidebar />
        <main className="flex-1 ml-60 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </main>
      </div>
    )
  }

  return <ArticleForm article={article} />
}
