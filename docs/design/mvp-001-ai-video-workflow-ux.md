# AI Video Workflow MVP UX Specification

> Status: Draft — deferred. The plan of record is the PRD main line; see
> `docs/architecture/mvp-001-ai-video-workflow.md`.
> Last Updated: 2025-10-04

## 1. Context & Goals

This document translates the architecture described in [`docs/architecture/mvp-001-ai-video-workflow.md`](../architecture/mvp-001-ai-video-workflow.md) into concrete user experience guidance. It covers the single-template workflow ("YouTube 科普视频") shipped in the MVP and prepares the ground for later extensibility.

### 1.1 Problem Statement

Teams need a deterministic pipeline that turns a typed topic into an editable video draft without juggling disparate tools. The experience must:

- Guide a solo or small team user from configuration through export, exposing AI-generated assets at each step.
- Balance automation with explicit approval gates, so humans stay in control of outline, script, and final cut quality.
- Surface operational telemetry (status, retries, errors) inline to unblock troubleshooting.

### 1.2 Success Metrics (MVP)

- **Completion Rate**: ≥70% of initiated workflows reach export without PM/engineer intervention.
- **First Draft Satisfaction**: ≥60% of users rate the auto-edited preview as "usable" or better in lightweight surveys.
- **Time to First Cut**: ≤15 minutes median from template configuration to preview being ready (excluding human review time).

## 2. UX Principles

1. **Make Automation Legible**: Every AI action (outline, script, keywords, auto-edit) exposes inputs, outputs, and confidence hints so users can override with confidence.
2. **Approval is a Ceremony**: The transition from generation to the next phase always requires an explicit human action; describe the consequences clearly.
3. **Reduce Context Switching**: Keep configuration, review, asset management, and export within a single canvas workspace, using panels rather than page navigation.
4. **Progress over Perfection**: Failures degrade gracefully by offering retry/edit paths rather than blocking the entire workflow.

## 3. Personas & Use Scenarios

| Persona | Goals | Pain Points Today | MVP Supports |
| --- | --- | --- | --- |
| Producer (solo creator) | Ship regular science explainers quickly | Script writing takes time; stock footage search is tedious | Guided outline/script generation, auto-edit preview |
| Content Lead (small team) | Maintain brand tone, ensure factual accuracy | Hard to audit AI output; needs approval checkpoints | Locking steps, diff-friendly previews, audit trail |
| Technical PM | Monitor workflow health, triage failures | Lacks visibility into AI/worker errors | Inline status, node logs, retry controls |

Assumptions:

- MVP supports a single active editor at a time (no concurrent edits).
- Workflow template parameters are fixed; users cannot add/remove nodes.
- The system stores generated assets per workspace; sharing happens via exports.

## 4. End-to-End Flow

```mermaid
flowchart TD
    A[Start Workflow Template] --> B[Configure Topic & Audience]
    B --> C[Submit Configuration]
    C --> D{Outline Ready?}
    D -- AI success --> E[Review Outline]
    D -- AI error --> D1[Outline Error Panel]
    D1 -->|Retry| C
    E --> F{Approve Outline?}
    F -- Approve --> G[Generate Script & Keywords]
    F -- Request Edit --> E1[Inline Outline Editor]
    E1 --> E
    G --> H{Script Ready?}
    H -- AI success --> I[Review Script]
    H -- AI error --> H1[Script Error Panel]
    H1 -->|Retry| G
    I --> J{Approve Script?}
    J -- Approve --> K[Trigger TTS + Timestamp]
    J -- Edit --> I1[Inline Script Editor]
    I1 --> I
    K --> L{Audio & Timestamps Ready?}
    L -- success --> M[Media Harvesting]
    L -- error --> L1[Audio Error Panel]
    L1 -->|Retry| K
    M --> N{Media Library Ready?}
    N -- success --> O[Auto-Edit Assembly]
    N -- error --> N1[Media Error Panel]
    N1 -->|Retry| M
    O --> P{Preview Ready?}
    P -- success --> Q[Preview & Adjust]
    P -- error --> P1[Assembly Error Panel]
    P1 -->|Retry| O
    Q --> R{Approve Export?}
    R -- Export --> S[Export MP4 / OTIO]
    R -- Needs Changes --> Q1[Manual Clip Tweaks]
    Q1 --> Q
    S --> T[Workflow Complete]
```

## 5. Viewport Architecture

The workflow lives on a single responsive page composed of a central canvas plus contextual side panels. Tablet and desktop are primary; mobile is deferred.

```mermaid
graph LR
    Canvas[Workflow Canvas]
    Inspector[Node Inspector]
    Timeline[Preview Panel]
    Drawer[Asset Drawer]
    Toast[Notifications]
    Canvas --- Inspector
    Canvas --- Drawer
    Canvas --- Toast
    Timeline --- Canvas
```

- **Workflow Canvas (center)**: `@xyflow/react` graph showing fixed nodes with status badges and dependency edges.
- **Node Inspector (right panel)**: Contextual forms/details for the selected node. Tabs: Details, Output, History.
- **Asset Drawer (left collapsible)**: Searchable list of generated assets (audio, footage, metadata) with filters by node.
- **Preview Panel (bottom dock)**: Video player and timeline for the assembled cut; supports quick trims and clip swaps.
- **Notifications (top-right)**: Inline toasts for success/error; persistent issues also appear in node badges.

