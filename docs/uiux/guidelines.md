# OrgDown - UI/UX Visual Design Specifications

## 1. Introduction

This document aims to define the core visual design specifications for the User Interface (UI) and User Experience (UX) of the OrgDown application. Adhering to these specifications will help ensure a consistent visual style, brand image, and high-quality user experience across different platforms and functional modules of the product.

All team members involved in OrgDown UI/UX design and development should familiarize themselves with and follow the guidelines outlined in this document.

---

## 2. Logo Usage in UI

This section details the specific usage guidelines for the OrgDown Logo in various application scenarios.

### NOTE: Logo File Storage Convention

All OrgDown logo assets for UI/UX guidelines and preview are stored in:

`docs/uiux/assets/logo/`

**Naming convention:**

* `logo-app-512.svg` / `logo-app-512.png` (App Icon)
* `logo-splash-256.svg` (Splash Screen)
* `logo-navbar-32.svg` / `logo-navbar-48.svg` (Navbar/Sidebar)
* `logo-about-128.svg` / `logo-about-256.svg` (About Page)

> For each scenario, prefer SVG for scalability. PNG is optional for fallback. If color variants exist, use suffixes like `-dark`.

**Note:**

* If the actual logo files are not yet available, use placeholder images or color blocks in the HTML preview and update with real assets later.
* This directory is for design guideline and preview purposes. For production, copy assets to the appropriate `src/shared/assets/logo/` directory.
* Ensure all assets are optimized for web use (e.g., SVGs should be minified, PNGs should be compressed).

### 2.1. Application Icon

