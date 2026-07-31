import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { authorsApi } from '../../lib/api'
import { AuthorForm } from '../../pages/admin/AuthorForm'
import { AdminSidebar } from '../../pages/admin/AdminSidebar'
import { Loader2 } from 'lucide-react'

export default function AuthorEditPage() {
  const { id } = useParams()
  const [author, setAuthor] = useState(null)
  const [loading, setLoading] = useState(!!id)

  useEffect(() => {
    if (id) {
      authorsApi.get(id)
        .then(r => setAuthor(r.data))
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

  return <AuthorForm author={author} />
}
