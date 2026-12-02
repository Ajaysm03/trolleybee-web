import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { BudgetAdvisorCard } from './BudgetAdvisorCard';
import { NutritionInsightsCard } from './NutritionInsightsCard';
import { ExpiryTrackerCard } from './ExpiryTrackerCard';

export function AiHubPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [activeSection, setActiveSection] = useState<'budget' | 'nutrition' | 'expiry'>('budget');
  const familyGroupId = user?.family_group_id;

  const sections = [
    { id: 'budget' as const, label: t('ai.budget_advisor', language), emoji: '💰' },
    { id: 'nutrition' as const, label: t('ai.nutrition', language), emoji: '🥗' },
    { id: 'expiry' as const, label: t('ai.expiry', language), emoji: '⏰' },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Header — constrained for large screens */}
      <div className="px-4 sm:px-6 pt-4 pb-2 w-full max-w-3xl mx-auto">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-foreground truncate">{t('ai.title', language)}</h2>
            <p className="text-[11px] sm:text-xs text-muted-foreground">{t('ai.powered_by', language)}</p>
          </div>
        </div>

        {/* Section Tabs — scrollable on very small screens */}
        <div className="flex gap-1 sm:gap-1.5 bg-muted/50 rounded-xl p-1 overflow-x-auto no-scrollbar">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`flex-1 min-w-0 flex flex-col min-[420px]:flex-row items-center justify-center gap-0.5 min-[420px]:gap-1 sm:gap-1.5 py-2 sm:py-2.5 px-1 sm:px-3 rounded-lg text-[11px] sm:text-xs font-medium leading-tight text-center transition-all ${
                activeSection === section.id
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="flex-shrink-0">{section.emoji}</span>
              {/* Narrow phones: emoji above the name and the name may wrap, so it is never cut off */}
              <span className="min-[420px]:truncate">{section.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Content — constrained for large screens */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-4">
        <div className="w-full max-w-3xl mx-auto">
          {activeSection === 'budget' && (
            <BudgetAdvisorCard familyGroupId={familyGroupId} language={language} />
          )}
          {activeSection === 'nutrition' && (
            <NutritionInsightsCard familyGroupId={familyGroupId} language={language} />
          )}
          {activeSection === 'expiry' && (
            <ExpiryTrackerCard familyGroupId={familyGroupId} language={language} />
          )}
        </div>
      </div>
    </div>
  );
}
