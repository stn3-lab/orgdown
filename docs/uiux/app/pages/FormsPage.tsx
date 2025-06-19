
import React, { useState } from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { AlertCircle, Eye, EyeOff, Check, ChevronDown } from 'lucide-react';

interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  errorText?: string;
  leadingIcon?: React.ElementType;
  trailingIcon?: React.ElementType;
  onTrailingIconClick?: () => void;
}

const DemoTextInput: React.FC<TextInputProps> = ({
  label,
  helperText,
  errorText,
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  onTrailingIconClick,
  id,
  className,
  ...props
}) => {
  const inputBaseClasses = "h-10 w-full rounded-xl bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none transition-colors duration-150";
  const inputPadding = `${LeadingIcon ? 'pl-10' : 'px-4'} ${TrailingIcon ? 'pr-10' : 'px-4'}`; // px-4 is Tailwind's p-4 (1rem/16px)
  const focusClasses = "focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2";
  const errorClasses = errorText ? "!border-functional-error dark:!border-red-500 !ring-functional-error dark:!ring-red-500" : "";
  const disabledClasses = props.disabled ? "opacity-50 cursor-not-allowed bg-bg-subtle dark:bg-slate-900" : "";

  return (
    <div className={`w-full max-w-sm ${className}`}>
      <label htmlFor={id} className="block text-label font-medium text-text-primary dark:text-slate-100 mb-1">
        {label}
      </label>
      <div className="relative">
        {LeadingIcon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <LeadingIcon size={18} className={errorText ? "text-functional-error dark:text-red-500" : "text-text-secondary dark:text-slate-400"} />
          </div>
        )}
        <input
          id={id}
          className={`${inputBaseClasses} ${inputPadding} ${focusClasses} ${errorClasses} ${disabledClasses}`}
          {...props}
        />
        {TrailingIcon && (
          <div className="absolute inset-y-0 right-0 flex items-center">
            <button
              type="button"
              onClick={onTrailingIconClick}
              className="p-3 focus-visible:outline-none rounded-full"
              disabled={props.disabled}
              aria-label={label ? `Toggle visibility for ${label}` : "Toggle visibility"}
              style={{ minWidth: '44px', minHeight: '44px' }}
            >
              <TrailingIcon size={18} className={`${errorText ? "text-functional-error dark:text-red-500" : "text-text-secondary dark:text-slate-400 hover:text-text-primary dark:hover:text-slate-100" } ${props.disabled ? 'opacity-50' : ''}`}/>
            </button>
          </div>
        )}
      </div>
      {errorText && (
        <p className="mt-1 text-xs text-functional-error dark:text-red-500 flex items-center">
          <AlertCircle size={14} className="mr-1" />
          {errorText}
        </p>
      )}
      {!errorText && helperText && (
        <p className={`mt-1 text-xs ${props.disabled ? 'text-text-disabled dark:text-slate-600' : 'text-text-secondary dark:text-slate-400'}`}>{helperText}</p>
      )}
    </div>
  );
};

interface CheckboxProps {
  label: string;
  id: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  defaultChecked?: boolean;
}

