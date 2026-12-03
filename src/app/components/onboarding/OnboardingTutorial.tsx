import React, { useState, useEffect } from 'react';
import { ArrowRight, Check, ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OnboardScene, type OnboardSceneKey } from '../glass/OnboardScene';
import { GlassField } from '../glass/GlassField';

const STORAGE_KEY = 'trolleybee-onboarding-complete';

interface OnboardingStep {
  /** Which Orchard Glass illustration plays above the text. */
  scene: OnboardSceneKey;
  /** Short lime chip above the title. */
  tag: string;
  title: string;
  description: string;
}

/* Wording follows the GlassOnboarding design. */
const STEPS: OnboardingStep[] = [
  {
    scene: 'welcome',
    tag: 'Welcome',
    title: 'Groceries, sorted together.',
    description: 'TrolleyBee keeps the whole family\u2019s shopping in one place. Here\u2019s a quick look around.',
  },
  {
    scene: 'quickadd',
    tag: 'Quick add',
    title: 'Type it the way you\u2019d say it.',
    description: 'Write \u201c2 kg rice and 1 L milk\u201d and we split it into separate items, with quantities and units.',
  },
  {
    scene: 'voice',
    tag: 'Voice',
    title: 'Just say what you need.',
    description: 'Tap the mic and speak. It works in the language you picked in Settings.',
  },
  {
    scene: 'swipe',
    tag: 'Gestures',
    title: 'Swipe to tidy up.',
    description: 'Swipe an item left to delete it, or right to edit it. Tap the quantity to change it quickly.',
  },
  {
    scene: 'budget',
    tag: 'Budget',
    title: 'Stay under budget.',
    description: 'Set a budget for each list and watch the total as you shop. We warn you before you go over.',
  },
  {
    scene: 'buyagain',
    tag: 'Smart suggestions',
    title: 'Never forget the usuals.',
    description: 'TrolleyBee learns what you buy often and suggests it again. Look for the Buy again banner.',
  },
  {
    scene: 'family',
    tag: 'Family sharing',
    title: 'Shop together, live.',
    description: 'Share a list with the family. When someone ticks an item, everyone sees it straight away.',
  },
];

export function useOnboarding() {
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    try {
      const completed = localStorage.getItem(STORAGE_KEY);
      if (!completed) {
        // Small delay to let the page render first
        const timer = setTimeout(() => setShowOnboarding(true), 800);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, []);

  const completeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(STORAGE_KEY, 'true');
    } catch {}
  };

  return { showOnboarding, completeOnboarding };
}

interface OnboardingTutorialProps {
  open: boolean;
  onComplete: () => void;
}

/** Scale the 390x330 scene so the scene and the bottom card both fit on short phones. */
function useSceneScale() {
  const calc = () => {
    if (typeof window === 'undefined') return 1;
    const byHeight = (window.innerHeight - 440) / 330;
    return Math.max(0.55, Math.min(1, byHeight));
  };
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    const onResize = () => setScale(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}

/** Full-screen Orchard Glass walkthrough (GlassOnboarding design). */
export function OnboardingTutorial({ open, onComplete }: OnboardingTutorialProps) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1); // 1 = forward, -1 = backward
  const sceneScale = useSceneScale();

  const isLastStep = step === STEPS.length - 1;
  const currentStep = STEPS[step];

  const goNext = () => {
    if (isLastStep) {
      onComplete();
    } else {
      setDirection(1);
      setStep(prev => prev + 1);
    }
  };

  const goBack = () => {
    if (step > 0) {
      setDirection(-1);
      setStep(prev => prev - 1);
    }
  };

  const handleSkip = () => {
    onComplete();
  };

  if (!open) return null;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="TrolleyBee tour"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] overflow-hidden bg-background"
    >
      <GlassField />

      <div className="relative z-10 h-full w-full max-w-[440px] mx-auto flex flex-col px-4 pt-[max(40px,env(safe-area-inset-top))] pb-[max(48px,env(safe-area-inset-bottom))]">
        {/* Top bar: back, step count, skip */}
        <div className="flex items-center justify-between -mr-1">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            aria-disabled={step === 0}
            className={`w-11 h-11 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl text-foreground flex items-center justify-center transition-opacity ${step === 0 ? 'opacity-40 cursor-default' : 'hover:bg-[var(--glass-strong)]'}`}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <span className="h-8 px-3.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center text-[13px] font-medium text-foreground">
            {step + 1} of {STEPS.length}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            className="h-11 px-3 flex items-center text-[15px] font-medium text-foreground/80 hover:text-foreground"
          >
            Skip
          </button>
        </div>

        {/* Illustration — keyed on the step so its entrance animation replays */}
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <OnboardScene key={currentStep.scene} scene={currentStep.scene} scale={sceneScale} />
        </div>

        {/* Glass card with the step text, dots and Next */}
        <section aria-live="polite" className="glass rounded-[34px] px-[22px] pt-6 pb-5 glass-rise">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              initial={{ x: direction * 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -direction * 40, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeInOut' }}
              className="flex flex-col items-start gap-3"
            >
              <span className="h-7 px-3 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center text-xs font-semibold tracking-[0.02em]">
                {currentStep.tag}
              </span>
              <h2 className="text-[32px] leading-[1.08] font-light tracking-[-0.02em] text-foreground">
                {currentStep.title}
              </h2>
              <p className="text-[15px] leading-normal text-muted-foreground min-h-[4.5em]">
                {currentStep.description}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="mt-5 flex items-center justify-between gap-3">
            {/* Progress dots — each one jumps to its step */}
            <div className="flex items-center gap-1.5 -ml-1">
              {STEPS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setDirection(i > step ? 1 : -1);
                    setStep(i);
                  }}
                  aria-label={`Go to step ${i + 1} of ${STEPS.length}`}
                  aria-current={i === step ? 'step' : undefined}
                  className="h-6 flex items-center px-0.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      i === step ? 'w-6 bg-foreground' : 'w-1.5 bg-foreground/25'
                    }`}
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={goNext}
              className="shrink-0 h-[52px] pl-5 pr-1.5 rounded-full bg-primary text-primary-foreground text-[15px] font-medium flex items-center gap-3 hover:bg-primary-hover active:scale-[0.98] transition-all"
            >
              <span>{isLastStep ? 'Start shopping' : 'Next'}</span>
              <span className="w-10 h-10 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center">
                {isLastStep ? <Check className="w-[18px] h-[18px]" aria-hidden="true" /> : <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />}
              </span>
            </button>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
