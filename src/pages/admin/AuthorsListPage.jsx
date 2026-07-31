import { useEffect, useState } from 'react'
import { authorsApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'

export default function AdminAuthorsPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    authorsApi.list()
      .then(r => { const d = r.data; setItems(Array.isArray(d) ? d : d.authors ?? d.data ?? []) })
      .catch((err) => { console.error('AuthorsListPage load error:', err); toast.error('Ошибка загрузки') })
      .finally(() => setLoading(false))
  }, [])

  async function handleDelete(id) {
    try {
      await authorsApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Автор удалён')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления автора')
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Автор',
      render: r => (
        <div className="flex items-center gap-3">
          {r.avatar
            ? <img src={r.avatar} alt={r.name} className="w-8 h-8 rounded-lg object-cover shrink-0" />
            : <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">{r.name.split(' ').map(w => w[0]).join('').slice(0,2)}</div>
          }
          <span className="font-medium text-foreground">{r.name}</span>
        </div>
      ),
    },
    { key: 'institution', label: 'Организация', render: r => <span className="text-muted-foreground">{r.institution ?? '—'}</span> },
    { key: 'field', label: 'Область', render: r => <span className="text-muted-foreground">{r.field ?? '—'}</span> },
    { key: 'email', label: 'Email', render: r => <span className="text-muted-foreground text-xs">{r.email ?? '—'}</span> },
    {
      key: 'featured',
      label: 'Избранный',
      render: r => (
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.featured ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'}`}>
          {r.featured ? 'Да' : 'Нет'}
        </span>
      ),
    },
  ]

  return (
    <AdminTable
      title="Авторы"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/authors/new"
      onDelete={handleDelete}
      onEditHref={r => `/admin/authors/${r.id}/edit`}
    />
  )
}
