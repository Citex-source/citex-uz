import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { categoriesApi } from '../../lib/api'
import { CategoryForm } from '../../pages/admin/CategoryForm'
import { AdminSidebar } from '../../pages/admin/AdminSidebar'
import { Loader2 } from 'lucide-react'

export default function CategoryEditPage() {
  const { id } = useParams()
  const [category, setCategory] = useState(null)
  const [loading, setLoading] = useState(!!id)

  useEffect(() => {
    if (id) {
      categoriesApi.list()
        .then(r => {
          const list = Array.isArray(r.data) ? r.data : []
          const found = list.find(c => String(c.id) === String(id))
          setCategory(found || null)
        })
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

  return <CategoryForm category={category} />
}