const DemoCheckbox: React.FC<CheckboxProps> = ({ label, id, checked, onChange, disabled, defaultChecked }) => {
  const [internalChecked, setInternalChecked] = useState(defaultChecked || false);
  const isControlled = checked !== undefined;
  const currentChecked = isControlled ? checked : internalChecked;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) {
      setInternalChecked(event.target.checked);
    }
    if (onChange) {
      onChange(event.target.checked);
    }
  };

  return (
    <div className="flex items-center space-x-2">
      <input
        type="checkbox"
        id={id}
        checked={currentChecked}
        onChange={handleChange}
        disabled={disabled}
        className="peer sr-only"
      />
      <label
        htmlFor={id}
        className={`w-5 h-5 border border-border-default dark:border-slate-700 rounded-[4px] flex items-center justify-center cursor-pointer transition-all
                    peer-checked:bg-brand-primary peer-checked:border-brand-primary
                    peer-focus-visible:ring-2 peer-focus-visible:ring-brand-primary peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-slate-950
                    ${disabled ? 'opacity-50 cursor-not-allowed bg-bg-ui dark:bg-slate-800' : 'bg-bg-ui dark:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-500'}`}
      >
        {currentChecked && <Check size={14} className="text-white" />}
      </label>
      <label htmlFor={id} className={`text-sm text-text-primary dark:text-slate-100 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
        {label}
      </label>
    </div>
  );
};

interface RadioButtonProps {
  label: string;
  id: string;
  name: string;
  value: string;
  checked?: boolean;
  onChange?: (value: string) => void;
  disabled?: boolean;
  defaultChecked?: boolean;
}

const DemoRadioButton: React.FC<RadioButtonProps> = ({ label, id, name, value, checked, onChange, disabled, defaultChecked }) => {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (onChange) {
      onChange(event.target.value);
    }
  };

  return (
    <div className="flex items-center space-x-2">
      <input
        type="radio"
        id={id}
        name={name}
        value={value}
        checked={checked}
        onChange={handleChange}
        disabled={disabled}
        defaultChecked={defaultChecked}
        className="peer sr-only"
      />
      <label
        htmlFor={id}
        className={`w-5 h-5 border border-border-default dark:border-slate-700 rounded-full flex items-center justify-center cursor-pointer transition-all
                    peer-checked:bg-brand-primary peer-checked:border-brand-primary
                    peer-focus-visible:ring-2 peer-focus-visible:ring-brand-primary peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-slate-950
                    ${disabled ? 'opacity-50 cursor-not-allowed bg-bg-ui dark:bg-slate-800' : 'bg-bg-ui dark:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-500'}`}
      >
        {checked && <div className="w-2.5 h-2.5 bg-white rounded-full"></div>}
      </label>
      <label htmlFor={id} className={`text-sm text-text-primary dark:text-slate-100 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
        {label}
      </label>
    </div>
  );
};

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  label: string;
  id: string;
  options: SelectOption[];
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  helperText?: string;
}