* Use `logo-app-512.svg` (primary, 512x512px, rounded 96px, brand blue #2563EB, white “OD”)
* Optional: `logo-app-512.png` for fallback
* Store in `docs/uiux/assets/logo/`

### 2.2. In-app Branding Elements

* **Splash Screen Logo**: `logo-splash-256.svg` (256x256px, rounded 48px)
* **Navbar/Sidebar Logo**: `logo-navbar-32.svg` (32x32px, rounded 6px), `logo-navbar-48.svg` (48x48px, rounded 10px)
* **About Page Logo**: `logo-about-128.svg` (128x128px, rounded 24px), `logo-about-256.svg` (256x256px, rounded 48px)

### 2.3. Logo Don'ts

* Do not stretch, distort, or rotate the logo.
* Do not change the logo color (use only brand blue and white).
* Do not add shadows, outlines, or gradients.
* Do not overlay other elements on the logo.

> All logo assets for preview and documentation are stored in `docs/uiux/assets/logo/`. For production, copy to `src/shared/assets/logo/`.

## 3. Color Palette for UI - V2.0

This section defines the core color palette for the OrgDown application interface. Version 2.0 builds upon the initial version, expanding the palette to better support OrgDown's unique feature set, such as advanced task management, knowledge graph visualization, and compatibility with Org Mode semantics, while adhering to the core design philosophy of clarity, focus, and non-intrusiveness.

### 3.1. Core Principles

* **Clarity & Focus**: Create a calm, non-distracting environment that directs the user's attention to the content.
* **Accessibility**: Strictly adhere to WCAG AA contrast standards.
* **Professionalism & Trust**: Reflect the reliability and intelligence of a "second brain."
* **Intelligent Expression**: Use unique colors to signify AI assistance without being overly intrusive.

### 3.2. Brand & Identity Colors

* **Brand Primary**: Brand Blue - `#2563EB`
  * **Usage**: Core call-to-actions (CTAs), active states in primary navigation, important selection states, and global focus indicators.
  * **Design Rationale**: Blue represents technology, intelligence, and trust. Restricting its use to the most critical interactions ensures users receive clear visual guidance when making key decisions or understanding their current position.

* **AI Accent**: AI Purple - `#8B5CF6`
  * **Usage**: Exclusively used to signify AI-generated or suggested content, such as AI-suggested tags, AI-generated summaries, or AI-recommended connections in the knowledge graph.
  * **Design Rationale**: Purple is associated with creativity, intelligence, and a sense of "magic," clearly distinguishing AI "thinking" from user "thinking" (represented by primary and neutral colors). This perfectly embodies the concept of "silent intelligence" and "human-machine collaboration."

### 3.3. Expanded Neutral Scale

Neutral colors form the backbone of the interface, occupying over 90% of the visual area. We adopt a richer cool gray scale (based on Tailwind Slate) to create a more layered and breathable interface while maintaining professionalism and restraint.

| Usage            | Name/Tailwind Level       | Light Mode Value   | Dark Mode Value    |
|------------------|---------------------------|--------------------|--------------------|
| Base Background  | bg-base / Slate 50        | `#F8FAFC`          | bg-base-dark / Slate 950 |
| Subtle Background| bg-subtle / Slate 100     | `#F1F5F9`          | bg-subtle-dark / Slate 900 |
| UI Background    | bg-ui / Slate 200         | `#E2E8F0`          | bg-ui-dark / Slate 800 |
| UI Hover         | bg-ui-hover / Slate 300   | `#CBD5E1`          | bg-ui-hover-dark / Slate 700 |
| Subtle Border    | border-subtle / Slate 200 | `#E2E8F0`          | border-subtle-dark / Slate 800 |
| Default Border   | border-default / Slate 300| `#CBD5E1`          | border-default-dark / Slate 700 |
| Primary Text     | text-primary / Slate 900  | `#1E293B`          | text-primary-dark / Slate 100 |
| Secondary Text   | text-secondary/ Slate 500 | `#64748B`          | text-secondary-dark/ Slate 400 |
| Disabled Text/Elements | disabled / Slate 400 | `#94A3B8`          | disabled-dark / Slate 600 |

* **Design Rationale**:
  * **Richer Layers**: The initial version had only two background colors, making it difficult to build complex interfaces. By introducing bg-base (lowest layer), bg-subtle (e.g., cards), and bg-ui (e.g., buttons, input fields), we can create clearer and more breathable visual layers without increasing color complexity. This is crucial for an application like OrgDown, which may have high information density.
  * **Clear Interaction States**: Clearly defining bg-ui-hover ensures all interactive UI elements have consistent and predictable feedback when hovered.

### 3.4. Standard Functional Colors

| Usage   | Name       | Light Mode Value | Dark Mode Value |
|---------|------------|------------------|-----------------|
| Success | Success Green | `#16A34A`    | `#22C55E`       |
| Error/Danger | Error Red | `#DC2626`    | `#EF4444`       |
| Warning | Warning Yellow | `#D97706`   | `#F59E0B`       |

* **Design Rationale**: Maintain alignment with common user expectations to reduce the learning curve.

### 3.5. Semantic & Status Colors

| Status       | Name           | Light Mode Value       | Dark Mode Value       | Usage                       |
|--------------|----------------|------------------------|------------------------|----------------------------|
| TODO         | Status-TODO    | `#F59E0B` (Amber 500)  | `#FCD34D` (Amber 300)  | Indicates new, unstarted tasks. |
| IN-PROGRESS  | Status-IN-PROGRESS | `#3B82F6` (Blue 500) | `#60A5FA` (Blue 400)  | Indicates tasks in progress. |
| DONE         | Status-DONE    | `#64748B` (Slate 500)  | `#64748B` (Slate 500)  | Indicates completed tasks, visually de-emphasized. |
| WAITING      | Status-WAITING | `#A855F7` (Purple 500) | `#C084FC` (Purple 400) | Indicates tasks blocked or waiting on external conditions. |
| CANCELED     | Status-CANCELED| `#64748B` (Slate 500)  | `#64748B` (Slate 500)  | Same as DONE, visually marked as inactive. |
| High Priority| Priority-High  | `#EF4444` (Red 500)    | `#F87171` (Red 400)    | Used for marking high-priority tasks [#A]. |
| Overdue      | Status-Overdue | `#DC2626` (Red 600)    | `#EF4444` (Red 500)    | Indicates tasks past their due date. |

* **Design Rationale**:
  * **Task Status Visualization**: The initial version could not distinguish between different task lifecycle stages. This color set allows users to quickly understand the overall status of a task list at a glance, improving task management efficiency.
  * **Org Mode Compatibility**: These status colors directly map to the classic Org Mode workflow, meeting the habits and expectations of core users.
  * **Visual Weight**: DONE and CANCELED use neutral grays to make completed items "disappear" visually, helping users focus on unfinished tasks. This aligns perfectly with the GTD (Getting Things Done) philosophy. TODO and IN-PROGRESS have clear color indicators. Overdue and High Priority use red tones to signal urgency.
  * **Subtle Differentiation for CANCELED**: In views where distinguishing between completed and canceled items is important (such as project retrospectives), CANCELED items should be rendered with slightly reduced opacity (e.g., 0.75) or a lighter gray for text. This maintains a low visual profile while ensuring users can differentiate between completed and canceled states when needed.

### 3.6. Secondary Accent Colors

* **Accent-Teal**: `#14B8A6`
* **Accent-Amber**: `#F59E0B`
* **Accent-Pink**: `#EC4899`

* **Design Rationale**:
  * **Data Visualization Support**: When users explore knowledge graphs (F-OE-009) or Canvas (F-OE-008) views, a single blue color is insufficient to differentiate between different node clusters, link types, or information sources. This set of secondary accent colors provides the necessary visual tools to make complex associative information readable.
  * **Categorization Tags**: Users may want to use different colors to distinguish between tags for different domains (e.g., Work vs. Life). Providing a limited, harmonious set of color options meets this need while preventing users from creating visually chaotic "tag clouds."
  * **Assignment Rule for New Tags**: When a user creates a new tag, the system should automatically assign a default color from the secondary accent palette in a fixed sequence (Teal → Amber → Pink → Teal ...). This ensures new tags are visually distinct by default, reduces the need for manual selection, and maintains a balanced color distribution. Users can always manually change the color if desired.

### 3.7. Color Usage Philosophy Summary

* **Neutrals as the Backbone**: 90% of the interface area is composed of neutral colors, ensuring content is the absolute focus.
* **Brand Blue as the Guide**: The primary color is used only for the most important, decision-making interactions.
* **AI Purple as the Insight**: Purple represents the intervention of machine intelligence, serving as a visual symbol of human-machine collaboration.
* **Semantic Colors for Status**: Task and status-related colors provide "at-a-glance" information perception.
* **Accent Colors as Exceptions**: Secondary accent colors are used sparingly for categorization and data differentiation, never for general UI elements.

## 4. Typography for UI

This section defines the typographic system for OrgDown. Aim to establish a clear distinction between Interface Typography (for UI elements) and Content Typography (for the user's notes and documents), ensuring optimal readability, clear hierarchy, and a focused writing environment.

### 4.1. Core Philosophy

Our typographic approach is guided by three principles that directly support OrgDown's mission:

* **Readability is Paramount**: The primary goal is to make long-form reading and writing effortless and comfortable. All choices serve to reduce eye strain and improve comprehension.
* **Hierarchy Creates Clarity**: A clear and consistent type scale allows users to navigate information architecture intuitively, understanding the structure of both the application and their own documents at a glance.
* **Focus Through Separation**: We intentionally separate the typography of the application's interface from the user's content. The UI typography is clean and functional, while the content typography is optimized for reading and can be customized by the user.

### 4.2. Font Families (Updated)

#### UI Fonts ("Chrome")

UI fonts are used for all non-content areas of the application, such as menus, buttons, settings, and labels. Their primary goal is to be clear, efficient, and unobtrusive, allowing users to focus on the content.

##### **A. Latin Fonts**

* **Recommended Font**: Figtree
* **License**: SIL Open Font License 1.1 (completely free for commercial use)
* **Source**: Google Fonts
* **Reasons for Recommendation**:
  * **Modern and Friendly**: Figtree is a highly modern sans-serif font that strikes a perfect balance between geometric precision and humanistic warmth. It is professional and clear while avoiding the coldness of purely geometric fonts.
  * **High Readability**: With a large x-height and open character forms, it performs excellently even at small sizes, which is critical for UI elements.
  * **Popular yet Unique**: As a recent favorite on Google Fonts, Figtree brings a fresh, refined modernity to OrgDown, distinguishing it from overused fonts like Inter or Roboto.
  * **Rich Weights**: Offers a wide range of weights from Light to Black, fully meeting the needs of various UI levels and states.

##### **B. Chinese Fonts**

* **Recommended Font**: Alibaba PuHuiTi 2.0
* **License**: Alibaba PuHuiTi Free Commercial License (completely free for commercial use, with broad coverage)
* **Source**: Alibaba Cloud official, Alibaba-PuHuiTi GitHub
* **Reasons for Recommendation**:
  * **Designed for Commercial Use**: Officially released by Alibaba, it is explicitly promised to be free for commercial use, solving the biggest pain point of Chinese font licensing.
  * **Modern and Clean**: The font design is modern, neutral, and clean, with clear structures and stable proportions, making it highly suitable for UI interfaces.
  * **Space Efficiency**: Compared to other sans-serif fonts, its slightly narrower glyphs allow more information to fit within limited UI space while maintaining clarity, improving information density and interface utilization.
  * **Complete Weights**: Provides five standard weights, which align well with Figtree's weight system.

##### **C. Pairing Latin and Chinese Fonts**

Figtree and Alibaba PuHuiTi 2.0 form a harmonious pairing:

* **Style Match**: Both belong to the modern sans-serif style, with a clean and professional aesthetic.
* **Baseline and Weight Alignment**: With simple CSS adjustments, their baselines can align, and their visual weight can match. Alibaba PuHuiTi's weights pair well with Figtree's Regular, Medium, and SemiBold weights.

#### Content Fonts ("Canvas")

The content area is the core of the user's reading and writing experience. Font choices here prioritize long-term reading comfort and support for different creative workflows. We provide three carefully selected default options and allow user customization.

##### **A. Clear and Universal Combination (Default Option)**

This is the default content font, aiming for ultimate clarity and universality.

* **Latin Font**: Inter
  * **License**: SIL Open Font License 1.1 (completely free for commercial use)
  * **Reasons for Recommendation**: Inter is the gold standard for screen readability. Its highly neutral design and exceptional legibility make it the perfect "transparent container" for diverse user thoughts.
* **Chinese Font**: Source Han Sans / Noto Sans SC
  * **License**: SIL Open Font License 1.1 (completely free for commercial use)
  * **Reasons for Recommendation**: Co-developed by Google and Adobe, it is the de facto standard for open-source Chinese fonts. Its rigorous design, clear glyphs, and extensive character coverage provide the most reliable foundation for long-term reading.

##### **B. Immersive Reading Combination**

For users engaged in long-form writing or reading documents, serif fonts better guide the eye and enhance the flow of long-form reading.

* **Latin Font**: Source Serif Pro
  * **License**: SIL Open Font License 1.1 (completely free for commercial use)
  * **Reasons for Recommendation**: A classic open-source serif font from Adobe, optimized for screen reading. Its sturdy structure and moderate contrast retain the elegance of serif fonts while avoiding the display issues of overly thin strokes.
* **Chinese Font**: Source Han Serif / Noto Serif SC
  * **License**: SIL Open Font License 1.1 (completely free for commercial use)
  * **Reasons for Recommendation**: The official serif counterpart to Source Han Sans, designed for perfect pairing. Together, they provide a harmonious and elegant reading experience for mixed Latin and Chinese text.

##### **C. Structured Thinking Combination**

Designed for programmers, technical writers, and users who prefer structured thinking with outlines.

* **Latin Font**: JetBrains Mono
  * **License**: SIL Open Font License 1.1 (completely free for commercial use)
  * **Reasons for Recommendation**: Purpose-built for developers, it features an extended x-height, clear character differentiation (`l`, `1`, `O`, `0`), and practical programming ligatures. Its precision and structure make it ideal for technical notes and structured writing.
* **Chinese Font**: Source Han Sans / Noto Sans SC
  * **Reasons for Recommendation**: In monospaced scenarios, Chinese characters naturally have a "square" monospaced property. Source Han Sans's clear and stable glyphs blend well with JetBrains Mono's technical aesthetic without adding complexity.

### 4.6. Summary and Implementation Recommendations

| Usage         | Latin Font       | Chinese Font            | License                | Core Reason                                      |
|---------------|------------------|-------------------------|------------------------|-------------------------------------------------|
| UI (Chrome)   | Figtree          | Alibaba PuHuiTi 2.0     | OFL / Alibaba Free     | Modern, clear, efficient, with harmonious pairing. |
| Content (Default) | Inter        | Source Han Sans         | OFL                    | Ultimate clarity and universality for reading and writing. |
| Content (Serif)   | Source Serif Pro | Source Han Serif      | OFL                    | Optimized for immersive long-form reading.       |
| Content (Monospace) | JetBrains Mono | Source Han Sans      | OFL                    | Precision and structure for developers and technical writing. |

### 4.3. The Typographic System

#### A. The Master Type Scale

Our system is built on a harmonious, responsive scale. The values below are the foundation for both interface and content typography.

| Name          | Desktop Spec (px) | Mobile Spec (px) | Weight       | Semantic Tag |
|---------------|--------------------|------------------|--------------|--------------|
| **Heading 1** | 32px / 40px       | 28px / 36px      | Bold (700)   | `<h1>`       |
| **Heading 2** | 24px / 32px       | 22px / 30px      | SemiBold (600)| `<h2>`      |
| **Heading 3** | 20px / 28px       | 18px / 26px      | SemiBold (600)| `<h3>`      |
| **Body (Default)** | 16px / 26px   | 16px / 26px      | Regular (400)| `<p>`       |
| **Body Small**| 14px / 22px       | 14px / 22px      | Regular (400)| `<small>`   |
| **Label**     | 12px / 16px       | 12px / 16px      | Medium (500) | `<label>`   |

* **Enhancement Rationale**: The scale has been slightly refined for better rhythm. More importantly, we've added the corresponding semantic HTML tag to reinforce accessibility and ensure the visual hierarchy matches the document's structural hierarchy. For implementation, using fluid typography techniques (like CSS `clamp()`) is recommended for smoother scaling between breakpoints.

#### B. Application: Interface Typography (The "Chrome")

This applies to all UI elements surrounding the content editor. The goal is to be functional, clear, and unobtrusive.

* **Page/View Titles**: Use Heading 2.
* **Section/Card Titles**: Use Heading 3.
* **Button Text**: Use Body Small with Medium (500) weight.
* **Input Field Text**: Use Body Small.
* **Form Labels, Metadata, Tooltips**: Use Label.

* **Enhancement Rationale**: This new section explicitly defines how the master scale applies to the UI. This separation prevents ambiguity and ensures the application's "chrome" has a consistent, functional feel, distinct from the user's creative "canvas."

#### C. Application: Content Typography (The "Canvas")

This is the core of the OrgDown experience. It defines the visual representation of the user's text within the editor (F-OE-CORE).

* **Headings**: Org Mode/Markdown headings (`*`, `**` or `#`, `##`) map directly to Heading 1, Heading 2, etc.
* **Paragraphs**: Default text uses the Body (Default) style.
* **Inline Formatting**:
  * **Bold (`*text*`)**: Rendered with Bold (700) weight.
  * **Italic (`/text/`)**: Rendered with an italic style.
  * **Verbatim/Code (`text`)**: Rendered using JetBrains Mono with a subtle background color (`bg-subtle`).
  * **Strikethrough (`+text+`)**: Rendered with a line-through decoration.
* **Readability Controls (User-configurable)**: To empower users, the settings will offer controls over their writing environment.
  * **Content Font Choice**: Users can change their content font. Defaults include JetBrains Mono (Structure), Inter (Clarity), and a high-quality serif option like Source Serif Pro (Readability) for long-form writing.
  * **Line Length (Measure)**: A setting to control the maximum width of the text column (e.g., Narrow, Medium, Wide) to ensure optimal line length (45-75 characters) for comfortable reading.
  * **Line Height**: A setting to adjust line spacing (e.g., Compact, Default, Relaxed) to suit personal preference.

* **Enhancement Rationale**: This is the most critical addition. It directly addresses the needs of a sophisticated writing tool.
  * **Semantic Rendering**: It specifies how Org Mode syntax is visually translated, fulfilling a core PRD requirement.
  * **User Empowerment**: Providing readability controls acknowledges that the "perfect" reading experience is subjective. It gives users the power to shape their own focused "second brain" environment without cluttering the main UI, fully aligning with the "Empowering Thought" philosophy.

### 4.4. Paragraphs, Lists & Spacing

To ensure structured content is clean and scannable:

* **Paragraph Spacing**: A `0.75em` margin between paragraphs creates clear separation without excessive whitespace.
* **List Indentation**: Nested lists (both ordered and unordered) use a `24px` indentation.
* **List Item Spacing**: A `0.25em` margin between list items provides slight breathing room.
* **List and Paragraph Vertical Rhythm**: To maintain a consistent vertical rhythm, `<ul>` and `<ol>` elements should have a `margin-block: 0.75em;`, ensuring that lists as a whole are visually separated from adjacent paragraphs in the content flow.
* **Default Line Length for Content**: The main content area (Canvas) should set a `max-width` so that, at the default font size, each line contains 65–75 characters (the optimal measure for reading comfort). This default ensures a balanced reading rhythm, even before user customization.

* **Enhancement Rationale**: Using relative units (`em`) for spacing within content allows the spacing to scale proportionally if the user changes the base font size, maintaining a harmonious vertical rhythm. Setting a default line length provides an excellent reading experience out of the box, while still allowing users to adjust for personal preference.

### 4.5. Typographic Principles Summary

* **System over Whim**: A single, harmonious type scale governs all text.
* **Separate Concerns**: The UI's typography is distinct from the content's typography. The UI is for function; the content is for focus.
* **Defaults are Smart, Customization is Empowering**: Provide excellent, thoughtful defaults, but give users meaningful control over their personal reading and writing space.
* **Structure is Visual**: The visual hierarchy of text directly reflects its semantic structure, aiding comprehension and accessibility.

## 5. Design Tokens and `@theme` Usage

This section explains how OrgDown manages design tokens using Tailwind CSS's `@theme` syntax and how to use these tokens in development.

### 5.1. What are Design Tokens?

Design tokens are reusable, platform-agnostic variables that store design decisions such as colors, typography, spacing, and more. In OrgDown, these tokens are defined using Tailwind CSS's `@theme` syntax.

### 5.2. Defining Design Tokens

Design tokens are defined in the `theme.css` file using the `@theme` block. For example:

```css
@theme {
  /* Colors */
  --color-primary: #2563EB;
  --color-secondary: #22C55E;

  /* Typography */
  --font-sans: ui-sans-serif, system-ui, sans-serif;

  /* Spacing */
  --spacing-md: 16px;
}
```

### 5.3. Using Design Tokens in HTML and CSS

Once defined, design tokens can be used in HTML and CSS as follows:

#### In HTML

```html
<div class="bg-[var(--color-primary)] text-[var(--color-secondary)]">
  Example content
</div>
```

#### In Custom CSS

```css
.button {
  background-color: var(--color-primary);
  color: var(--color-secondary);
  padding: var(--spacing-md);
}
```

### 5.4. Managing Design Tokens

* **Centralized Management**: All design tokens are defined in `theme.css` for consistency.
* **Extending Tokens**: To add new tokens, update the `@theme` block in `theme.css`.
* **Syncing with Tailwind**: Ensure that any changes to `theme.css` are reflected in Tailwind's utility classes by running the build process.

### 5.5. Best Practices

* Use meaningful names for tokens to ensure clarity and maintainability.
* Avoid hardcoding values in components; always use tokens.
* Regularly review and update tokens to align with evolving design requirements.

## 6. Iconography System

This section defines the style, sizes, colors, and management of icons used in the OrgDown application. A consistent and intuitive iconography system is a silent language that guides the user, enhances efficiency, and reduces cognitive load.

### 6.1. Icon Style

* **Style**: Line Icons. The style is clean, modern, and minimalist, perfectly matching OrgDown's overall UI aesthetic of focus and clarity.
* **Specifications**:
  * **Stroke Weight**: 1.5px
  * **Corners & Endpoints**: Rounded

* **Design Rationale**:
  * **Lightweight & Unobtrusive**: Line icons have a lighter visual weight than solid icons. This is crucial for OrgDown, as it ensures the UI controls do not visually compete with the user's content. The focus remains on the "canvas," not the "chrome."
  * **Modern & Professional**: The 1.5px stroke weight strikes a perfect balance between being clearly visible and feeling elegant and refined. Rounded corners and endpoints align with our chosen typography and border-radius system, creating a soft, modern, and approachable feel without sacrificing professionalism.

### 6.2. Icon Sizing

Icons are designed on a 4px base grid to ensure perfect alignment with the spacing system and other UI elements.

| Size      | Dimensions | Usage                                                                 |
|-----------|------------|----------------------------------------------------------------------|
| **Small** | 16px       | Inline with text, status indicators in lists.                        |
| **Medium**| 20px       | Default size for most interactive elements like buttons, list items, and toolbars. |
| **Large** | 24px       | For more prominent actions or primary navigation elements.           |
| **X-Large** | 32px or 48px | Used sparingly for section headers or in empty-state illustrations. |

* **Design Rationale**:
  * **Rhythm & Consistency**: A standardized sizing scale based on our 4px grid creates a harmonious visual rhythm across the entire application. It eliminates the visual chaos of arbitrarily sized icons.
  * **Contextual Sizing**: Providing a range of sizes allows us to choose the most appropriate icon for the context. The 20px default is optimal for maintaining information density in a tool-heavy interface without feeling cramped.

### 6.3. Icon Colors

Icon colors are derived directly from our established Color Palette to ensure consistency.

| State                | Color Token       | Hex Value   |
|----------------------|-------------------|-------------|
| **Default State**    | text-secondary    | `#64748B`   |
| **Hover/Focus State**| text-primary      | `#1E293B`   |
| **Active/Selected**  | Brand Blue        | `#2563EB`   |
| **Disabled State**   | disabled          | `#94A3B8`   |
| **AI-Suggested**     | AI Accent         | `#8B5CF6`   |
| **Functional Colors**| Success, Error, Warning | Use corresponding functional colors |

* **Design Rationale**:
  * **Hierarchy & Feedback**: This color mapping provides clear, non-verbal feedback. The default text-secondary color is subtle, while the text-primary on hover signals interactivity. Using the Brand Blue for the active state confirms the user's selection with the application's most important color. Using the AI Accent color immediately and clearly differentiates machine suggestions from user actions.

### 6.4. Icon Library & Assets

* **Primary Library**: Lucide ([lucide.dev](https://lucide.dev))
* **Format**: SVG (Scalable Vector Graphics)
* **Implementation**: Icons should be imported and used as components (e.g., React/Vue/Svelte components) to enable tree-shaking and easy customization via props (e.g., size, color, strokeWidth).

* **Design Rationale**:
  * **Style & License Match**: Lucide's style (clean, 1.5px stroke, line-based) is a perfect match for our defined aesthetic. Crucially, it uses the SIL Open Font License, making it completely free for commercial use.
  * **Comprehensiveness & Consistency**: With over 1300 icons, Lucide covers virtually all UI needs, ensuring we don't have to mix and match icons from different sets, which would destroy visual consistency.
  * **Performance & Scalability**: Using SVG icons as components is the modern, performant approach. It allows bundlers to "tree-shake" unused icons, reducing the final bundle size. SVGs are vector-based, so they scale perfectly to any size without losing quality, and their attributes can be manipulated directly with CSS.

### 6.5. Usage Principles

* **Consistency is Key**: An action must always be represented by the same icon. For example, edit must always be pencil. Do not use different icons for the same function.
* **Clarity Over Art**: An icon's primary job is to communicate a function quickly and clearly. Its metaphor must be universally understood. If an icon is ambiguous, it must be paired with a text label.
* **Label When in Doubt**: For complex or application-specific actions (e.g., "Create a smart view"), always use an icon paired with a concise text label. Do not force users to guess. This directly supports the "Not Adding Burden" philosophy. In particular, always provide a text label in the following scenarios:
  1. For destructive and irreversible actions (such as "Delete Workspace").
  2. For features with no universal icon metaphor (such as "Create Smart View").
  3. When multiple similar icons appear side by side in a toolbar.
* **Icon and Text Alignment**: When icons are placed alongside text (such as in buttons or menu items), use Flexbox with `align-items: center` to ensure the icon is visually aligned with the text's centerline, providing a polished and professional appearance.
* **Ensure Clickability**: All interactive icons must have a minimum clickable/tappable area of 44x44px to meet accessibility standards, even if the icon graphic itself is smaller. This is achieved through padding.
* **Communicate State Changes**: For elements that toggle a state (e.g., expanding/collapsing a section, opening/closing a sidebar), use distinct icons to represent each state (e.g., chevron-right for collapsed, chevron-down for expanded).
* **Keep Animations Minimal**: Any icon animations should be purposeful and subtle (e.g., a gentle rotation on state change). Avoid complex or distracting animations that detract from a focused workflow.

### 6.6. Key Application Icons (Core Examples)

To ensure consistency from the start, here is a preliminary mapping of core OrgDown features to specific Lucide icons.

| Feature / Action       | Lucide Icon Name   | Rationale                                                                 |
|-------------------------|--------------------|---------------------------------------------------------------------------|
| **Inbox (Quick Capture)** | inbox             | A universal metaphor for a collection point for new, unprocessed items.   |
| **New Note / New Doc**   | file-plus-2       | Clearly communicates adding a new document. The '2' variant is slightly cleaner. |
| **Link / Bi-Directional Link** | link-2      | The standard icon for linking. Simple, effective, and universally understood. |
| **Tag**                 | tag               | The standard representation for tagging or labeling content.              |
| **AI Assistant / Command** | sparkles or wand-2 | Evokes a sense of "magic" or intelligent assistance, aligning with the AI's role. |
| **Canvas / Whiteboard** | layout-grid       | Represents a freeform space with multiple blocks or elements.             |
| **Knowledge Graph**     | share-2 or git-fork | These icons visually represent nodes and connections, fitting for a network graph. |
| **Workspace / Cluster** | folder-kanban     | Suggests a container for a project or a structured collection of items.   |
| **Settings / Preferences** | settings-2     | A common and clear icon for application settings. The '2' variant is modern. |
| **Task (To-Do)**        | check-square      | The classic representation of a task or to-do item.                       |
| **Expand / Collapse**   | chevron-down / chevron-right | The standard pattern for expandable/collapsible UI elements. |

## 7. Spacing & Layout

This section defines the spatial system of the OrgDown interface. Our core architectural metaphor is a Z-axis Aware Layout: interactive elements and content are organized as "cards" floating above a unified background. This approach creates a clear sense of depth, focus, and organization, allowing users to interact with discrete pieces of information without losing the context of their wider knowledge space.

### 7.1. Base Unit & Spacing Scale

The entire spatial system is built upon a single, consistent base unit to ensure harmony and rhythm.

* **Base Unit**: 4px. All spacing, padding, and margin values are multiples of this unit.
* **Spacing Scale (Tokens)**: We use a token-based scale for predictable and maintainable spacing.

| Token      | Value (px) | Tailwind Class   | Primary Usage                                                                 |
|------------|------------|------------------|-------------------------------------------------------------------------------|
| **space-1**| 4px        | p/m-1, gap-1     | Micro-spacing, e.g., inside compact elements like a small tag.               |
| **space-2**| 8px        | p/m-2, gap-2     | Tight grouping, e.g., between an icon and its adjacent text label.            |
| **space-3**| 12px       | p/m-3, gap-3     | Spacing between items in a dense list (e.g., task list items).                |
| **space-4**| 16px        | p/m-4, gap-4     | Default element spacing. Use between form fields, or for medium button padding.|
| **space-6**| 24px        | p/m-6, gap-6     | Default card/component padding. Use for spacing between larger components.    |
| **space-8**| 32px        | p/m-8, gap-8     | Section-level spacing and page margins on desktop.                           |
| **space-12**| 48px      | p/m-12, gap-12   | Large-scale vertical spacing between major page sections.                     |
| **space-16**| 64px      | p/m-16, gap-16   | "Hero" spacing for splash screens or marketing pages.                        |

* **Design Rationale**:
  * A tokenized scale based on a 4px unit is the bedrock of a professional layout. It replaces arbitrary "magic numbers" with a logical, consistent system. This reduces cognitive load for designers and developers and ensures the entire application feels cohesive and intentionally designed, which in turn creates a calmer, more focused environment for the user.

### 7.2. Layout Grids (The Background)

The background utilizes a responsive grid system to organize the "floating cards" in a structured and aligned manner.

* **Grid System**: A 12-column responsive grid.
* **Gutter Width**: space-6 (24px). This is the space between the columns.
* **Page Margins**: The space between the outermost grid columns and the edge of the viewport/window.
  * **Desktop**: space-8 (32px)
  * **Tablet**: space-6 (24px)
  * **Mobile**: space-4 (16px)

* **Design Rationale**:
  * The 12-column grid is the industry standard for flexibility, allowing for a wide variety of card layouts (e.g., 1, 2, 3, or 4 cards per row). Responsive gutters and margins ensure the layout adapts gracefully to any screen size, from a large monitor to a mobile phone, providing an optimal experience everywhere.

### 7.3. Card Internals (Padding & Content Spacing)

These rules define the internal spatial structure of every "card" to ensure consistency across the application.

* **Default Card Padding**: space-6 (24px) on all sides.
* **Card Header/Footer Padding**: Card headers and footers can use reduced vertical padding for a tighter feel: py-4 (16px), px-6 (24px).
* **Spacing Between Internal Elements**:
  * Between a card's title (`<h3>`) and its body content: space-4 (16px).
  * Between vertically stacked elements (e.g., paragraphs, form groups): space-4 (16px).
  * Between items in a list (e.g., a list of files or tasks) within a card: space-3 (12px).

* **Design Rationale**:
  * By standardizing the internal structure of cards, we make the application's UI highly predictable. Users can instantly scan a new card and understand its structure because it follows the same rules as every other card. This consistency is key to reducing cognitive load and making the tool feel intuitive and "fast."

### 7.4. Layout Regions (The Application Frame)

To provide a stable and predictable structure, the main application frame follows defined dimensions.

* **Main Sidebar (Left Navigation)**:
  * Default Width: 280px
  * Collapsed Width: 72px (wide enough for icons + notifications)
* **Inspector Sidebar (Right Contextual Pane)**:
  * Default Width: 320px
* **Main Header**:
  * Height: 64px

* **Design Rationale**:
  * Fixed-width regions for primary navigation and contextual information create a stable "frame" for the user's work. The central content area remains fluid, but users can build muscle memory for where to find core tools and properties, which supports efficient and focused workflows.

### 7.5. The Golden Rule of Spacing

When in doubt, use space-4 (16px) for spacing between elements, and space-6 (24px) for padding around elements. This simple rule of thumb will cover 80% of use cases and maintain consistency.

### 7.6. Responsive Breakpoints

To ensure a seamless experience across devices, OrgDown defines explicit responsive breakpoints for layout changes:

* **sm**: 640px
* **md**: 768px
* **lg**: 1024px
* **xl**: 1280px

Page margins and grid layouts adapt at these breakpoints. Notably, the left sidebar (main navigation) automatically collapses below the `lg` breakpoint to maximize usable space on smaller screens, providing an optimal experience for both desktop and mobile users.

## 8. Visual Style & Effects

This section defines the core visual treatments that give OrgDown its distinct look and feel. Our philosophy is one of Subtle Sophistication: we use effects not for decoration, but to provide clarity, define hierarchy, and create a tactile, responsive experience. All styles are designed to be clean, modern, and supportive of a focused workflow.

### 8.1. Z-Axis Hierarchy & Shadows

To maintain a clean and uncluttered interface, we will adhere to a strict maximum of three primary layers in our Z-axis hierarchy. This shallow depth model prevents visual complexity and reinforces a feeling of focus and control. The layers are defined by their elevation, communicated through carefully crafted shadows.

#### Layer 1: The Canvas (z-index: 0)

* **Description**: This is the base background of the application. It has no elevation.
* **Shadow**: None.

#### Layer 2: The Workspace (z-index: 10)

* **Description**: This is the primary interactive layer where most user content and UI "cards" reside (e.g., the main note editor, sidebars, lists of files).
* **Shadow Token**: `shadow-md`
* **CSS Parameters**: `0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)`
* **Design Rationale**: This is our default shadow. It's soft and subtle, just enough to lift the primary "cards" off the background, clearly defining the user's workspace without creating harsh lines or visual noise.

#### Layer 3: The Moment (z-index: 20)

* **Description**: This layer is for transient, high-priority UI elements that demand immediate user attention and appear temporarily above the workspace. This includes modals, command palettes (Ctrl+K), dropdown menus, and popovers.
* **Shadow Token**: `shadow-xl`
* **CSS Parameters**: `0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)`
* **Design Rationale**: A larger, more diffuse shadow clearly communicates that this layer is temporary and sits above everything else. It helps focus the user on a specific, momentary task (like making a choice in a menu or confirming an action in a modal). Once the task is complete, this layer disappears, returning the user to their workspace.

### 8.2. Border Radius

Our border-radius system is designed to create a modern, friendly, and approachable interface. We follow your directive for large button radii, which sets the tone for the rest of the system.

* **Small (`rounded-md`)**: 6px
  * **Usage**: Subtle elements like tags, labels, and inline code blocks.
* **Medium (`rounded-xl`)**: 12px
  * **Usage**: The default radius for most UI "cards," input fields, and component containers.
* **Large / Pill (`rounded-full`)**: 9999px
  * **Usage**: Reserved for primary action buttons, search bars, and specific elements designed to be a prominent, friendly call to action (e.g., "pill-shaped" buttons). Also used for circular elements like avatars.

**Design Rationale**:

* **Friendliness & Modernity**: Using `rounded-full` for buttons creates a soft, "pill" aesthetic that is contemporary and inviting. It makes calls to action feel less rigid and more approachable.
* **Consistency**: The 12px default for cards and inputs complements the pill buttons beautifully. It's a significant enough radius to feel cohesive with the buttons, ensuring the entire interface shares the same soft, modern design language. The smaller 6px radius is used for minor elements where a large radius would be overwhelming.

### 8.3. Strokes / Borders

Borders are used sparingly, primarily to define interactive element boundaries rather than for decoration. Our layout relies more on spacing and shadows to create separation.

* **Default Weight**: 1px
* **Focus Weight**: 2px (Used for focus rings to meet accessibility requirements).
* **Color**: Use `border-default` for standard borders (e.g., on input fields). Use `border-subtle` for less prominent dividers.
* **Style**: Always solid lines.

**Design Rationale**: A minimalist approach to borders keeps the interface clean and reduces visual noise. We "show" separation through empty space, which is a calmer and more modern approach than outlining everything with lines.

### 8.4. Dividers

Dividers are used to create logical separation within a single component or card.

* **Style**: A 1px solid horizontal or vertical line.
* **Color**: Always use the lightest border color, `border-subtle`.

**Design Rationale**: Dividers should be almost imperceptible. Their purpose is to gently guide the eye and group related content, not to draw attention to themselves. Using the subtlest color ensures they fulfill this role without adding clutter.

### 8.5. (Optional) Glassmorphism / Blur Effects

**Not Used.**

**Design Rationale**: In alignment with our shallow Z-axis and focus on clarity, we will avoid using frosted glass or background blur effects. These effects can increase visual complexity, create performance overhead, and often detract from the readability of text—our highest priority. OrgDown's aesthetic is one of crisp, clear, and focused layers.

## 9. Interaction States

This section defines the visual feedback for all interactive UI elements across different states. A clear, consistent, and responsive state system is essential for providing user confidence and creating a smooth, tactile experience. Our approach is to make interactions feel tangible, as if the user is physically manipulating the elements on screen.

### 9.1. Core Principles

* **Immediate & Obvious Feedback**: Every user action—a hover, a click, a keypress—must receive an immediate and unambiguous visual response. There should be no doubt that the application has registered the input.
* **Physicality & Depth**: Interaction states should leverage our Z-axis model. Hovering can gently "lift" an element, while pressing can "push" it down, creating a satisfying, tangible feel.
* **Clarity for Accessibility**: The focus state must be distinct and highly visible, ensuring the application is fully navigable via keyboard. It is not an aesthetic choice; it is a functional requirement.
* **Consistency Builds Intuition**: The same interaction patterns will be used for similar components across the entire application, allowing users to build muscle memory and use the tool intuitively.
* **Accessibility & Reduced Motion**: The system must respect the user's operating system preference for reduced motion. When `prefers-reduced-motion` is enabled, all decorative or non-essential animations (such as element slide-ins, fades, or background transitions) should be disabled, retaining only essential transitions that communicate state changes (such as color fades for feedback). This ensures an inclusive experience for users who are sensitive to motion or have vestibular disorders.

### 9.2. State Definitions & Visual Specifications

Here we define the six core interaction states and how they apply to our primary components.

#### A. Default

* **Purpose**: The element's normal, resting state.
* **Visuals**: As defined in the Visual Style & Effects section. Buttons are `rounded-full`, cards are `rounded-xl`, and they rest at Layer 2 (`shadow-md`).

#### B. Hover

* **Purpose**: To signal interactivity and invite the user to click. It answers the question, "Can I click this?"
* **Visuals**:
  * **Background**: The background color subtly darkens. (e.g., Brand Blue becomes a darker shade; `bg-subtle` becomes `bg-ui`).
  * **Transform**: A slight upward translation: `transform: translateY(-2px)`.
  * **Shadow**: The shadow grows slightly larger and softer to enhance the "lifted" effect: `shadow-md` -> `shadow-lg`.

#### C. Focus

* **Purpose**: To clearly indicate the currently active element for keyboard navigation. This is critical for accessibility.
* **Visuals**:
  * **Outline**: A 2px solid outline using Brand Blue is applied.
  * **Offset**: The outline has an offset of 2px so it sits outside the element's border and does not interfere with its shape. `outline-offset: 2px`.
  * **Note**: If an element is both hovered and focused, it will display both the hover state visuals (lifted transform, darker background) and the focus ring.
  * **Focus State Consistency**: By default, focus is indicated with a 2px outline. For elements that already have a border (such as input fields or secondary buttons), it is acceptable to use a thicker or color-changed border to indicate focus, in order to avoid double outlines and maintain visual clarity.

#### D. Active / Pressed

* **Purpose**: To provide instant confirmation that a click or tap has been registered by the system.
* **Visuals**:
  * **Background**: The background color becomes its darkest shade.
  * **Transform**: The "lift" from the hover state is removed, and the element is slightly pushed down: `transform: translateY(1px)`. This creates a satisfying "click" motion.
  * **Shadow**: The shadow is significantly reduced or removed entirely (`shadow-sm` or `shadow-none`) to reinforce the "pressed in" effect.

#### E. Selected / Checked

* **Purpose**: To indicate a persistent, chosen state (e.g., the currently active page in a sidebar, a checked item).
* **Visuals**:
  * **For Buttons/Tabs**: The element remains in its "active" color state (e.g., solid Brand Blue background) but without any transform or shadow effects. The text weight might increase to `SemiBold`.
  * **For List Items/Cards**: A clear visual marker is applied. The most effective pattern is a 2px vertical accent bar on the left side of the item, using Brand Blue. The item's background may also change to a very light, subtle blue (`bg-blue-50` / `color-primary-lightest`).

#### F. Disabled

* **Purpose**: To clearly communicate that an element is not currently interactive.
* **Visuals**:
  * **Opacity**: Reduced to 0.5.
  * **Cursor**: The CSS `cursor: not-allowed` property is applied.
  * **Effects**: All hover, focus, and active state effects are removed. The element is visually and functionally inert.

## 10. Core Component Visual Specifications

This section provides detailed visual specifications for the core UI components of OrgDown. It serves as a practical guide for applying our design system's principles to create a consistent, intuitive, and aesthetically pleasing user interface. Each component is a direct manifestation of our established rules for color, typography, spacing, and interaction.

### 10.1. Buttons

Buttons are the primary interactive elements for user-initiated actions. Our system uses distinct variants to communicate visual hierarchy and intent.

#### Anatomy & Variants

* **Primary Button**: For the most important, positive action on a view (e.g., "Save Note," "Create Project"). There should typically be only one per view.
* **Secondary Button**: For secondary actions that are less critical or are alternatives to the primary action (e.g., "Cancel," "Add filter").
* **Tertiary / Ghost Button**: For low-emphasis actions, often used in toolbars or for minor operations (e.g., "Sort," "More options").
* **Destructive Button**: For dangerous or irreversible actions (such as "Delete"). This variant is based on the Secondary Button, but uses Error Red for the border and text color. On hover, the background color becomes a very light red, providing a clear visual cue for destructive actions.

#### Specifications

| Property         | Primary Button          | Secondary Button        | Tertiary / Ghost Button | Destructive Button        |
|------------------|-------------------------|--------------------------|--------------------------|---------------------------|
| **Height**       | 40px                   | 40px                    | 40px                    | 40px                     |
| **Background**   | Brand Blue (#2563EB)   | bg-ui (#E2E8F0)         | transparent             | transparent               |
| **Text Color**   | white                  | text-primary (#1E293B)  | text-primary (#1E293B)  | Error Red                 |
| **Border**       | none                   | 1px solid border-default| none                    | 1px solid Error Red       |
| **Border Radius**| rounded-full (9999px)  | rounded-full (9999px)   | rounded-full (9999px)   | rounded-full (9999px)     |
| **Padding**      | px-6 (24px)            | px-6 (24px)             | px-4 (16px)             | px-6 (24px)               |
| **Font Style**   | 14px SemiBold          | 14px SemiBold           | 14px SemiBold           | 14px SemiBold             |
| **Icon Size**    | 20px (if present)      | 20px (if present)       | 20px (if present)       | 20px (if present)         |
| **Icon Margin**  | 8px (space-2)          | 8px (space-2)           | 8px (space-2)           | 8px (space-2)             |

#### Interaction States

All buttons follow the global interaction state rules:

* **Hover**: Lifts up (`translateY(-2px)`) with a `shadow-lg` and darker background.
* **Focus**: Displays a 2px Brand Blue focus ring with a 2px offset.
* **Active/Pressed**: Pushes down (`translateY(1px)`) with `shadow-none` and the darkest background shade.

### 10.2. Form Elements

Input fields are fundamental to OrgDown. Their design prioritizes clarity, readability, and a clear indication of state.

#### Input Anatomy

* **Label**: A 12px Medium text label positioned above the input.
* **Input Area**: The main text entry field.
* **Helper/Error Text**: A 12px Regular text string below the input for hints or validation messages.

#### Input Specifications

| Property         | Value                   |
|------------------|-------------------------|
| **Height**       | 40px                   |
| **Background**   | bg-ui (#E2E8F0)        |
| **Text Color**   | text-primary (#1E293B) |
| **Border**       | 1px solid border-default (#CBD5E1) |
| **Border Radius**| rounded-xl (12px)      |
| **Padding**      | px-4 (16px)            |
| **Font Style**   | 14px Regular           |

#### Input Interaction States

* **Focus**: The border becomes 2px solid Brand Blue. No separate focus ring is needed as the border itself serves this purpose.
* **Error State**: The border becomes 1px solid Error Red, and the helper text also uses Error Red.

### 10.2.1. Checkboxes & Radio Buttons

Checkboxes and radio buttons should have a clear, accessible design:

* **Box/Dot Size**: 20px
* **Border**: 1px solid border-default
* **Checked State**: Background color is Brand Blue (#2563EB), with a white checkmark (checkbox) or dot (radio)
* **Shape**: Checkboxes are square with 4px radius; radios are circular
* **Focus State**: 2px Brand Blue outline or border
* **Spacing**: 8px between control and label

### 10.2.2. Select / Dropdown Menus

Select and dropdown menus should be visually consistent with input fields:

* **Trigger**: Same style as input fields (bg-ui, border-default, rounded-xl, 40px height)
* **Menu**: Layer 3 shadow-xl, Layer 2 background, rounded-xl, min-width matches trigger
* **Menu Item**: 40px height, hover bg-ui-hover, selected uses Brand Blue text
* **Focus State**: 2px Brand Blue outline or border

### 10.2.3. Toggles / Switches

Toggles and switches provide a clear on/off state:

* **Track**: 36px x 20px, bg-ui when off, Brand Blue when on
* **Slider**: 16px diameter, white, shadow-sm
* **Border Radius**: Full (pill shape)
* **Transition**: Smooth transform for slider movement
* **Focus State**: 2px Brand Blue outline or border

### 10.3. Cards

Cards are the primary containers for content, features, and functionality, forming the "Workspace" layer of our Z-axis model.

#### Card Specifications

| Property         | Value                   |
|------------------|-------------------------|
| **Background**   | bg-subtle (#F1F5F9)    |
| **Border Radius**| rounded-xl (12px)      |
| **Padding**      | space-6 (24px)         |
| **Shadow**       | shadow-md              |

#### Card Interaction States

Individual cards are typically not interactive. However, if an entire card functions as a link or button (e.g., in a file grid), it will adopt the full hover/focus/active states: lifting on hover and depressing on click.

### 10.4. Tags / Badges

Tags are used for displaying metadata, such as categories, priorities, or task statuses from our Semantic & Status color palette.

#### Tag Specifications

| Property         | Value                   |
|------------------|-------------------------|
| **Background**   | Contextual (e.g., 状态-待办, 优先级-高) |
| **Text Color**   | Should provide sufficient contrast with the background. |
| **Border Radius**| rounded-full (9999px)  |
| **Padding**      | py-1 (4px), px-3 (12px)|
| **Font Style**   | 12px SemiBold          |

### 10.5. Modals

Modals are "Moment" layer components, used for focused tasks that require blocking user interaction with the main workspace.

#### Modal Anatomy

* **Overlay**: A semi-transparent backdrop that covers the entire viewport.
* **Modal Card**: The main dialog window, which follows Card specifications.
* **Header**: A section containing the title (`<h2>`) and an optional close button (X icon).
* **Content**: The body of the modal.
* **Footer / Action Bar**: A section containing the action buttons (e.g., Primary and Secondary buttons).

#### Modal Specifications

| Property         | Value                   |
|------------------|-------------------------|
| **Overlay BG**   | rgba(0, 0, 0, 0.5)     |
| **Modal Card BG**| bg-base (#FFFFFF)      |
| **Border Radius**| rounded-xl (12px)      |
| **Shadow**       | shadow-xl              |
| **Max Width**    | 560px (for a standard modal) |
| **Action Bar**   | Buttons are typically right-aligned. The primary action is the rightmost button. |

## 11. Motion / Animation Principles

This section defines the guiding principles for all UI animations and transitions within the OrgDown application. Motion is a powerful tool that, when used correctly, can guide user attention, provide meaningful feedback, and create a smoother, more intuitive user experience. Our motion design is fundamentally functional, not decorative.

### 11.1. Core Principles

* **Purposeful & Informative**: Animations must have a clear purpose. They should be used to:
  * **Guide Focus**: Direct the user's eye to what's new or important (e.g., a new element appearing).
  * **Provide Feedback**: Confirm that a user's action has been registered (e.g., a state change on a button).
  * **Illustrate Hierarchy**: Show the relationship between elements (e.g., a modal appearing on top of the main view).
  * **Enhance Spatial Awareness**: Help users understand where they are in the application and where things come from or go to (e.g., a sidebar sliding in from the edge).
* **Responsive & Performant**: Motion should feel immediate and fluid. Animations must be highly optimized to run at a consistent 60 FPS and should never cause stutter, lag, or affect the application's responsiveness. We will prioritize CSS transforms (`transform`, `opacity`) over properties that trigger expensive layout reflows (e.g., `width`, `height`, `margin`).
* **Subtle & Swift**: The best animations are often the ones users feel rather than notice. Our animations will be quick and subtle, enhancing the experience without being distracting. Overly long or flashy animations will be strictly avoided as they detract from productivity.
* **Consistent & Predictable**: Similar interactions should always use the same animation patterns. This consistency builds user intuition and makes the application feel stable and reliable.
* **Accessibility & Reduced Motion**: The system must respect the user's operating system preference for reduced motion. When `prefers-reduced-motion` is enabled, all decorative or non-essential animations (such as element slide-ins, fades, or background transitions) should be disabled, retaining only essential transitions that communicate state changes (such as color fades for feedback). This ensures an inclusive experience for users who are sensitive to motion or have vestibular disorders.

### 11.2. Animation Parameters (The "Physics" of the UI)

To ensure consistency, all animations will use a standardized set of timings and easing functions.

#### Timing Scale (Duration)

* **Short (Fast)**: 100ms - 150ms
  * **Usage**: For reactive feedback on small components like buttons and toggles. For highlighting changes like color fades.
* **Medium (Default)**: 200ms - 300ms
  * **Usage**: For standard component transitions, such as expanding/collapsing an item or a new card appearing in a list.
* **Long (Deliberate)**: 300ms - 400ms
  * **Usage**: For large-scale screen transitions, such as a modal appearing or a sidebar sliding into view. This longer duration gives the user time to process the significant change in context.

#### Easing Functions

* **Default Easing**: `ease-in-out` (Cubic Bezier: 0.4, 0, 0.2, 1)
  * **Usage**: For most animations where an element moves from one point to another or changes size. This creates a natural-looking acceleration and deceleration.
* **Exit Easing**: `ease-out` (Cubic Bezier: 0, 0, 0.2, 1)
  * **Usage**: When an element is exiting the screen (e.g., a notification disappearing). It starts fast and slows down, allowing the user to notice it before it's gone without feeling abrupt.
* **Entrance Easing**: `ease-in` (Cubic Bezier: 0.4, 0, 1, 1)
  * **Usage**: When an element is entering the screen. It starts slow and accelerates, smoothly drawing attention.

### 11.3. Common Animation Patterns

Here are specific examples of how these principles and parameters will be applied to core interactions.

#### State Transitions (e.g., Hover, Press)

* **Animation**: Changes to `transform` (for lifting/pressing) and `box-shadow`.
* **Duration**: Short (150ms).
* **Easing**: `ease-out`. This makes the initial feedback feel very fast and responsive.

#### Element Appearance / Disappearance (e.g., a new task in a list)

* **Animation**: A combination of `opacity` (fade in/out) and a subtle `transform: translateY(16px)` (slide up from below).
* **Duration**: Medium (250ms).
* **Easing**: `ease-in-out`. This makes the arrival feel gentle and organized, not jarring.

#### Modal & Sidebar Transitions

* **Animation**:
  * **Modal**: Appears by transitioning both `opacity` (from 0 to 1) and `transform: scale(0.95)` (from 0.95 to 1). This creates a gentle "pop" into focus. The overlay backdrop fades in simultaneously.
  * **Sidebar**: Slides in from the edge of the screen using `transform: translateX()`.
* **Duration**: Long (350ms).
* **Easing**: `ease-in-out`. The longer duration allows the user's brain to comfortably track the major layout change.

#### List Reordering (e.g., Drag and Drop)

* **Animation**: When a user drags an item, other items in the list should smoothly animate to their new positions. This is a crucial affordance that makes drag-and-drop feel fluid and intuitive.
* **Duration**: Medium (250ms).
* **Easing**: `ease-in-out`.
