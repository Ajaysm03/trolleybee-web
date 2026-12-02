import { useEffect } from 'react';
import { useNavigate } from 'react-router';

export function useKeyboardShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    let gPressed = false;
    let gTimer: ReturnType<typeof setTimeout>;

    function handler(e: KeyboardEvent) {
      // Skip if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      // '/' — focus the quick-add input
      if (e.key === '/') {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>('[data-quick-add]');
        input?.focus();
        return;
      }

      // 'Escape' — blur focused input
      if (e.key === 'Escape') {
        (document.activeElement as HTMLElement)?.blur();
        return;
      }

      // 'g' then 'l' / 's' / 'a' — go to route
      if (e.key === 'g') {
        gPressed = true;
        gTimer = setTimeout(() => { gPressed = false; }, 1000);
        return;
      }
      if (gPressed && e.key === 'l') { navigate('/lists');     gPressed = false; clearTimeout(gTimer); return; }
      if (gPressed && e.key === 's') { navigate('/receipt');   gPressed = false; clearTimeout(gTimer); return; }
      if (gPressed && e.key === 'a') { navigate('/analytics'); gPressed = false; clearTimeout(gTimer); return; }
    }

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);
}