const DemoSelect: React.FC<SelectProps> = ({ label, id, options, value, onChange, disabled, helperText }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedValue, setSelectedValue] = useState(value || (options.length > 0 ? options[0].value : ''));
  const selectedLabel = options.find(opt => opt.value === selectedValue)?.label || 'Select...';

  const baseClasses = "h-10 w-full rounded-xl bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none transition-colors duration-150 flex items-center justify-between px-4";
  const focusClasses = "focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2";
  const disabledClasses = disabled ? "opacity-50 cursor-not-allowed bg-bg-subtle dark:bg-slate-900" : "hover:border-slate-400 dark:hover:border-slate-500";


  return (
    <div className="w-full max-w-sm relative">
      <label htmlFor={id + "-button"} className="block text-label font-medium text-text-primary dark:text-slate-100 mb-1">
        {label}
      </label>
      <button
        id={id + "-button"}
        type="button"
        className={`${baseClasses} ${disabledClasses} ${isOpen ? 'border-brand-primary ring-1 ring-brand-primary border-2' : focusClasses}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span>{selectedLabel}</span>
        <ChevronDown size={18} className={`text-text-secondary dark:text-slate-400 transition-transform duration-200 ${isOpen ? 'transform rotate-180' : ''}`} />
      </button>
      {isOpen && !disabled && (
        <ul
          className="absolute z-10 mt-1 w-full bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-xl shadow-xl max-h-60 overflow-auto focus-visible:outline-none"
          role="listbox"
        >
          {options.map(option => (
            <li
              key={option.value}
              className={`h-10 px-4 flex items-center text-sm cursor-pointer
                          ${option.value === selectedValue
                            ? 'text-brand-primary font-semibold'
                            : 'text-text-primary dark:text-slate-100 hover:bg-bg-ui-hover dark:hover:bg-slate-700'}`}
              onClick={() => {
                setSelectedValue(option.value);
                if (onChange) onChange(option.value);
                setIsOpen(false);
              }}
              role="option"
              aria-selected={option.value === selectedValue}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
      {helperText && !disabled && (
        <p className="mt-1 text-xs text-text-secondary dark:text-slate-400">{helperText}</p>
      )}
       {disabled && helperText && (
        <p className="mt-1 text-xs text-text-disabled dark:text-slate-600">{helperText}</p>
      )}
    </div>
  );
};

interface ToggleProps {
  label: string;
  id: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  defaultChecked?: boolean;
}

const DemoToggle: React.FC<ToggleProps> = ({ label, id, checked, onChange, disabled, defaultChecked }) => {
  const [internalChecked, setInternalChecked] = useState(defaultChecked || false);
  const isControlled = checked !== undefined;
  const currentChecked = isControlled ? checked : internalChecked;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) {
      setInternalChecked(event.target.checked);
    }
    if (onChange) {
      onChange(event.target.checked);
    }
  };

  return (
    <div className="flex items-center space-x-3">
       <label htmlFor={id} className={`text-sm text-text-primary dark:text-slate-100 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
        {label}
      </label>
      <input
        type="checkbox"
        id={id}
        checked={currentChecked}
        onChange={handleChange}
        disabled={disabled}
        className="sr-only peer"
      />
      <button
        type="button"
        role="switch"
        aria-checked={currentChecked}
        onClick={() => !disabled && handleChange({ target: { checked: !currentChecked } } as any)}
        className={`relative inline-flex flex-shrink-0 h-[20px] w-[36px] border-2 border-transparent rounded-full cursor-pointer transition-colors ease-in-out duration-200
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950
                    ${currentChecked ? 'bg-brand-primary' : 'bg-bg-ui dark:bg-slate-700'}
                    ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        disabled={disabled}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm ring-0 transition ease-in-out duration-200
                      ${currentChecked ? 'translate-x-[16px]' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
};


const FormsPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [errorExampleValue, setErrorExampleValue] = useState('Invalid Data');

  const [checkboxState, setCheckboxState] = useState({ c1: true, c2: false });
  const [radioValue, setRadioValue] = useState('option1');
  const [selectValue, setSelectValue] = useState('react');
  const [toggleState, setToggleState] = useState({ t1: true, t2: false });

  const selectOptions = [
    { value: 'react', label: 'React Framework' },
    { value: 'vue', label: 'Vue.js' },
    { value: 'angular', label: 'Angular Platform' },
    { value: 'svelte', label: 'Svelte Compiler' },
  ];

  const inputAnatomy = [
    "Label: 12px Medium text (text-label font-medium) above the input.",
    "Input Area: Main text entry field.",
    "Helper/Error Text: 12px Regular text (text-xs) below for hints or validation."
  ];

  const inputSpecs = [
    { property: 'Height', value: '40px' },
    { property: 'Background', value: 'bg-bg-ui dark:bg-slate-800' },
    { property: 'Text Color', value: 'text-text-primary dark:text-slate-100' },
    { property: 'Border', value: '1px solid border-border-default dark:border-slate-700' },
    { property: 'Border Radius', value: 'rounded-xl (12px)' },
    { property: 'Padding', value: 'px-4 (16px), adjusted for icons' },
    { property: 'Font Style', value: '14px Regular (text-sm)' },
  ];

  const inputStates = [
    "Default: Standard appearance as per specs.",
    "Focus: Border becomes 2px solid Brand Blue. (`focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2`).",
    "Error State: Border becomes 1px solid Error Red (`!border-functional-error dark:!border-red-500`). Helper text also uses Error Red.",
    "Disabled State: Opacity 0.5, cursor-not-allowed, background (`bg-bg-subtle dark:bg-slate-900`)."
  ];

  return (
    <SectionShell title="Form Elements" description="Guidelines for input fields and other form controls (Guideline Section 10.2).">

      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Text Inputs</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Text inputs are fundamental for data entry. Their design prioritizes clarity and state indication.
        </p>
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-10">
          <DemoTextInput
            id="default-input"
            label="Default Input"
            placeholder="Enter text here"
            helperText="This is some helper text."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          />
          <DemoTextInput
            id="focused-input"
            label="Focused Input (click me)"
            placeholder="Focus to see border change"
            helperText="Focus state: 2px Brand Blue border."
          />
          <DemoTextInput
            id="error-input"
            label="Error Input"
            value={errorExampleValue}
            onChange={(e) => setErrorExampleValue(e.target.value)}
            errorText={!errorExampleValue.includes("valid") ? "This field has an error." : undefined}
            helperText="If data is invalid, error state appears."
          />
           <DemoTextInput
            id="disabled-input"
            label="Disabled Input"
            placeholder="Cannot be edited"
            value="Some uneditable text"
            disabled
            helperText="This input is disabled."
          />
          <DemoTextInput
            id="password-input"
            label="Password Input"
            type={showPassword ? "text" : "password"}
            placeholder="Enter password"
            helperText="Click the icon to toggle visibility."
            trailingIcon={showPassword ? EyeOff : Eye}
            onTrailingIconClick={() => setShowPassword(!showPassword)}
          />
          <DemoTextInput
            id="leading-icon-input"
            label="Input with Leading Icon"
            placeholder="Search..."
            leadingIcon={AlertCircle}
            helperText="Example of an icon on the left."
          />
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Checkboxes (10.2.1)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Square with 4px radius. Box size 20px. 8px spacing between control and label.
        </p>
        <div className="space-y-4">
          <DemoCheckbox id="cb-1" label="Option A (Checked)" checked={checkboxState.c1} onChange={c => setCheckboxState(s=>({...s, c1:c}))} />
          <DemoCheckbox id="cb-2" label="Option B (Unchecked)" checked={checkboxState.c2} onChange={c => setCheckboxState(s=>({...s, c2:c}))} />
          <DemoCheckbox id="cb-3" label="Option C (Focused)" defaultChecked />
          <DemoCheckbox id="cb-4" label="Option D (Disabled)" disabled defaultChecked />
          <DemoCheckbox id="cb-5" label="Option E (Disabled & Unchecked)" disabled />
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Radio Buttons (10.2.1)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Circular. Dot size 20px. 8px spacing between control and label.
        </p>
        <div className="space-y-4">
          <DemoRadioButton id="rb-opt1" name="radioGroup1" value="option1" label="Radio Option 1" checked={radioValue === 'option1'} onChange={setRadioValue} />
          <DemoRadioButton id="rb-opt2" name="radioGroup1" value="option2" label="Radio Option 2" checked={radioValue === 'option2'} onChange={setRadioValue} />
          <DemoRadioButton id="rb-opt3" name="radioGroup1" value="option3" label="Radio Option 3 (Focused)" checked={radioValue === 'option3'} onChange={setRadioValue} defaultChecked/>
          <DemoRadioButton id="rb-opt4" name="radioGroup1" value="option4" label="Radio Option 4 (Disabled)" disabled checked={radioValue === 'option4'} onChange={setRadioValue} defaultChecked/>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Select / Dropdown Menus (10.2.2)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Trigger style consistent with inputs. Menu uses Layer 3 shadow.
        </p>
        <div className="grid md:grid-cols-2 gap-x-8 gap-y-10">
          <DemoSelect
            id="select-1"
            label="Choose a Framework"
            options={selectOptions}
            value={selectValue}
            onChange={setSelectValue}
            helperText="Select one of the available options."
          />
          <DemoSelect
            id="select-2"
            label="Disabled Select"
            options={selectOptions}
            value={selectOptions[0].value}
            disabled
            helperText="This select menu is disabled."
          />
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Toggles / Switches (10.2.3)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Pill shape. Track: 36px x 20px. Slider: 16px diameter. Brand Blue when on.
        </p>
        <div className="space-y-6">
          <DemoToggle id="toggle-1" label="Enable Feature X" checked={toggleState.t1} onChange={c => setToggleState(s=>({...s, t1:c}))} />
          <DemoToggle id="toggle-2" label="Notifications" checked={toggleState.t2} onChange={c => setToggleState(s=>({...s, t2:c}))} />
          <DemoToggle id="toggle-3" label="Dark Mode (Focused)" defaultChecked />
          <DemoToggle id="toggle-4" label="Analytics (Disabled)" disabled defaultChecked />
          <DemoToggle id="toggle-5" label="Save History (Disabled & Off)" disabled />
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Input Anatomy (Text Inputs)</h3>
        <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
          {inputAnatomy.map(item => <li key={item} dangerouslySetInnerHTML={{ __html: item.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">$1</code>') }}></li>)}
        </ul>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Input Specifications (Text Inputs)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr><th className="py-2 px-3 font-medium">Property</th><th className="py-2 px-3 font-medium">Value</th></tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {inputSpecs.map(spec => (
                <tr key={spec.property} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-2 px-3 font-medium">{spec.property}</td>
                  <td className="py-2 px-3"><code className="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">{spec.value.replace(/\(#\w+\s\/\s#\w+\)/g, (match) => match.replace('bg-bg-ui', 'bg-bg-ui dark:bg-slate-800').replace('text-text-primary', 'text-text-primary dark:text-slate-100').replace('border-border-default', 'border-border-default dark:border-slate-700'))}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Input Interaction States (Text Inputs)</h3>
        <ul className="list-disc pl-5 space-y-2 text-small text-text-secondary dark:text-slate-400">
          {inputStates.map(note => <li key={note} dangerouslySetInnerHTML={{ __html: note.replace(/`([^`]+)`/g, (match, p1) => `<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">${p1.replace('dark:!border-red-500','dark:!border-red-500').replace('bg-bg-subtle', 'bg-bg-subtle dark:bg-slate-900')}</code>`) }}></li>)}
        </ul>
      </div>
    </SectionShell>
  );
};

export default FormsPage;
