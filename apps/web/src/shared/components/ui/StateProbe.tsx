import type { CSSProperties } from 'react';
import {
  chromeButtonClass,
  documentTabClass,
  navRowClass,
  outlineRowClass,
  PICKABLE_CARD_CLASS,
  quietChoiceClass,
} from './interaction';
import { WORK_CARD_CLASS } from './surface';

type ProbeRole =
  | 'chrome-button'
  | 'nav-row'
  | 'outline-row'
  | 'document-tab'
  | 'bounded-choice'
  | 'note-card'
  | 'work-card';

type ProbeState = 'rest' | 'hover' | 'selected' | 'disabled';

interface ProbeItemProps {
  readonly probeRole: ProbeRole;
  readonly state: ProbeState;
  readonly className: string;
  readonly children: string;
  readonly disabled?: boolean;
}

/**
 * One element in the computed-style contract matrix.
 *
 * The probe reads these elements in a real browser. They are not a second
 * component implementation: every class comes from the same recipe the real
 * controls import.
 */
const ProbeItem = ({
  probeRole,
  state,
  className,
  children,
  disabled = false,
}: ProbeItemProps) => (
  <button
    type="button"
    tabIndex={-1}
    disabled={disabled}
    data-state-probe-role={probeRole}
    data-state-probe-state={state}
    className={className}
  >
    {children}
  </button>
);

interface ProbeTokenProps {
  readonly name: string;
  readonly style: CSSProperties;
}

/** An invisible CSS-engine reference for a token the probe compares against. */
const ProbeToken = ({ name, style }: ProbeTokenProps) => (
  <span
    data-state-probe-token={name}
    className="pointer-events-none absolute size-px opacity-0"
    style={style}
  />
);

/**
 * A development-only DOM contract for interaction-state probes.
 *
 * `App` mounts it only for `?state-probe=1` in development. It stays off the
 * production surface and out of the viewport, while the browser still computes
 * inherited tokens, pseudo-disabled styles and reduced-motion overrides.
 */
