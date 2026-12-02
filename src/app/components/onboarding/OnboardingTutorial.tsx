import React, { useState, useEffect } from 'react';
import { ShoppingCart, Mic, Hand, Users, IndianRupee, Sparkles, ChevronRight, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';

const STORAGE_KEY = 'trolleybee-onboarding-complete';

interface OnboardingStep {
  icon: React.ReactNode;
  title: string;
  description: string;
  color: string;
  bgColor: string;
}

const STEPS: OnboardingStep[] = [
  {
    icon: <img src={trolleyBeeLogo} alt="" className="w-12 h-12 object-contain" />,
    title: 'Welcome to TrolleyBee!',
    description: 'Your smart grocery management app for the whole family. Let us show you around!',
    color: 'text-primary',
    bgColor: 'bg-primary/10',
  },
  {
    icon: <ShoppingCart className="w-7 h-7 text-primary" />,
    title: 'Smart Quick Add',
    description: 'Type naturally like "2kg rice and 1L milk" \u2014 we\'ll parse quantities, units, and add multiple items at once.',
    color: 'text-primary',
    bgColor: 'bg-primary/10',
  },
  {
    icon: <Mic className="w-7 h-7 text-blue-500" />,
    title: 'Voice Input',
    description: 'Tap the microphone button to add grocery items by speaking. Works in your selected language!',
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    icon: <Hand className="w-7 h-7 text-purple-500" />,
    title: 'Swipe Gestures',
    description: 'Swipe any item left to delete it, or swipe right to edit. Tap the quantity badge for a quick adjustment.',
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
  },
  {
    icon: <IndianRupee className="w-7 h-7 text-green-500" />,
    title: 'Budget Tracking',
    description: 'Set a budget for each list and watch your spending in real-time. Get warnings when you\'re going over!',
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
  },
  {
    icon: <Sparkles className="w-7 h-7 text-amber-500" />,
    title: 'Smart Suggestions',
    description: 'TrolleyBee learns your shopping patterns and suggests items you might need to buy again. Look for the "Buy Again" banner!',
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
  },
  {
    icon: <Users className="w-7 h-7 text-teal-500" />,
    title: 'Family Sharing',
    description: 'Share lists with family members and shop together in real-time. Everyone sees updates instantly!',
    color: 'text-teal-500',
    bgColor: 'bg-teal-500/10',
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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm px-5"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        className="bg-card rounded-3xl shadow-2xl w-full max-w-sm border border-border overflow-hidden"
      >
        {/* Skip button */}
        <div className="flex justify-end p-3 pb-0">
          <button
            onClick={handleSkip}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
          >
            Skip
            <X className="w-3 h-3" />
          </button>
        </div>

        {/* Step content */}
        <div className="px-8 pt-2 pb-6">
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
              {/* Icon */}
              <div className={`w-20 h-20 rounded-2xl ${currentStep.bgColor} flex items-center justify-center mb-5`}>
                {currentStep.icon}
              </div>

              {/* Title */}
              <h2 className="text-xl font-bold text-foreground mb-2">
                {currentStep.title}
              </h2>

              {/* Description */}
              <p className="text-sm text-muted-foreground leading-relaxed min-h-[3.5rem]">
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
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step
                    ? 'w-6 bg-primary'
                    : i < step
                      ? 'w-1.5 bg-primary/40'
                      : 'w-1.5 bg-muted-foreground/20'
                }`}
              />
            ))}
          </div>

          {/* Buttons */}
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={goBack}
                className="flex-1 py-3 rounded-xl bg-muted text-foreground text-sm font-medium hover:bg-muted/80 transition-colors"
              >
                Back
              </button>
            )}
            <button
              onClick={goNext}
              className={`flex-1 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-all shadow-md flex items-center justify-center gap-1.5 active:scale-[0.98] ${
                step === 0 ? 'w-full' : ''
              }`}
            >
              {isLastStep ? (
                "Let's Go!"
              ) : (
                <>
                  Next
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
