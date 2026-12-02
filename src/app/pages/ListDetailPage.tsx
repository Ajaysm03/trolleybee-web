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
  const { lists, listsLoaded } = useData();
  const { language } = useLanguage();

  const list = lists.find(l => l.id === listId) ?? null;

  // Once lists have loaded, a missing list (deleted, other family, or the
  // family has no lists at all) means there's nothing to show — go back.
  useEffect(() => {
    if (listsLoaded && !list) {
      navigate('/lists', { replace: true });
    }
  }, [list, listsLoaded, navigate]);

  if (!list) {
    return (
      <div className="h-dvh flex flex-col items-center justify-center bg-background">
        <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-16 h-16 object-contain mb-4" />
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>
    );
  }

  return (
    // Phones: full width. Tablets in landscape / desktops: a centred, readable column.
    // h-dvh follows the mobile browser's moving address bar (h-screen can hide the bottom).
    <div className="h-dvh flex flex-col w-full max-w-3xl mx-auto lg:border-x lg:border-border">
      {/* key: remount per list so per-list state (sort, custom order, menus) never leaks between lists */}
      <ListDetail
        key={list.id}
        list={list}
        language={language}
        onBack={() => navigate('/lists')}
      />
    </div>
  );
}
