import React, { forwardRef, useImperativeHandle, useRef, useCallback } from 'react';
import { cn } from '../../lib/utils';

interface AutoResizingTextareaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'style'> {
  maxRows?: number;
  onEnterSubmit?: () => void;
}

export interface AutoResizingTextareaRef {
  textarea: HTMLTextAreaElement | null;
}

export const AutoResizingTextarea = forwardRef<AutoResizingTextareaRef, AutoResizingTextareaProps>(
  ({ className, maxRows = 4, onEnterSubmit, onKeyDown, ...props }, ref) => {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const isComposingRef = useRef(false);

    useImperativeHandle(ref, () => ({
      textarea: textareaRef.current,
    }));

    const resize = useCallback(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const singleRowHeight = 38;
      const maxHeight = singleRowHeight * maxRows;
      el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    }, [maxRows]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey && !isComposingRef.current) {
          e.preventDefault();
          onEnterSubmit?.();
        }
        onKeyDown?.(e);
      },
      [onEnterSubmit, onKeyDown],
    );

    return (
      <textarea
        ref={textareaRef}
        rows={1}
        className={cn(
          'flex w-full resize-none rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 transition-all',
          className,
        )}
        onInput={resize}
        onKeyDown={handleKeyDown}
        onCompositionStart={() => { isComposingRef.current = true; }}
        onCompositionEnd={() => { isComposingRef.current = false; }}
        style={{ overflow: 'hidden', minHeight: '38px' }}
        {...props}
      />
    );
  },
);

AutoResizingTextarea.displayName = 'AutoResizingTextarea';
