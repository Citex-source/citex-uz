import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { journalsApi } from '../../lib/api'
import { JournalForm } from '../../pages/admin/JournalForm'
import { AdminSidebar } from '../../pages/admin/AdminSidebar'
import { Loader2 } from 'lucide-react'

export default function JournalEditPage() {
  const { id } = useParams()
  const [journal, setJournal] = useState(null)
  const [loading, setLoading] = useState(!!id)

  useEffect(() => {
    if (id) {
      journalsApi.get(id)
        .then(r => setJournal(r.data))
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

  return <JournalForm journal={journal} />
}
