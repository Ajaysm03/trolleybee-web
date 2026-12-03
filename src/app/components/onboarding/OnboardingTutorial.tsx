import React, { useState, useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OnboardScene, type OnboardSceneKey } from '../glass/OnboardScene';

const STORAGE_KEY = 'trolleybee-onboarding-complete';

interface OnboardingStep {
  /** Which Orchard Glass illustration plays above the text. */
  scene: OnboardSceneKey;
  title: string;
  description: string;
}

const STEPS: OnboardingStep[] = [
  {
    scene: 'welcome',
    title: 'Welcome to TrolleyBee!',
    description: 'Your smart grocery management app for the whole family. Let us show you around!',
  },
  {
    scene: 'quickadd',
    title: 'Smart Quick Add',
    description: 'Type naturally like "2kg rice and 1L milk" \u2014 we\'ll parse quantities, units, and add multiple items at once.',
  },
  {
    scene: 'voice',
    title: 'Voice Input',
    description: 'Tap the microphone button to add grocery items by speaking. Works in your selected language!',
  },
  {
    scene: 'swipe',
    title: 'Swipe Gestures',
    description: 'Swipe any item left to delete it, or swipe right to edit. Tap the quantity badge for a quick adjustment.',
  },
  {
    scene: 'budget',
    title: 'Budget Tracking',
    description: 'Set a budget for each list and watch your spending in real-time. Get warnings when you\'re going over!',
  },
  {
    scene: 'buyagain',
    title: 'Smart Suggestions',
    description: 'TrolleyBee learns your shopping patterns and suggests items you might need to buy again. Look for the "Buy Again" banner!',
  },
  {
    scene: 'family',
    title: 'Family Sharing',
    description: 'Share lists with family members and shop together in real-time. Everyone sees updates instantly!',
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

export function OnboardingTutorial({ open, onComplete }: OnboardingTutorialProps) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1); // 1 = forward, -1 = backward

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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/30 backdrop-blur-sm px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-0"
    >
      <motion.div
        initial={{ y: 24, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 24, scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="glass-strong rounded-[32px] w-full max-w-sm overflow-hidden shadow-[0_30px_70px_rgba(60,30,40,0.28)]"
      >
        {/* Skip button */}
        <div className="flex justify-end px-4 pt-4">
          <button
            onClick={handleSkip}
            className="flex items-center gap-1 px-3 h-8 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-[var(--glass-tile)] rounded-full transition-colors"
          >
            Skip
            <X className="w-3 h-3" />
          </button>
        </div>

        {/* Step content */}
        <div className="px-6 pb-5">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              initial={{ x: direction * 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -direction * 60, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="flex flex-col items-center text-center"
            >
              {/* Illustration — keyed on the step so its entrance animation replays */}
              <div className="-mt-2 mb-3 flex justify-center">
                <OnboardScene key={currentStep.scene} scene={currentStep.scene} scale={0.74} />
              </div>

              {/* Title */}
              <h2 className="font-display text-[28px] leading-[1.1] text-foreground mb-2">
                {currentStep.title}
              </h2>

              {/* Description */}
              <p className="text-sm text-muted-foreground leading-relaxed min-h-[4.5rem]">
                {currentStep.description}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Progress dots + navigation */}
        <div className="px-6 pb-6">
          {/* Dots */}
          <div className="flex items-center justify-center gap-1.5 mb-5">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => {
                  setDirection(i > step ? 1 : -1);
                  setStep(i);
                }}
                aria-label={`Go to step ${i + 1} of ${STEPS.length}`}
                aria-current={i === step ? 'step' : undefined}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === step
                    ? 'w-7 bg-[#1C1C1E] dark:bg-[#DCF24A]'
                    : i < step
                      ? 'w-2 bg-foreground/40'
                      : 'w-2 bg-foreground/15'
                }`}
              />
            ))}
          </div>

          {/* Buttons */}
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={goBack}
                className="h-14 px-6 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground text-sm font-medium hover:bg-[var(--glass)] transition-colors"
              >
                Back
              </button>
            )}
            <button
              onClick={goNext}
              className="flex-1 h-14 pl-6 pr-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover transition-all shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none flex items-center justify-between gap-3 active:scale-[0.98]"
            >
              <span>{isLastStep ? "Let's Go!" : 'Next'}</span>
              <span className="w-8 h-8 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0">
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
