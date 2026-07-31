import { useEffect, useState } from 'react'
import { categoriesApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'

export default function AdminCategoriesPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    categoriesApi.list()
      .then(r => setItems(Array.isArray(r.data) ? r.data : []))
      .catch((err) => { console.error('AdminCategoriesPage load error:', err); toast.error('Ошибка загрузки') })
      .finally(() => setLoading(false))
  }, [])

  async function handleDelete(id) {
    try {
      await categoriesApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Категория удалена')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления категории')
    }
  }

  const columns = [
    { key: 'name', label: 'Название', render: r => <span className="font-medium text-foreground">{r.name}</span> },
    { key: 'icon', label: 'Иконка', render: r => <span className="text-muted-foreground">{r.icon ?? '—'}</span> },
    { key: 'articleCount', label: 'Статей', render: r => <span className="text-muted-foreground">{r.articleCount ?? 0}</span> },
  ]

  return (
    <AdminTable
      title="Категории"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/categories/new"
      onDelete={handleDelete}
      onEditHref={r => `/admin/categories/${r.id}/edit`}
    />
  )
}
