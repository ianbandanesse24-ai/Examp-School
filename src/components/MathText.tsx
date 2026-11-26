import React, { useEffect, useRef } from 'react';
import katex from 'katex';

interface KatexNodeProps {
  tex: string;
  displayMode: boolean;
}

const KatexNode: React.FC<KatexNodeProps> = ({ tex, displayMode }) => {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    katex.render(tex, ref.current, {
      displayMode,
      throwOnError: false,
      trust: false,
      strict: false,
    });
  }, [tex, displayMode]);

  return (
    <span
      ref={ref}
      className={displayMode ? 'my-2 block overflow-x-auto text-center' : 'inline-block align-middle'}
    />
  );
};

interface MathTextProps {
  text: string;
  className?: string;
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  // Pisahkan teks biasa dengan blok $$...$$ atau inline $...$
  const tokenRegex = /(\$\$[\s\S]+?\$\$|\$[^\n$]+?\$)/g;
  const parts = text.split(tokenRegex);

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {parts.map((part, idx) => {
        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          return <KatexNode key={idx} tex={part.slice(2, -2).trim()} displayMode={true} />;
        }
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          return <KatexNode key={idx} tex={part.slice(1, -1).trim()} displayMode={false} />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
