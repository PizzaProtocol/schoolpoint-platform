import React, { useEffect, useState } from 'react';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface PendingMedia {
  id: number;
  storageKey: string;
  originalName: string;
  assetType: string;
  status: string;
  isDeleted: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const PendingMediaAdminPage: React.FC = () => {
  const { t } = useTranslation();
  const [items, setItems] = useState<PendingMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/media/assets/pending', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : Promise.reject('Failed')))
      .then((data: PendingMedia[]) => { setItems(data); setLoading(false); })
      .catch(() => { setError(t('error.load') || 'Load error'); setLoading(false); });
  }, [t]);

  const handleConfirm = async (key: string) => {
    try {
      const res = await fetch(`/api/admin/media/assets/pending/${encodeURIComponent(key)}/confirm-deletion`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        setItems(prev => prev.filter(i => i.storageKey !== key));
      } else {
        setError(t('error.confirm') || 'Confirm error');
      }
    } catch {
      setError(t('error.network') || 'Network error');
    }
  };

  if (loading) return <div>{t('loading') || 'Loading...'}</div>;
  if (error) return <div style={{ color: 'red' }}>{error}</div>;
  if (items.length === 0) return <div>{t('empty.pendingMedia') || 'No pending deletions'}</div>;

  return (
    <div>
      <h2>{t('admin.pendingMedia') || 'Pending media deletion'}</h2>
      <table border={1} cellPadding={8}>
        <thead>
          <tr>
            <th>Key</th><th>Name</th><th>Type</th><th>Status</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          {items.map(i => (
            <tr key={i.id}>
              <td><small>{i.storageKey}</small></td>
              <td>{i.originalName}</td>
              <td>{i.assetType}</td>
              <td>{i.status}</td>
              <td>
                <button onClick={() => {
                  if (window.confirm(t('confirm.delete') || 'Confirm irreversible deletion?')) {
                    handleConfirm(i.storageKey);
                  }
                }}>
                  {t('action.confirmDelete') || 'Confirm deletion'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
