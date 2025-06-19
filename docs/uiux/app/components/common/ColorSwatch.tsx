
import React from 'react';

interface ColorSwatchProps {
  name: string;
  colorClass: string; // e.g., 'bg-brand-primary' or 'bg-bg-base dark:bg-slate-950'
  hexLight: string;
  hexDark?: string;
  tailwindClass: string; // e.g., 'brand.primary' or 'bg.base'
  description?: string;
  textColorClassLight?: string; // e.g., 'text-white'
  textColorClassDark?: string; // e.g., 'text-black' (text ON the swatch in dark mode)
}

const ColorSwatch: React.FC<ColorSwatchProps> = ({ 
  name, 
  colorClass, 
  hexLight, 
  hexDark, 
  tailwindClass, 
  description,
  textColorClassLight = 'text-white', // Default text color on swatch for light mode
  textColorClassDark = 'text-black'   // Default text color on swatch for dark mode
}) => {
  const [isCopied, setIsCopied] = React.useState(false);
  const [isDarkCopied, setIsDarkCopied] = React.useState(false);
  const [isTailwindCopied, setIsTailwindCopied] = React.useState(false);

  const copyToClipboard = (text: string, setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    navigator.clipboard.writeText(text).then(() => {
      setter(true);
      setTimeout(() => setter(false), 1500);
    });
  };

  // Determine text color for the swatch itself.
  // The colorClass prop now includes dark mode, so we need to apply appropriate text color for light and dark.
  const swatchFinalTextColor = `${textColorClassLight} ${hexDark ? `dark:${textColorClassDark}` : `dark:${textColorClassLight}`}`;


  return (
    <div className="border border-border-default dark:border-slate-700 rounded-xl overflow-hidden shadow-md">
      <div className={`${colorClass} ${swatchFinalTextColor} h-24 w-full flex items-center justify-center text-lg font-semibold p-4`}>
        {name}
      </div>
      <div className="p-4 bg-bg-subtle dark:bg-slate-900 space-y-2 text-sm">
        <div className="flex justify-between items-center">
          <span className="text-text-secondary dark:text-slate-400">Light:</span>
          <button 
            onClick={() => copyToClipboard(hexLight, setIsCopied)} 
            className="font-mono text-text-primary dark:text-slate-100 p-1 rounded hover:bg-bg-ui dark:hover:bg-slate-800"
            title="Copy hex code"
          >
            {isCopied ? 'Copied!' : hexLight}
          </button>
        </div>
        {hexDark && (
          <div className="flex justify-between items-center">
            <span className="text-text-secondary dark:text-slate-400">Dark:</span>
             <button 
              onClick={() => copyToClipboard(hexDark, setIsDarkCopied)} 
              className="font-mono text-text-primary dark:text-slate-100 p-1 rounded hover:bg-bg-ui dark:hover:bg-slate-800"
              title="Copy hex code"
            >
              {isDarkCopied ? 'Copied!' : hexDark}
            </button>
          </div>
        )}
        <div className="flex justify-between items-center">
          <span className="text-text-secondary dark:text-slate-400">Tailwind:</span>
          <button 
            onClick={() => copyToClipboard(tailwindClass, setIsTailwindCopied)}
            className="font-mono text-text-primary dark:text-slate-100 p-1 rounded hover:bg-bg-ui dark:hover:bg-slate-800"
            title="Copy Tailwind class"
          >
            {isTailwindCopied ? 'Copied!' : tailwindClass}
          </button>
        </div>
        {description && (
          <p className="text-xs text-text-secondary dark:text-slate-400 pt-1">{description}</p>
        )}
      </div>
    </div>
  );
};

export default ColorSwatch;