const StateProbe = () => (
  <aside
    data-state-probe
    aria-hidden="true"
    aria-label="Interaction state probe"
    className="fixed left-0 top-0 z-[80] w-[920px] bg-bg-base p-4 opacity-0"
  >
    <div className="relative">
      <ProbeToken
        name="hover-fill"
        style={{ backgroundColor: 'var(--app-bg-ui-hover)' }}
      />
      <ProbeToken
        name="secondary-text"
        style={{ color: 'var(--app-text-secondary)' }}
      />
      <ProbeToken name="primary-text" style={{ color: 'var(--app-text-primary)' }} />
      <ProbeToken
        name="brand-primary"
        style={{ backgroundColor: 'var(--app-brand-primary)' }}
      />
      <ProbeToken
        name="active-pill-fill"
        style={{ backgroundColor: 'var(--app-bg-active-pill)' }}
      />
      <ProbeToken
        name="selected-fill"
        style={{ backgroundColor: 'var(--app-bg-nav-selected)' }}
      />
      <ProbeToken
        name="selected-shadow"
        style={{ boxShadow: 'var(--app-shadow-selected)' }}
      />
      <ProbeToken
        name="choice-selected-shadow"
        style={{ boxShadow: 'var(--app-shadow-choice-selected)' }}
      />
      <ProbeToken
        name="card-hover-shadow"
        style={{ boxShadow: 'var(--app-shadow-card-hover)' }}
      />
      <ProbeToken
        name="content-shadow"
        style={{ boxShadow: 'var(--app-shadow-content)' }}
      />
    </div>

    <section data-state-probe-row="chrome-button" className="mb-3 flex gap-2">
      <ProbeItem
        probeRole="chrome-button"
        state="rest"
        className={chromeButtonClass('icon')}
      >
        Rest
      </ProbeItem>
      <ProbeItem
        probeRole="chrome-button"
        state="hover"
        className={chromeButtonClass('icon')}
      >
        Hover
      </ProbeItem>
      <ProbeItem
        probeRole="chrome-button"
        state="selected"
        className={chromeButtonClass('icon', true)}
      >
        Selected
      </ProbeItem>
      <ProbeItem
        probeRole="chrome-button"
        state="disabled"
        className={chromeButtonClass('icon')}
        disabled
      >
        Disabled
      </ProbeItem>
    </section>

    <section data-state-probe-row="nav-row" className="mb-3 flex gap-2">
      <ProbeItem probeRole="nav-row" state="rest" className={navRowClass('rest')}>
        Rest
      </ProbeItem>
      <ProbeItem
        probeRole="nav-row"
        state="hover"
        className={navRowClass('rest')}
      >
        Hover
      </ProbeItem>
      <ProbeItem
        probeRole="nav-row"
        state="selected"
        className={navRowClass('selected')}
      >
        Selected
      </ProbeItem>
      <ProbeItem
        probeRole="nav-row"
        state="disabled"
        className={navRowClass('rest')}
        disabled
      >
        Disabled
      </ProbeItem>
    </section>

    <section data-state-probe-row="outline-row" className="mb-3 flex gap-2">
      <ProbeItem
        probeRole="outline-row"
        state="rest"
        className={outlineRowClass('rest')}
      >
        Rest
      </ProbeItem>
      <ProbeItem
        probeRole="outline-row"
        state="hover"
        className={outlineRowClass('rest')}
      >
        Hover
      </ProbeItem>
      <ProbeItem
        probeRole="outline-row"
        state="selected"
        className={outlineRowClass('selected')}
      >
        Selected
      </ProbeItem>
      <ProbeItem
        probeRole="outline-row"
        state="disabled"
        className={outlineRowClass('rest')}
        disabled
      >
        Disabled
      </ProbeItem>
    </section>

    <section data-state-probe-row="document-tab" className="mb-3 flex gap-2">
      <ProbeItem
        probeRole="document-tab"
        state="rest"
        className={documentTabClass('rest')}
      >
        Rest
      </ProbeItem>
      <ProbeItem
        probeRole="document-tab"
        state="hover"
        className={documentTabClass('rest')}
      >
        Hover
      </ProbeItem>
      <ProbeItem
        probeRole="document-tab"
        state="selected"
        className={documentTabClass('selected')}
      >
        Selected
      </ProbeItem>
      <ProbeItem
        probeRole="document-tab"
        state="disabled"
        className={documentTabClass('rest')}
        disabled
      >
        Disabled
      </ProbeItem>
    </section>

    <section data-state-probe-row="bounded-choice" className="mb-3 flex gap-2">
      <ProbeItem
        probeRole="bounded-choice"
        state="rest"
        className={`${quietChoiceClass(false, true)} rounded-control px-3 py-1.5`}
      >
        Rest
      </ProbeItem>
      <ProbeItem
        probeRole="bounded-choice"
        state="hover"
        className={`${quietChoiceClass(false, true)} rounded-control px-3 py-1.5`}
      >
        Hover
      </ProbeItem>
      <ProbeItem
        probeRole="bounded-choice"
        state="selected"
        className={`${quietChoiceClass(true, true)} rounded-control px-3 py-1.5`}
      >
        Selected
      </ProbeItem>
      <ProbeItem
        probeRole="bounded-choice"
        state="disabled"
        className={`${quietChoiceClass(false, true)} rounded-control px-3 py-1.5`}
        disabled
      >
        Disabled
      </ProbeItem>
    </section>

    <section data-state-probe-row="note-card" className="mb-3 flex gap-2">
      <ProbeItem
        probeRole="note-card"
        state="rest"
        className={`${PICKABLE_CARD_CLASS} p-3`}
      >
        Note card
      </ProbeItem>
      <ProbeItem
        probeRole="note-card"
        state="hover"
        className={`${PICKABLE_CARD_CLASS} p-3`}
      >
        Hover
      </ProbeItem>
    </section>

    <section data-state-probe-row="work-card">
      <ProbeItem
        probeRole="work-card"
        state="rest"
        className={`${WORK_CARD_CLASS} px-4 py-3`}
      >
        Work card
      </ProbeItem>
    </section>

  </aside>
);

export default StateProbe;
