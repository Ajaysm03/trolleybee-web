import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useData } from '../lib/DataContext';
import { useLanguage } from '../lib/LanguageContext';
import { ListDetail } from '../components/lists/ListDetail';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';

export function ListDetailPage() {
  const { listId } = useParams<{ listId: string }>();
  const navigate = useNavigate();
  const { lists, loading } = useData();
  const { language } = useLanguage();

  const list = lists.find(l => l.id === listId) ?? null;

  // If lists have loaded but the requested list doesn't exist, redirect
  useEffect(() => {
    if (!loading && lists.length > 0 && !list && listId) {
      navigate('/lists', { replace: true });
    }
  }, [list, lists, loading, listId, navigate]);

  if (!list) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-background">
        <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-16 h-16 object-contain mb-4" />
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      <ListDetail
        list={list}
        language={language}
        onBack={() => navigate('/lists')}
      />
    </div>
  );
}
