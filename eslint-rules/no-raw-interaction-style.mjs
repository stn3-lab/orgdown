/*
 * Keeps interaction styling inside the shared recipes.
 *
 * Tailwind makes a one-off hover or shadow look reasonable in isolation; the
 * drift only appears when two neighbouring rows remember the pointer with
 * different fills. This rule is deliberately narrow and string-literal based:
 * it catches the utilities whose meaning is already owned by
 * `shared/components/ui/interaction.ts`, without trying to be a Tailwind parser.
 */

const UI_RECIPE_DIRECTORY = '/apps/web/src/shared/components/ui/';

const checks = [
  {
    pattern: /\bshadow-\[/u,
    message:
      'Raw shadows bypass the elevation roles. Use shadow-card, shadow-card-hover, shadow-floating, shadow-edge or shadow-overlay.',
  },
  {
    pattern: /\bbg-bg-active-pill(?![\w-])/u,
    message:
      'Use a shared selected variant such as quietChoiceClass(true) or chromeButtonClass().',
  },
  {
    pattern: /\bbg-bg-nav-selected(?![\w-])/u,
    message:
      'Use quietChoiceClass(true, true) or ACTIVE_FILL_CLASS instead of writing the selected fill.',
  },
  {
    pattern: /\btext-text-primary!(?![\w-])/u,
    message:
      'Selected variants own their primary ink. Do not override a resting text colour with !important.',
  },
  {
    pattern: /\bshadow-(?:selected|choice-selected)(?![\w-])/u,
    message:
      'Selected shadows are owned by the semantic interaction variants, not local class lists.',
  },
  {
    pattern: /\bhover:bg-bg-ui(?:\/\d+)?(?![\w-])/u,
    message: 'Hover fill is owned by bg-bg-ui-hover or a shared interaction recipe.',
  },
  {
    pattern:
      /\b(?:hover|group-hover|focus-visible):bg-(?:bg-subtle|panel-surface|panel-strong|quiet-surface|rail-card-hover|bg-content|brand-primary)(?:\/\d+)?(?![\w-])/u,
    message: 'Use the shared hover fill bg-bg-ui-hover instead of a second hover surface.',
  },
  {
    pattern: /\bhover:text-brand-primary\b/u,
    message: 'Hover text may move from secondary to primary ink; brand colour is not a hover state.',
  },
  {
    pattern: /\bhover:shadow-content\b/u,
    message: 'shadow-content belongs to the work card; pickable cards use shadow-card-hover.',
  },
  {
    pattern: /\bhover:-?translate-[xy]-/u,
    message: 'Card lift belongs to PICKABLE_CARD_CLASS rather than a local hover transform.',
  },
  {
    pattern: /\bduration-(?:\d+|\[[^\]]+\])/u,
    message: 'Use duration-fast, duration-standard or duration-layout.',
  },
  {
    pattern: /\bease-\[[^\]]+\]/u,
    message: 'Use ease-standard. A technical animation may disable this rule on one line with a reason.',
  },
];

const noRawInteractionStyle = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Keep interaction states on the shared OrgDown recipes.',
    },
    schema: [],
    messages: {
      raw: '{{detail}}',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (
      filename.includes(UI_RECIPE_DIRECTORY) ||
      /\.(?:test|stories)\.tsx?$/u.test(filename)
    ) {
      return {};
    }

    const check = (node, value) => {
      for (const { pattern, message } of checks) {
        if (pattern.test(value)) {
          context.report({
            node,
            messageId: 'raw',
            data: { detail: message },
          });
          return;
        }
      }
    };

    return {
      Literal(node) {
        if (typeof node.value === 'string') {
          check(node, node.value);
        }
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};

export default noRawInteractionStyle;
