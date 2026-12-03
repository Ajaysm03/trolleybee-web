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
        <div className="flex items-center gap-3 mb-4">
          {/* AI sparkle mark: dark circle with a lime sparkle */}
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1C1C1E] flex items-center justify-center flex-shrink-0 shadow-sm">
            <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#DCF24A]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl text-foreground truncate leading-tight">{t('ai.title', language)}</h2>
            <p className="text-[11px] sm:text-xs text-muted-foreground">{t('ai.powered_by', language)}</p>
          </div>
        </div>

        {/* Section Tabs — glass segmented pill, scrollable on very small screens */}
        <div className="glass flex gap-1 sm:gap-1.5 rounded-full p-1 overflow-x-auto no-scrollbar">
          {sections.map((section) => (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={`flex-1 min-w-0 flex flex-col min-[420px]:flex-row items-center justify-center gap-0.5 min-[420px]:gap-1 sm:gap-1.5 py-2 sm:py-2.5 px-1 sm:px-3 rounded-full text-[11px] sm:text-xs font-medium leading-tight text-center transition-all ${
                activeSection === section.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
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
