import { useEffect, useState } from 'react'
import { journalsApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'

export default function AdminJournalsPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    journalsApi.list()
      .then(r => { const d = r.data; setItems(Array.isArray(d) ? d : d.journals ?? d.data ?? []) })
      .catch((err) => { console.error('JournalsListPage load error:', err); toast.error('Ошибка загрузки') })
      .finally(() => setLoading(false))
  }, [])

  async function handleDelete(id) {
    try {
      await journalsApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Журнал удалён')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления журнала')
    }
  }

  const columns = [
    { key: 'name', label: 'Название', render: r => <span className="font-medium text-foreground">{r.title || r.name}</span> },
    { key: 'category', label: 'Категория', render: r => <span className="text-muted-foreground">{r.Category?.name ?? '—'}</span> },
    { key: 'issn', label: 'ISSN', render: r => <span className="text-muted-foreground text-xs">{r.issn ?? '—'}</span> },
    { key: 'description', label: 'Описание', render: r => <span className="text-muted-foreground text-xs line-clamp-2">{r.description ?? '—'}</span> },
  ]

  return (
    <AdminTable
      title="Журналы"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/journals/new"
      onDelete={handleDelete}
      onEditHref={r => `/admin/journals/${r.id}/edit`}
    />
  )
}
