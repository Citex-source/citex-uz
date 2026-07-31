import { useEffect, useState } from 'react'
import { blogApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'

export default function AdminBlogPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    blogApi.list()
      .then(r => { const d = r.data; setItems(Array.isArray(d) ? d : d.posts ?? d.data ?? []) })
      .catch((err) => { console.error('BlogListPage load error:', err); toast.error('Ошибка загрузки') })
      .finally(() => setLoading(false))
  }, [])

  const columns = [
    { key: 'title', label: 'Заголовок', render: r => <span className="font-medium text-foreground line-clamp-1">{r.title}</span> },
    { key: 'slug', label: 'Slug', render: r => <span className="text-muted-foreground text-xs font-mono">{r.slug}</span> },
    {
      key: 'status',
      label: 'Статус',
      render: r => <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{r.status || 'draft'}</span>,
    },
    {
      key: 'createdAt',
      label: 'Дата',
      render: r => <span className="text-muted-foreground text-xs">{r.createdAt ? new Date(r.createdAt).toLocaleDateString('ru-RU') : '—'}</span>,
    },
  ]

  async function handleDelete(id) {
    try {
      await blogApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Пост удалён')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления поста')
    }
  }

  return (
    <AdminTable
      title="Блог"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/blog/new"
      onEditHref={r => `/admin/blog/${r.id}/edit`}
      onDelete={handleDelete}
    />
  )
}
