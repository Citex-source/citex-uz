import { useEffect, useState } from 'react'
import { organizationsApi } from '../../lib/api'
import { AdminTable } from '../../pages/admin/AdminTable'
import toast from 'react-hot-toast'

export default function AdminOrganizationsPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    organizationsApi.list()
      .then(r => { const d = r.data; setItems(Array.isArray(d) ? d : d.organizations ?? d.data ?? []) })
      .catch((err) => { console.error('OrganizationsListPage load error:', err); toast.error('Ошибка загрузки') })
      .finally(() => setLoading(false))
  }, [])

  const columns = [
    { key: 'name', label: 'Название', render: r => <span className="font-medium text-foreground">{r.name}</span> },
    { key: 'type', label: 'Тип', render: r => <span className="text-muted-foreground">{r.type ?? '—'}</span> },
    { key: 'country', label: 'Страна', render: r => <span className="text-muted-foreground">{r.country ?? '—'}</span> },
    {
      key: 'website', label: 'Сайт',
      render: r => r.website
        ? <a href={r.website} target="_blank" rel="noreferrer" className="text-primary text-xs hover:underline truncate max-w-[160px] block">{r.website}</a>
        : <span className="text-muted-foreground">—</span>,
    },
  ]

  async function handleDelete(id) {
    try {
      await organizationsApi.delete(id)
      setItems(prev => prev.filter(i => i.id !== id))
      toast.success('Организация удалена')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Ошибка удаления организации')
    }
  }

  return (
    <AdminTable
      title="Организации"
      items={items}
      columns={columns}
      loading={loading}
      createHref="/admin/organizations/new"
      onDelete={handleDelete}
      onEditHref={r => `/admin/organizations/${r.id}/edit`}
    />
  )
}
