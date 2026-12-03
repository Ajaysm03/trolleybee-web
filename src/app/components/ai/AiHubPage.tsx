import React, { useState } from 'react';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { BudgetAdvisorCard } from './BudgetAdvisorCard';
import { NutritionInsightsCard } from './NutritionInsightsCard';
import { ExpiryTrackerCard } from './ExpiryTrackerCard';

type Section = 'budget' | 'nutrition' | 'expiry';

export function AiHubPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [activeSection, setActiveSection] = useState<Section>('budget');
  const familyGroupId = user?.family_group_id;

  const sections: Array<{ id: Section; label: string }> = [
    { id: 'budget', label: t('ai.budget_advisor', language) },
    { id: 'nutrition', label: t('ai.nutrition', language) },
    { id: 'expiry', label: t('ai.expiry', language) },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pt-2 pb-6 flex flex-col gap-3.5">
      {/* Title */}
      <div className="px-1">
        <h1 className="page-title m-0">{t('ai.title', language)}</h1>
        <p className="page-sub mt-1">{t('ai.powered_by', language)}</p>
      </div>

      {/* 3-tab pill switcher — the active tab is ink */}
      <div
        role="tablist"
        aria-label={t('ai.title', language)}
        className="flex p-1 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] backdrop-blur-xl"
      >
        {sections.map((section) => {
          const on = activeSection === section.id;
          return (
            <button
              key={section.id}
              type="button"
              role="tab"
              id={`ai-tab-${section.id}`}
              aria-selected={on}
              aria-controls="ai-tab-panel"
              onClick={() => setActiveSection(section.id)}
              // Labels may wrap to two lines on narrow phones so they are never cut off
              className={`flex-1 min-w-0 h-11 px-2 rounded-full text-[13px] min-[400px]:text-[15px] font-medium leading-tight text-center transition-colors duration-200 ${
                on ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-[var(--glass-tile)]'
              }`}
            >
              {section.label}
            </button>
          );
        })}
      </div>

      <div id="ai-tab-panel" role="tabpanel" aria-labelledby={`ai-tab-${activeSection}`} className="flex flex-col gap-3.5">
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
  );
}
