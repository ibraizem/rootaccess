import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Copy, Check } from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-700/80 hover:bg-slate-600 text-slate-300 hover:text-white transition-all opacity-0 group-hover:opacity-100"
      title="Copier le code"
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className }) => {
  return (
    <div className={`prose prose-sm dark:prose-invert max-w-none ${className || ''}`}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className: codeClassName, children, ...props }) {
            const match = /language-(\w+)/.exec(codeClassName || '');
            const codeString = String(children).replace(/\n$/, '');

            if (match) {
              return (
                <div className="relative group my-3 rounded-xl overflow-hidden border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between px-4 py-1.5 bg-slate-800 border-b border-slate-700/60">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">{match[1]}</span>
                  </div>
                  <div className="relative">
                    <SyntaxHighlighter
                      style={oneDark}
                      language={match[1]}
                      PreTag="div"
                      customStyle={{
                        margin: 0,
                        borderRadius: 0,
                        padding: '1rem',
                        fontSize: '0.75rem',
                        lineHeight: '1.5',
                        background: '#1e293b',
                      }}
                    >
                      {codeString}
                    </SyntaxHighlighter>
                    <CopyButton text={codeString} />
                  </div>
                </div>
              );
            }

            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-pink-600 dark:text-pink-400 text-[0.8em] font-mono font-medium"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          h1({ children }) {
            return <h1 className="text-lg font-black text-slate-900 dark:text-white mt-4 mb-2">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="text-base font-bold text-slate-900 dark:text-white mt-3 mb-1.5">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-2 mb-1">{children}</h3>;
          },
          p({ children }) {
            return <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 mb-2">{children}</p>;
          },
          ul({ children }) {
            return <ul className="list-disc list-inside space-y-0.5 mb-2 text-xs text-slate-700 dark:text-slate-300">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="list-decimal list-inside space-y-0.5 mb-2 text-xs text-slate-700 dark:text-slate-300">{children}</ol>;
          },
          li({ children }) {
            return <li className="leading-relaxed">{children}</li>;
          },
          blockquote({ children }) {
            return (
              <blockquote className="border-l-3 border-primary-400 pl-3 my-2 text-xs text-slate-600 dark:text-slate-400 italic">
                {children}
              </blockquote>
            );
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary-600 dark:text-primary-400 underline underline-offset-2 hover:text-primary-500"
              >
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-2 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                <table className="w-full text-xs">{children}</table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-slate-50 dark:bg-slate-800/50">{children}</thead>;
          },
          th({ children }) {
            return <th className="px-3 py-1.5 text-left font-bold text-slate-700 dark:text-slate-300">{children}</th>;
          },
          td({ children }) {
            return <td className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800">{children}</td>;
          },
          hr() {
            return <hr className="my-3 border-slate-200/60 dark:border-slate-700/60" />;
          },
          strong({ children }) {
            return <strong className="font-bold text-slate-900 dark:text-white">{children}</strong>;
          },
          em({ children }) {
            return <em className="italic text-slate-600 dark:text-slate-400">{children}</em>;
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  );
};

export default MarkdownRenderer;
