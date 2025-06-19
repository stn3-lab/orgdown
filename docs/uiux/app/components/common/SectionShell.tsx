
import React from 'react';

interface SectionShellProps {
  title?: string; // Title is now optional
  description?: string; // Description is now optional
  children: React.ReactNode;
}

const SectionShell: React.FC<SectionShellProps> = ({ title, description, children }) => {
  return (
    <div className="flex flex-col h-full">
      {/* Conditionally render the header only if a title is provided */}
      {title && (
        <header className="mb-8 flex-shrink-0">
          <h2 className="text-h2-m md:text-h2-d font-semibold text-text-primary dark:text-slate-100">
            {title}
          </h2>
          {description && (
            <p className="text-body text-text-secondary dark:text-slate-400 mt-1">
              {description}
            </p>
          )}
        </header>
      )}
      <div className="flex-grow flex flex-col">
        {children}
      </div>
    </div>
  );
};

export default SectionShell;
