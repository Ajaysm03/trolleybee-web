import { useEffect } from 'react';
import { useNavigate } from 'react-router';

export function useKeyboardShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    let gPressed = false;
    let gTimer: ReturnType<typeof setTimeout> | undefined;

    function isEditable(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable
      );
    }

    function handler(e: KeyboardEvent) {
      // Leave browser/OS shortcuts (Cmd/Ctrl/Alt + key) alone.
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // 'Escape' — blur the focused field (must run before the "typing" check below)
      if (e.key === 'Escape') {
        if (isEditable(e.target)) (e.target as HTMLElement).blur();
        return;
      }

      // Skip if the user is typing in a field
      if (isEditable(e.target)) return;

      // '/' — focus the quick-add input
      if (e.key === '/') {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>('[data-quick-add]');
        input?.focus();
        return;
      }

      // 'g' then 'l' / 's' / 'a' — go to route
      if (e.key === 'g') {
        gPressed = true;
        clearTimeout(gTimer);
        gTimer = setTimeout(() => { gPressed = false; }, 1000);
        return;
      }
      if (gPressed && e.key === 'l') { navigate('/lists');     gPressed = false; clearTimeout(gTimer); return; }
      if (gPressed && e.key === 's') { navigate('/receipt');   gPressed = false; clearTimeout(gTimer); return; }
      if (gPressed && e.key === 'a') { navigate('/analytics'); gPressed = false; clearTimeout(gTimer); return; }
    }

    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('keydown', handler);
      clearTimeout(gTimer);
    };
  }, [navigate]);
}
