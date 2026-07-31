import { useEffect, useState } from 'react'
import { articlesApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'
import { Badge } from '../../components/ui/badge'

export default function AdminArticlesPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    articlesApi.list({ limit: 100 })
      .then(r => {
        const d = r.data
        setItems(Array.isArray(d) ? d : d.articles ?? d.data ?? [])
      })
      .catch((err) => { console.error('ArticlesListPage load error:', err); toast.error('Ошибка загрузки статей') })
      .finally(() => setLoading(false))
  }, [])

  async function handleDelete(id) {
    try {
      await articlesApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Статья удалена')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления статьи')
    }
  }

  const columns = [
    {
      key: 'title',
      label: 'Заголовок',
      render: (r) => (
        <span className="font-medium text-foreground line-clamp-1 max-w-xs block">{r.title}</span>
      ),
    },
    {
      key: 'category',
      label: 'Категория',
      render: (r) => r.category ? (
        <Badge variant="secondary" className="text-xs">{r.category}</Badge>
      ) : <span className="text-muted-foreground">—</span>,
    },
    {
      key: 'views',
      label: 'Просмотры',
      render: (r) => <span className="text-muted-foreground">{r.views ?? 0}</span>,
    },
    {
      key: 'downloads',
      label: 'Загрузки',
      render: (r) => <span className="text-muted-foreground">{r.downloads ?? 0}</span>,
    },
    {
      key: 'publishedAt',
      label: 'Дата',
      render: (r) => (
        <span className="text-muted-foreground text-xs">
          {r.publishedAt ? new Date(r.publishedAt).toLocaleDateString('ru-RU') : '—'}
        </span>
      ),
    },
  ]

  return (
    <AdminTable
      title="Статьи"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/articles/new"
      onDelete={handleDelete}
      onEditHref={(r) => `/admin/articles/${r.id}/edit`}
    />
  )
}
