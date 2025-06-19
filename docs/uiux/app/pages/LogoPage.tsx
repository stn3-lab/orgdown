
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';

const LogoDisplay: React.FC<{ src: string; alt: string; dimensions: string; notes?: string }> = ({ src, alt, dimensions, notes }) => (
  <div className="bg-bg-subtle dark:bg-slate-900 p-4 rounded-lg shadow-md text-center">
    <img src={src} alt={alt} className="mx-auto mb-2 border border-border-default dark:border-slate-700 max-w-[256px] max-h-[256px]" style={{ backgroundColor: 'var(--color-brand-primary, #2563EB)' }} />
    <p className="text-small font-semibold text-text-primary dark:text-slate-100">{alt}</p>
    <p className="text-xs text-text-secondary dark:text-slate-400">{dimensions}</p>
    {notes && <p className="text-xs text-text-secondary dark:text-slate-400 mt-1">{notes}</p>}
  </div>
);


const LogoPage: React.FC = () => {
  const logos = [
    { src: '/assets/logo/logo-app-512.svg', alt: 'logo-app-512.svg', dimensions: '512x512px', notes: 'App Icon. Rounded 96px.' },
    { src: '/assets/logo/logo-splash-256.svg', alt: 'logo-splash-256.svg', dimensions: '256x256px', notes: 'Splash Screen. Rounded 48px.' },
    { src: '/assets/logo/logo-navbar-48.svg', alt: 'logo-navbar-48.svg', dimensions: '48x48px', notes: 'Navbar/Sidebar. Rounded 10px.' },
    { src: '/assets/logo/logo-navbar-32.svg', alt: 'logo-navbar-32.svg', dimensions: '32x32px', notes: 'Navbar/Sidebar. Rounded 6px.' },
    { src: '/assets/logo/logo-about-256.svg', alt: 'logo-about-256.svg', dimensions: '256x256px', notes: 'About Page. Rounded 48px.' },
    { src: '/assets/logo/logo-about-128.svg', alt: 'logo-about-128.svg', dimensions: '128x128px', notes: 'About Page. Rounded 24px.' },
  ];

  const logoDonts = [
    "Do not stretch, distort, or rotate the logo.",
    "Do not change the logo color (use only brand blue and white).",
    "Do not add shadows, outlines, or gradients.",
    "Do not overlay other elements on the logo.",
  ];

  return (
    <SectionShell title="Logo Usage" description="Guidelines for using the OrgDown logo in various application contexts. Placeholder SVGs are used for demonstration.">
      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Logo Assets</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          All logo assets are stored in <code className="font-content-mono bg-bg-subtle dark:bg-slate-900 text-xs p-1 rounded">public/assets/logo/</code>. Prefer SVG for scalability.
          These are simplified placeholder SVGs. The actual design would be a white "OD" on a brand blue background with specified corner rounding.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {logos.map(logo => <LogoDisplay key={logo.src} {...logo} />)}
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Logo Don'ts</h3>
        <ul className="list-disc pl-5 space-y-1 text-body text-text-secondary dark:text-slate-400 bg-bg-subtle dark:bg-slate-900 p-4 rounded-lg shadow-md">
          {logoDonts.map(dont => <li key={dont}>{dont}</li>)}
        </ul>
      </div>
    </SectionShell>
  );
};

export default LogoPage;