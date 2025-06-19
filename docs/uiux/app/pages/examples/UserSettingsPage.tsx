
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { User, Palette, Edit3, Zap, Bell, Shield } from 'lucide-react';

// Simplified local components for this page, borrowing styles from FormsPage
interface FormRowProps {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  description?: string;
}
const FormRow: React.FC<FormRowProps> = ({ label, htmlFor, children, description }) => (
  <div className="py-4 border-b border-border-subtle dark:border-slate-800 last:border-b-0">
    <div className="flex flex-col sm:flex-row justify-between sm:items-center">
      <label htmlFor={htmlFor} className="block text-body font-medium text-text-primary dark:text-slate-100 mb-1 sm:mb-0">
        {label}
      </label>
      <div className="sm:w-3/5 md:w-1/2">
        {children}
      </div>
    </div>
    {description && <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 sm:text-right sm:pl-[40%]">{description}</p>}
  </div>
);

// DemoTextInput based on FormsPage
const DemoTextInput: React.FC<any> = ({ id, ...props }) => (
  <input
    id={id}
    className="h-10 w-full rounded-xl bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2 px-4 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-bg-subtle dark:disabled:bg-slate-900"
    {...props}
  />
);

// DemoSelect based on FormsPage
const DemoSelect: React.FC<any> = ({ id, options, value, onChange, disabled }) => (
  <select
    id={id}
    value={value}
    onChange={e => onChange(e.target.value)}
    disabled={disabled}
    className="h-10 w-full rounded-xl bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2 px-3 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
  >
    {options.map((opt: any) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
  </select>
);

// DemoToggle based on FormsPage
const DemoToggle: React.FC<any> = ({ id, checked, onChange, disabled, label }) => (
    <div className="flex items-center justify-end space-x-3">
        {label && <span className={`text-sm text-text-primary dark:text-slate-100 ${disabled ? 'opacity-50' : ''}`}>{label}</span>}
        <input type="checkbox" id={id} checked={checked} onChange={e => onChange(e.target.checked)} disabled={disabled} className="sr-only peer" />
        <button
            type="button" role="switch" aria-checked={checked}
            onClick={() => !disabled && onChange(!checked)}
            className={`relative inline-flex flex-shrink-0 h-[20px] w-[36px] border-2 border-transparent rounded-full cursor-pointer transition-colors ease-in-out duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 ${checked ? 'bg-brand-primary' : 'bg-bg-ui dark:bg-slate-700'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            disabled={disabled}
        >
            <span aria-hidden="true" className={`pointer-events-none inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm ring-0 transition ease-in-out duration-200 ${checked ? 'translate-x-[16px]' : 'translate-x-0'}`} />
        </button>
    </div>
);

const UserSettingsPage: React.FC = () => {
  const [username, setUsername] = useState('JaneDoe');
  const [contentFont, setContentFont] = useState('Inter');
  const [lineLength, setLineLength] = useState('Medium');
  const [autoSave, setAutoSave] = useState(true);
  const [aiSuggestions, setAiSuggestions] = useState(true);

  const fontOptions = [
    { value: 'Inter', label: 'Inter (Clarity & Universal)' },
    { value: 'SourceSerifPro', label: 'Source Serif Pro (Immersive Reading)' },
    { value: 'JetBrainsMono', label: 'JetBrains Mono (Structured Thinking)' },
  ];

  const lineLengthOptions = [
    { value: 'Narrow', label: 'Narrow (45-60 chars)'},
    { value: 'Medium', label: 'Medium (65-75 chars)'},
    { value: 'Wide', label: 'Wide (80-90 chars)'},
  ];

  const settingSections = [
    {
      title: 'Profile',
      icon: User,
      fields: [
        { label: 'Username', type: 'text', value: username, onChange: setUsername, id: 'username-input', description: "Your public display name." },
        { label: 'Email Address', type: 'text', value: 'jane.doe@example.com', id: 'email-input', disabled: true, description: "Email cannot be changed." },
      ]
    },
    {
      title: 'Appearance',
      icon: Palette,
      fields: [
        { label: 'Content Font', type: 'select', value: contentFont, onChange: setContentFont, id: 'font-select', options: fontOptions, description: "Choose the default font for your notes." },
        // Theme (Light/Dark) is handled globally, so just a note here
        { label: 'Theme', type: 'info', value: 'Light/Dark mode is controlled globally via the toggle in the sidebar.', id: 'theme-info' },
      ]
    },
    {
      title: 'Editor Settings',
      icon: Edit3,
      fields: [
        { label: 'Line Length (Measure)', type: 'select', value: lineLength, onChange: setLineLength, id: 'linelength-select', options: lineLengthOptions, description: "Optimal line width for reading comfort in notes." },
        { label: 'Auto-save Notes', type: 'toggle', value: autoSave, onChange: setAutoSave, id: 'autosave-toggle', description: "Automatically save changes as you type." },
      ]
    },
     {
      title: 'AI Features',
      icon: Zap,
      fields: [
        { label: 'Enable AI Suggestions', type: 'toggle', value: aiSuggestions, onChange: setAiSuggestions, id: 'aisuggest-toggle', description: "Get AI-powered suggestions for tags, links, etc." },
        { label: 'AI Model Preference', type: 'select', value: 'gemini-2.5-flash', id: 'aimodel-select', options: [{value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Balanced)'}, {value: 'gemini-pro', label: 'Gemini Pro (Higher Quality - Slower)'}], disabled: !aiSuggestions, description: "Select your preferred AI model (if applicable)." },
      ]
    },
  ];

  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-4 sm:p-6">
        {settingSections.map(section => (
          <div key={section.title} className="mb-8 last:mb-0">
            <h3 className="text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-3 flex items-center">
              <section.icon size={22} className="mr-2 text-brand-primary" />
              {section.title}
            </h3>
            <div className="bg-bg-base dark:bg-slate-950 p-4 rounded-lg border border-border-default dark:border-slate-700">
              {section.fields.map(field => (
                <FormRow key={field.id} label={field.label} htmlFor={field.id} description={field.description}>
                  {field.type === 'text' && <DemoTextInput id={field.id} type="text" value={field.value} onChange={(e:any) => field.onChange(e.target.value)} disabled={field.disabled} placeholder={field.placeholder}/>}
                  {field.type === 'select' && <DemoSelect id={field.id} options={field.options} value={field.value} onChange={field.onChange} disabled={field.disabled} />}
                  {field.type === 'toggle' && <DemoToggle id={field.id} checked={field.value} onChange={field.onChange} disabled={field.disabled} />}
                  {field.type === 'info' && <p className="text-sm text-text-secondary dark:text-slate-400 text-right">{field.value}</p>}
                </FormRow>
              ))}
            </div>
          </div>
        ))}

        <div className="mt-8 flex justify-end">
          <button
            className="h-10 px-6 rounded-full text-sm font-semibold bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
          >
            Save All Settings
          </button>
        </div>
      </div>
    </SectionShell>
  );
};

export default UserSettingsPage;