## 6. Screen Specifications

### 6.1 Template Configuration (Node: Configuration)

- **Layout**: Two-column form inside inspector. Left column for input fields; right column for live validation + guidance.
- **Fields**: Topic (text area), Target Audience (multi-tag), Tone (dropdown), Keywords (chip input), Length (select).
- **Interactions**:
  - Submit CTA stays disabled until validation passes; include summary of estimated runtime.
  - Show AI cost estimate (tokens, TTS minutes) for transparency.
  - After submission, node state becomes "Processing"; inspector switches to status view with logs.
- **Empty States**: Provide example topics to inspire new users.

### 6.2 Outline Review (Node: Outline)

- **Presentation**: Markdown preview with collapsible sections; each heading shows AI confidence badge (High/Medium/Review).
- **Actions**: Approve, Edit, Regenerate. Editing opens inline rich text editor supporting Markdown shortcuts.
- **Diff Support**: When comparing against regenerated versions, highlight changes with side-by-side diff view.
- **Error Handling**: Dedicated panel listing API error message, retry/backoff count, last attempted prompt snippet.

### 6.3 Script Review (Node: Script)

- **Display**: Split view with script body on left, metadata (tone, length, voice persona) on right.
- **Controls**: Approve, Edit, Regenerate, Copy to Clipboard. Editing exposes per-section tone adjustments with suggested variants.
- **Warnings**: Display automatic fact-check flags (if any) sourced from future platform modules; for MVP, show placeholder "Manual verification required" banner.

### 6.4 Media Library & Auto-Edit (Nodes: Visual Keywords, Media Harvesting, Auto Edit)

- **Media Library Drawer**: Grid list with thumbnails, source attribution, duration, usage indicator (checkmark if used in cut).
- **Keyword Chip Bar**: Displays top tags with counts; clicking filters assets.
- **Auto-Edit Timeline**: Timeline component mapping audio segments to media clips. Users can swap a clip via drag from library.
- **Preview Controls**: Play/Pause, Skip to Section, Loop, Volume, Download Preview.
- **Issue Banner**: If a clip failed to download or mismatched aspect ratio, show inline warnings with "Replace" shortcut.

### 6.5 Export Modal

- **Trigger**: Export button from preview panel after approvals complete.
- **Options**: MP4 quality (720p default), Include OTIO toggle, Include Project Metadata JSON toggle.
- **Post-Export**: Show success screen with download links and shareable preview URL (internal for now). Provide CTA to duplicate workflow for new topic.

## 7. Interaction Patterns & States

| Pattern | Description | Notes |
| --- | --- | --- |
| Node Badge | Circle containing state (待命, 处理中, 待审核, 已完成, 错误) with color coding | Use Tailwind semantic tokens (`bg-status-*`). |
| Approval Gate | CTA requiring confirmation modal summarizing downstream effects | For script approval, call out that TTS/Timestamps will start immediately. |
| Retry Action | Secondary button within error panels; shows countdown if backoff is active | Disable until backoff expires; provide tooltip with next retry time. |
| Activity Log | Accordion at bottom of inspector listing events with timestamp, actor, result | Filterable by system vs human actions. |
| Toast Notifications | Appear top-right, auto-dismiss after 6s, persist in Notifications panel | Errors persist until resolved. |

### 7.1 Keyboard Shortcuts (Desktop)

- `Space`: Play/Pause preview when focus is on player.
- `Cmd/Ctrl + Enter`: Approve current node (available when validation passes).
- `Cmd/Ctrl + Shift + R`: Regenerate output for selected node.
- `Esc`: Close modals/drawers.

### 7.2 Accessibility Considerations

- Maintain WCAG AA contrast for status colors; use icons + text for colorblind support.
- Provide ARIA live regions for status updates coming from SSE to announce state changes.
- Ensure all critical actions (Approve, Retry) are reachable via keyboard and screen reader labels.

## 8. Telemetry & Observability Surface

- **Inline Metrics**: Each node inspector shows latest duration, retry count, and cost. Present as compact cards.
- **Global Status Bar**: Top bar summarizing total runtime, workflow health (OK / Attention / Blocked), and queue latency (if accessible).
- **Audit Trail Export**: Button in Activity Log to download JSON audit for compliance.

## 9. Copy Guidelines

- Use concise, action-oriented language. Example: "Approve script to start voice generation".
- When automation fails, explain cause + next step: "TTS service timed out. Retry now or edit the script before re-running."
- Badge labels remain in Chinese to align with core workflow taxonomy (待命, 处理中, etc.). Supporting text can be bilingual if needed, but MVP defaults to Chinese UI with English toggle deferred.

## 10. Future Enhancements Placeholder

- Multi-user presence indicators and comment threads per node.
- Templated brand tone presets stored per workspace.
- Inline fact-check integration with knowledge graph.

## 11. Open Questions

1. Do we surface cost estimates cumulatively or per node, and where should budget warnings live?
2. Should we allow partial exports (e.g., audio-only) before full video approval?
3. How do we display version history once outline/script revisioning is enabled beyond simple diffs?
4. What is the minimum viable manual edit capability in the timeline (trim vs full clip editor)?
