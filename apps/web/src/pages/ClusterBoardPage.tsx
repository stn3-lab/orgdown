import { useMemo, useState } from 'react';
import { useDebounceFn, useRequest } from 'ahooks';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileText, Puzzle, Sparkles } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useNoteRepository,
  usePluginOutcomeTarget,
  usePluginWriter,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import {
  documentId,
  journalReference,
  notePath,
  noteReference,
  picturesInText,
} from '@orgdown/orgdown-core';
import ClusterCanvas, {
  BOARD_KEY,
  OUTPUT_KEY,
  type CanvasMaterial,
} from '@/features/clusters/components/ClusterCanvas';
import ClusterNeighbourPanel from '@/features/clusters/components/ClusterNeighbourPanel';
import AnnotationWorkspace from '@/features/clusters/components/AnnotationWorkspace';
import MaterialInspector, {
  type InspectorSubject,
} from '@/features/clusters/components/MaterialInspector';
import NoteViewSwitch, {
  type NoteView,
} from '@/features/clusters/components/NoteViewSwitch';
import { clusterEdges } from '@/features/clusters/model/cluster-edges';
import { citationLabel } from '@/features/clusters/model/annotation-anchors';
import { moveReference } from '@/features/clusters/model/cluster-filing';
import { boardOutput, outputHref } from '@/features/clusters/model/cluster-output';
import { neighboursOf } from '@/features/clusters/model/cluster-neighbours';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useDocumentEdit } from '@/features/ai-assist/use-document-edit';
import DocumentEditPanel from '@/features/ai-assist/components/DocumentEditPanel';
import PluginRunAnswer from '@/features/plugins/components/PluginRunAnswer';
import { runPluginNow } from '@/features/plugins/model/run-plugin';
import { appPluginStore, usePluginStore } from '@/features/plugins/store/plugin-store';
import type { PluginRunRecord } from '@/features/plugins/store/plugin-store';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { composeFromMaterialsPrompt } from '@/ai/prompts/compose-from-materials-prompt';
import {
  candidateOf,
  gatherCandidates,
  insertReferences,
  referenceLineFor,
  type GatherCandidate,
} from '@/features/clusters/model/cluster-gather';
import {
  documentSections,
  materialSectionOf,
  sectionAtLine,
} from '@/features/clusters/model/cluster-sections';
import {
  clusterLayoutPath,
  parseClusterLayout,
  laneColumnX,
  placeLanes,
  placeNodes,
  serializeClusterLayout,
  type CanvasPoint,
} from '@/features/clusters/model/cluster-layout';
import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import { previewOf } from '@/shared/lib/text/preview';
import DocumentSurface from '@/shared/components/layouts/DocumentSurface';
import {
  PAGE_ACTION_CLASS,
  PAGE_ICON_ACTION_CLASS,
  PageBody,
  PageHeading,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';
import { isImeComposing } from '@/shared/lib/dom/ime';

/** How many candidates the gathering row offers at once. */
const SECTION_LIMIT = 30;

/**
 * How much of a material a composition pass gets.
 *
 * A card shows one line; a composition has to be written *from* the material, so
 * the prompt gets the body — bounded, because a workbench of thirty materials
 * would otherwise send megabytes to the agent. A cut body says so, and the
 * prompt tells the agent to treat what is missing as missing.
 */
const MATERIAL_TEXT_LIMIT = 1_200;

/**
 * The material's text for a composition pass, bounded and honest about it.
 *
 * @param text - The document's whole text.
 * @returns The text, or its beginning with a note saying it was cut.
 */
const boundedMaterialText = (text: string): string => {
  const trimmed = text.replace(/\s+$/u, '');
  if (trimmed.length <= MATERIAL_TEXT_LIMIT) {
    return trimmed;
  }
  const rest = trimmed.length - MATERIAL_TEXT_LIMIT;
  return `${trimmed.slice(0, MATERIAL_TEXT_LIMIT)}\n…（后面还有 ${String(rest)} 字没有给出）`;
};

/** The first written line, for a label (`formatEntryStamp` is for cards). */
const firstLineOf = (text: string): string =>
  text.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';

/** The address of one section of one note, which is how everything opens a part. */
const sectionHref = (slug: string, anchor: string): string =>
  `/notes/${encodeURIComponent(slug)}?section=${encodeURIComponent(anchor)}`;

/**
 * One workbench: a board, and the output it is for (`F-OE-013`, `ADR-0132`).
 *
 * The board is the note this page is opened on, and **its own references are the
 * materials** — the direction Obsidian's canvas has, and the one the product
 * means: the workbench holds the notes and entries it is working with, and they
 * are not edited to say so. Gathering, and taking a node's expanded references,
 * write a reference into the board's text; the canvas cannot show anything the
 * board does not say, and the deliverable is never touched by either.
 *
 * The thing being made is named in the board's preamble (`#+OUTPUT:`) and is a
 * note: the first output type, and the one every later type would be produced
 * from (`ADR-0125`). Composition writes **it**, creating it when it is not there.
 *
 * Who makes it is named on the next line (`#+OUTPUT_BY:`, `ADR-0141`). No line
 * means the agent pass writes the note; a plugin id means that plugin is what
 * the board offers — and what it makes is a file of its own (`ADR-0140`), so the
 * note stays the person's own text.
 *
 * @returns The rendered page.
 */
const ClusterBoardPage = () => {
  const { slug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { storage } = useWorkspace();
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const revision = useWorkspaceRevision();
  const [moved, setMoved] = useState<ReadonlyMap<string, CanvasPoint>>(new Map());
  /**
   * The scale the user has chosen this sitting (`ADR-0137`), or `null` while the
   * one the file holds is what should be drawn.
   *
   * Kept like {@link moved} and for the same reason: the screen follows the
   * gesture, and the file is written beside the workspace.
   */
  const [zoomed, setZoomed] = useState<number | null>(null);
  /**
   * How the cards are arranged: where the hand put them, or one column per
   * section of the document with the unfiled material last (`ADR-0285`).
   *
   * Like a position and a zoom, this is a way of looking rather than knowledge,
   * so it is not written to the layout file. Dragging a card is the gesture that
   * answers it: a moved card means the arrangement is the hand's again.
   */
  const [arrange, setArrange] = useState<'free' | 'sections'>('free');
  /**
   * Which reading of the same workbench is open (`ADR-0261`).
   *
   * The view lives in the address so a refresh, a shared link and the browser's
   * back gesture all return to the same reading.
   */
  const view: NoteView = searchParams.get('view') === 'canvas' ? 'canvas' : 'annotations';
  /**
   * The material selected in both readings.
   *
   * A selection is view state, not workspace knowledge: it is remembered only
   * while the page is mounted and never written beside the Org file.
   */
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  /**
   * The name the gathering row is asking about (`ADR-0126`).
   *
   * It starts as the board's own name — the workbench of 「技术调研」 is about
   * things called 技术调研 until the user says otherwise — and the field is
   * editable because a cluster's name is the user's word, not ours.
   */
  const [gatherName, setGatherName] = useState('');
  /**
   * Which section a gathered reference is written into (`ADR-0131`).
   *
   * `''` is the end of the board; a heading's anchor is a section of the board
   * the user picked. The choice lives in the control rather than in the file:
   * what is written down is the reference, in the place the user put it.
   */
  const [gatherAt, setGatherAt] = useState('');
  const [gathering, setGathering] = useState<string | null>(null);
  /**
   * The document whose references the panel is reading (`ADR-0133`, `ADR-0138`).
   *
   * A **document**, not a card key: the panel can follow a neighbour that is not
   * on the board yet, and reading a document must not be the same state as
   * something being *on* the canvas. What the canvas highlights is derived from
   * this — only a document that is a card has a card to highlight.
   */
  const [exploring, setExploring] = useState<{
    readonly kind: 'note' | 'journal';
    readonly id: string;
    readonly title: string;
  } | null>(null);
  const [naming, setNaming] = useState('');
  const [isNamingOpen, setIsNamingOpen] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  /** What the producer answered the last time it was asked to run (`ADR-0141`). */
  const [production, setProduction] = useState<PluginRunRecord | null>(null);
  const [producing, setProducing] = useState(false);
  const ai = useAiAssist();
  const { plugins, status: pluginStatus } = usePluginStore();
  const outcomes = usePluginOutcomeTarget();
  /* An entry a plugin asks for goes through the ordinary capture writer. */
  const writeEntry = usePluginWriter();

  const board = useRequest(
    async () => {
      if (slug === '') {
        return null;
      }
      const [note, references, layoutText] = await Promise.all([
        noteRepository.read(slug),
        repository.referencesFrom('note', slug),
        storage.readText(clusterLayoutPath(slug)).catch(() => null),
      ]);

      if (note === null) {
        return {
          note: null,
          output: null,
          outputNote: null,
          materials: [] as readonly CanvasMaterial[],
          sections: [],
          candidates: [] as readonly GatherCandidate[],
          edges: [],
          saved: parseClusterLayout(layoutText),
          name: slug,
        };
      }

      const output = boardOutput(note.output, note.outputBy);
      const outputNote = output === null ? null : await noteRepository.read(output.slug);
      const outputReferences =
        output === null ? [] : await repository.referencesFrom('note', output.slug);

      const boardId = documentId('note', slug);
      const outputId = output === null ? null : documentId('note', output.slug);
      /*
       * A document that is on the canvas as one of the workbench's own two nodes
       * is not also a material: the board is not material for itself, and the
       * output has its own card. (The probe found the first version of the
       * candidate list offering a workbench itself — `ADR-0129` §4.)
       */
      const cited = references.filter((reference) => {
        const id = documentId(reference.kind, reference.id);
        return id !== boardId && id !== outputId;
      });
      /*
       * A document the board cites twice is one card: the canvas is a set of
       * materials, not a list of mentions (`ADR-0130`).
       */
      const unique = [
        ...new Map(cited.map((reference) => [documentId(reference.kind, reference.id), reference])).values(),
      ];

      const sections = documentSections(note.body);
      const outputSections = outputNote === null ? [] : documentSections(outputNote.body);
      /** The line the output cites a document on, which is where it used it. */
      const usedLines = new Map(
        outputReferences.map((reference) => [documentId(reference.kind, reference.id), reference.line]),
      );

      const materials: readonly CanvasMaterial[] = await Promise.all(
        unique.map(async (reference): Promise<CanvasMaterial> => {
          const id = documentId(reference.kind, reference.id);
          const document = await repository.documentById(reference.kind, reference.id);
          const filed = sectionAtLine(sections, reference.line);
          const usedLine = usedLines.get(id);
          const used = usedLine === undefined ? null : sectionAtLine(outputSections, usedLine);
          /*
           * One line per card, always one of two true sentences (`ADR-0132` §6):
           * the output uses it, or only the board holds it.
           */
          /*
           * One fact per line (`ADR-0139`): this one is the **output using it**,
           * and the card's second line is where the **board files it**. The old
           * single line had to choose between the two — so a material that was
           * both used and filed could only say one of them, and once filing got
           * its own line the fallback below printed the same sentence twice (the
           * probe's screenshot is what caught it).
           */
          const usage =
            used !== null && output !== null
              ? { to: sectionHref(output.slug, used.anchor), label: `用在「${used.title}」` }
              : null;
          return {
            key: id,
            kind: reference.kind,
            id: reference.id,
            citedAs: citationLabel(reference.context, reference, reference.label),
            // A dangling reference is the user's own line, and it keeps its row.
            title: document?.label ?? reference.label,
            excerpt:
              document === null
                ? reference.context
                : /*
                   * The notes list's own preview rule (`ADR-0144`), so a document
                   * is recognised the same way on the canvas as in the feed — and
                   * the line the card already shows as its title is skipped, which
                   * is what stopped a card reading `* 什么时候再看一次`.
                   */
                  previewOf(document.text, { skip: document.label }),
            body: boundedMaterialText(document?.text ?? reference.context),
            day:
              reference.kind === 'journal' && reference.day !== ''
                ? formatJournalDay(reference.day)
                : '',
            usage,
            section: materialSectionOf(filed),
            // The board's own line, which a re-filing moves (`ADR-0139`).
            line: reference.line,
            missing: document === null,
          };
        }),
      );

      /*
       * The pictures the board's own text points at (`F-OE-008` US5, `ADR-0251`).
       *
       * A picture is material the same way a note is — it is written in the
       * board's text — and it is drawn with the same attachment renderer the
       * timeline uses. Only images: a recording or a PDF written the same way
       * wants its own decision about what its card shows, and this record makes
       * none for them.
       */
      const pictures: readonly CanvasMaterial[] = picturesInText(note.body).map((picture) => ({
        key: `file:${picture.path}`,
        kind: 'picture' as const,
        id: picture.path,
        citedAs: picture.label,
        title: picture.label,
        excerpt: '',
        /*
         * What a composition pass may cite: the link itself, which is how this
         * document already says the picture is here. The bytes are not text and
         * never travel (`ADR-0002`).
         */
        body: `[[file:${picture.path}][${picture.label}]]`,
        day: '',
        usage: null,
        section: materialSectionOf(sectionAtLine(sections, picture.line)),
        line: picture.line,
        /*
         * A picture whose file is gone draws the renderer's own "not here"
         * (`F-CI-002`), so this is not the dangling-reference case: the link
         * names a path, and the path is the whole claim.
         */
        missing: false,
      }));

      /*
       * What each node's own text links to (`ADR-0128`). One read per node, done
       * together: a canvas holds dozens of cards, not thousands, and the edges
       * are the whole point of drawing them.
       */
      const own = new Map<string, string>([[BOARD_KEY, boardId]]);
      if (output !== null && outputId !== null) {
        own.set(OUTPUT_KEY, outputId);
      }
      const outgoing = new Map<string, readonly string[]>();
      outgoing.set(BOARD_KEY, unique.map((reference) => documentId(reference.kind, reference.id)));
      if (output !== null && outputId !== null) {
        outgoing.set(
          OUTPUT_KEY,
          outputReferences.map((reference) => documentId(reference.kind, reference.id)),
        );
      }
      const perMaterial = await Promise.all(
        materials.map(async (material) => ({
          key: material.key,
          /*
           * A picture points at nothing this graph knows (`ADR-0251`): it is a
           * file, not a document, so it has no links of its own and no card
           * edge leaves it.
           */
          targets:
            material.kind === 'picture'
              ? []
              : (await repository.referencesFrom(material.kind, material.id)).map((reference) =>
                  documentId(reference.kind, reference.id),
                ),
        })),
      );
      for (const entry of perMaterial) {
        outgoing.set(entry.key, entry.targets);
      }

      const nodes = [
        BOARD_KEY,
        ...(output === null ? [] : [OUTPUT_KEY]),
        ...materials.map((material) => material.key),
      ];

      /*
       * The gathering row's candidates: what the name finds that the canvas does
       * not already hold (`ADR-0126` finds, `ADR-0132` holds).
       */
      const name = gatherName.trim() === '' ? slug : gatherName.trim();
      const found = await repository.queryWorkspace(`cluster:${name}`, SECTION_LIMIT);
      const onCanvas = new Set([
        boardId,
        ...(outputId === null ? [] : [outputId]),
        ...materials.map((material) => material.key),
      ]);
      const candidates = gatherCandidates(
        [
          ...found.notes.map((match) =>
            candidateOf({ kind: 'note', id: match.id, label: match.title, day: '' }),
          ),
          ...found.entries.map((reference) =>
            candidateOf({
              kind: 'journal',
              id: reference.entry.id,
              label: firstLineOf(reference.entry.content),
              day: reference.entry.day,
            }),
          ),
        ],
        onCanvas,
      );

      return {
        name,
        candidates,
        note,
        output,
        outputNote,
        materials: [...materials, ...pictures],
        sections,
        edges: clusterEdges(nodes, own, outgoing),
        saved: parseClusterLayout(layoutText),
      };
    },
    { refreshDeps: [repository, noteRepository, storage, slug, revision, gatherName] },
  );

  const data = board.data;
  const refresh = board.refresh;
  /*
   * The two lists the board was built with. Memoised because the canvas'
   * positions are: a fresh `[]` on every render would re-lay-out the canvas on
   * every keystroke in the gathering row.
   */
  const materials = useMemo(() => data?.materials ?? [], [data?.materials]);
  const sections = useMemo(() => data?.sections ?? [], [data?.sections]);
  /** How many materials the output has already taken up. */
  const usedCount = materials.filter((material) => material.usage !== null).length;
  /** The section the next take is written into, or `null` for the end. */
  const gatherTarget = sections.find((section) => section.anchor === gatherAt) ?? null;
  /** The words a take is described with, in the panel and under the row. */
  const targetLabel = gatherTarget === null ? '文末' : `「${gatherTarget.title}」`;
  const output = data?.output ?? null;
  const zoom = zoomed ?? data?.saved.zoom ?? 1;
  const boardId = documentId('note', slug);
  const outputId = output === null ? null : documentId('note', output.slug);
  /*
   * Nothing is selected until the user points at something. An automatic
   * selection made the inspector claim attention before the person had asked
   * for it, and filled the document with a highlight they did not choose.
   */
  const canvasSelection = selectedKey;
  const selectedMaterial = materials.find((material) => material.key === canvasSelection) ?? null;
  const inspectedSubject: InspectorSubject | null = (() => {
    if (data?.note == null) {
      return null;
    }
    if (canvasSelection === BOARD_KEY) {
      return {
        key: BOARD_KEY,
        id: slug,
        kind: 'board',
        title: data.note.title,
        excerpt: '这篇文稿的正文。正文里的引用，就是引用视图和画布共同使用的资料。',
        href: `/notes/${encodeURIComponent(slug)}`,
        line: null,
        section: null,
        usage: null,
        missing: false,
      };
    }
    if (canvasSelection === OUTPUT_KEY && output !== null) {
      return {
        key: OUTPUT_KEY,
        id: output.slug,
        kind: 'output',
        title: output.title,
        excerpt:
          data.outputNote === null
            ? '还没写。让 agent 编排一遍会创建它。'
            : '由这篇文稿里的资料写出的产出物。',
        href: outputHref(output.slug),
        line: null,
        section: null,
        usage: null,
        missing: data.outputNote === null,
      };
    }
    if (selectedMaterial === null) {
      return null;
    }
    return {
      key: selectedMaterial.key,
      id: selectedMaterial.id,
      kind: selectedMaterial.kind,
      title: selectedMaterial.title,
      excerpt: selectedMaterial.excerpt,
      href: selectedMaterial.missing
        ? null
        : selectedMaterial.kind === 'note'
          ? `/notes/${encodeURIComponent(selectedMaterial.id)}`
          : selectedMaterial.kind === 'journal'
            ? `/?entry=${encodeURIComponent(selectedMaterial.id)}`
            : null,
      line: selectedMaterial.line,
      section: selectedMaterial.section,
      usage: selectedMaterial.usage,
      missing: selectedMaterial.missing,
    };
  })();

  /** An address for one reading, with the rest of the note query intact. */
  const viewHref = (next: NoteView): string => {
    const params = new URLSearchParams(searchParams);
    if (next === 'document') {
      params.delete('view');
    } else {
      params.set('view', next);
    }
    const query = params.toString();
    return `/notes/${encodeURIComponent(slug)}${query === '' ? '' : `?${query}`}`;
  };

  /** Changes reading while keeping the material selected in both. */
  const showAnnotationsAt = (key: string): void => {
    setSelectedKey(key);
    const params = new URLSearchParams(searchParams);
    params.set('view', 'annotations');
    setSearchParams(params);
  };
  /**
   * The card the canvas should highlight: the document the panel is reading,
   * when that document is one of the cards (`ADR-0138`).
   *
   * Following a neighbour that is not on the board highlights nothing, which is
   * the truth — there is no card to point at.
   */
  const expandedCardKey = ((): string | null => {
    if (exploring === null) {
      return null;
    }
    const key = documentId(exploring.kind, exploring.id);
    if (key === boardId) {
      return BOARD_KEY;
    }
    if (outputId !== null && key === outputId) {
      return OUTPUT_KEY;
    }
    return materials.some((material) => material.key === key) ? key : null;
  })();

  /** Opens one card's references in the panel, or closes them when they are open. */
  const expandCard = (key: string): void => {
    const node =
      key === BOARD_KEY
        ? { kind: 'note' as const, id: slug, title: data?.note?.title ?? slug }
        : outputId !== null && key === OUTPUT_KEY && output !== null
          ? { kind: 'note' as const, id: output.slug, title: output.title }
          : (() => {
              const material = materials.find((one) => one.key === key);
              /*
               * A picture has no document to expand into (`ADR-0251`): what is
               * beside a document is its links and its text, and a file has
               * neither.
               */
              return material === undefined || material.kind === 'picture'
                ? null
                : { kind: material.kind, id: material.id, title: material.title };
            })();
    if (node === null) {
      return;
    }
    setExploring((current) =>
      current !== null && documentId(current.kind, current.id) === documentId(node.kind, node.id)
        ? null
        : node,
    );
  };

  const positions = useMemo(
    () =>
      placeNodes(
        new Map([...(data?.saved.positions ?? new Map()), ...moved]),
        output === null ? [BOARD_KEY] : [BOARD_KEY, OUTPUT_KEY],
        materials.map((material) => material.key),
      ),
    [data?.saved, moved, materials, output],
  );

  /**
   * The material, in reading order, grouped by the section it is filed in.
   *
   * The document's headings in the order it writes them, then everything that
   * has no section (`ADR-0132`: unfiled material lives at the end of the text).
   */
  const laneGroups = useMemo(() => {
    const order = [...sections.map((section) => section.anchor), ''];
    const byAnchor = new Map<string, string[]>(order.map((anchor) => [anchor, []]));
    for (const material of materials) {
      const anchor = material.section?.anchor ?? '';
      const bucket = byAnchor.get(anchor) ?? byAnchor.get('');
      bucket?.push(material.key);
    }
    return order
      .map((anchor) => ({
        anchor,
        title:
          anchor === ''
            ? '还没放进正文'
            : (sections.find((section) => section.anchor === anchor)?.title ?? ''),
        keys: byAnchor.get(anchor) ?? [],
      }))
      .filter((lane) => lane.keys.length > 0);
  }, [materials, sections]);

  /** The lane arrangement, which is read from the text rather than remembered. */
  const lanedPositions = useMemo(
    () =>
      placeLanes(
        output === null ? [BOARD_KEY] : [BOARD_KEY, OUTPUT_KEY],
        laneGroups.map((lane) => lane.keys),
      ),
    [laneGroups, output],
  );

  /**
   * Reads the card whose references were unfolded (`ADR-0133`).
   *
   * A separate request from the board's, so unfolding a card does not re-read
   * every document on the canvas — and nothing is read at all until somebody
   * asks.
   */
  const neighbour = useRequest(
    async () => {
      const current = board.data;
      if (exploring === null || current === undefined || current === null || current.note === null) {
        return null;
      }

      const [out, back] = await Promise.all([
        repository.referencesFrom(exploring.kind, exploring.id),
        repository.backlinksFor(exploring.kind, exploring.id),
      ]);
      const onCanvas = new Set<string>([
        documentId('note', slug),
        ...(current.output === null ? [] : [documentId('note', current.output.slug)]),
        ...current.materials.map((material) => material.key),
      ]);

      return {
        /*
         * Whether the document being read is one of the cards behind the panel:
         * a neighbour can be followed without being taken, and the panel says
         * which of the two it is showing.
         */
        node: {
          title: exploring.title,
          onCanvas: onCanvas.has(documentId(exploring.kind, exploring.id)),
        },
        outgoing: neighboursOf(out, onCanvas),
        incoming: neighboursOf(back, onCanvas),
      };
    },
    { refreshDeps: [repository, exploring, revision, board.data] },
  );

  /**
   * Takes documents onto the board: the only way in, for the row and the panel
   * alike, is through the board's text.
   *
   * One write for the whole group — a single take and "全部收到" take the same
   * path — so it is one `Cmd+Z` (`ADR-0016`), and the document stays what leaves
   * the application.
   */
  const take = async (candidates: readonly GatherCandidate[]): Promise<void> => {
    const note = data?.note;
    if (note === null || note === undefined || candidates.length === 0) {
      return;
    }
    setGathering(candidates[0]?.key ?? 'group');
    try {
      await noteRepository.save(
        slug,
        insertReferences(
          note.body,
          candidates.map((candidate) => referenceLineFor(candidate)),
          gatherTarget?.insertAt ?? null,
        ),
      );
      board.refresh();
    } finally {
      setGathering(null);
    }
  };

  /**
   * Moves one material's reference line into another section of the board
   * (`ADR-0139`).
   *
   * Filing is where the line is, so re-filing is a move: the same line, put at
   * the end of the section's subtree, removed from where it was — one write, one
   * `Cmd+Z`, and the rest of the document untouched. The **card does not move**:
   * a position is a free arrangement, not a statement about the outline.
   */
  const fileMaterial = async (key: string, anchor: string): Promise<void> => {
    const note = data?.note;
    const material = materials.find((one) => one.key === key);
    if (note === null || note === undefined || material === undefined || material.line === null) {
      return;
    }
    const target = sections.find((section) => section.anchor === anchor);
    await noteRepository.save(
      slug,
      moveReference(note.body, material.line, target?.insertAt ?? null),
    );
    board.refresh();
  };

  /** Names the output this board is for (`ADR-0132`). */
  const nameOutput = async (title: string): Promise<void> => {
    if (title.trim() === '') {
      return;
    }
    await noteRepository.setOutput(slug, title.trim());
    setNaming('');
    setIsNamingOpen(false);
    board.refresh();
  };

  /**
   * Who produces the output, and whether this machine can ask them to
   * (`ADR-0141`).
   *
   * Three different facts, and the row says which one it is: the file names a
   * producer and the plugin is here and switched on; the file names one that is
   * installed but off; the file names one this machine does not have. Only the
   * first can be run — offering a button the second and third cannot honour
   * would be the interface pretending something happened.
   *
   * "We could not read the list" is its own state rather than "没装", for the
   * reason the plugin store exists: a bridge that did not answer is not an empty
   * machine (`ADR-0134` §5).
   */
  const producer = ((): {
    readonly state: 'agent' | 'ready' | 'off' | 'absent' | 'unknown';
    readonly label: string;
    readonly plugin: PluginInfo | null;
  } => {
    if (output === null || output.producer === null) {
      return { state: 'agent', label: 'agent 编排', plugin: null };
    }
    const id = output.producer;
    if (pluginStatus !== 'ready') {
      return { state: 'unknown', label: id, plugin: null };
    }
    const found = plugins.find((candidate) => candidate.id === id) ?? null;
    if (found === null) {
      return { state: 'absent', label: id, plugin: null };
    }
    return {
      state: found.enabled ? 'ready' : 'off',
      label: found.name,
      plugin: found,
    };
  })();

  /**
   * Remembers who produces this board's output (`ADR-0141`).
   *
   * One line in the board's preamble, written through the ordinary
   * {@link NoteRepository.setOutputBy} — so it is a `Cmd+Z` away, it travels
   * with the file, and Emacs can write it.
   */
  const nameProducer = async (id: string): Promise<void> => {
    setProduction(null);
    // The agent pass writes the note; a board that just named a plugin is not
    // asking for it, so an open pass closes.
    setIsComposing(false);
    await noteRepository.setOutputBy(slug, id === '' ? null : id);
    board.refresh();
  };

  /**
   * Asks the named producer to make the output (`ADR-0141`).
   *
   * The plugin is run over **the board**, because the board is what says what
   * the materials are; what it makes is a new file, written by the application
   * on its behalf (`ADR-0140`) — the plugin never touches the workspace itself
   * (`ADR-0036`). The answer is kept here rather than in the corner notice: the
   * user asked from this row, and a run that produces a file has to say which
   * file.
   */
  const runProducer = async (): Promise<void> => {
    if (producer.plugin === null) {
      return;
    }
    setProducing(true);
    try {
      const record = await runPluginNow(
        producer.plugin,
        'manual',
        producer.plugin.permissions.includes('workspace:read')
          ? { path: notePath(slug) }
          : {},
        { store: appPluginStore, outcomes: { ...outcomes, write: writeEntry } },
      );
      setProduction(record);
      board.refresh();
    } finally {
      setProducing(false);
    }
  };

  /**
   * One composition pass over the output (`ADR-0130`, re-aimed by `ADR-0132`).
   *
   * The interaction is the note page's Agent mode, unchanged — ask, look at what
   * would change, take the parts worth taking — and the difference is what the
   * agent is asked: write the output out of the materials on the board. The write
   * goes through the ordinary note save, so one `Cmd+Z` puts the article back
   * (`F-OE-016`), and nothing is written until the user says so (`ADR-0036`).
   */
  const compose = useDocumentEdit({
    title: output?.title ?? slug,
    read: () => data?.outputNote?.body ?? '',
    run: ai.run,
    allowEmptyDocument: true,
    prompt: ({ title, document, instruction }) =>
      composeFromMaterialsPrompt.build({
        title,
        document,
        instruction,
        materials: materials.map((material) => ({
          reference:
            material.kind === 'note'
              ? noteReference(material.id)
              : journalReference(material.id),
          label: material.title,
          text: material.body,
        })),
      }),
    onApply: async (text) => {
      if (output === null) {
        return;
      }
      if (data?.outputNote === null || data?.outputNote === undefined) {
        // The board named an output nobody has written yet: this is the write
        // that creates it, as a draft (`ADR-0027`).
        await noteRepository.create({ title: output.title, body: text });
      } else {
        await noteRepository.save(output.slug, text);
      }
      setIsComposing(false);
      refresh();
    },
  });

  const remember = (key: string, point: CanvasPoint): void => {
    const next = new Map(moved).set(key, point);
    setMoved(next);
    // View state beside the workspace: deleting it loses no knowledge
    // (`ADR-0002`), which is what makes it the right carrier for a position.
    writeLayout(next, zoom);
  };

  /**
   * Writes the layout: where the cards are, and how far the canvas is zoomed.
   *
   * One writer for both, because both are the same kind of fact — view state,
   * beside the workspace, whose loss costs an arrangement and never a sentence
   * (`ADR-0002`, `ADR-0137`).
   *
   * @param positions - The positions this sitting has chosen.
   * @param nextZoom - The scale to write beside them.
   */
  const writeLayout = (positions: ReadonlyMap<string, CanvasPoint>, nextZoom: number): void => {
    const merged = new Map([...(data?.saved.positions ?? new Map()), ...positions]);
    void storage
      .writeText(clusterLayoutPath(slug), serializeClusterLayout({ positions: merged, zoom: nextZoom }))
      .catch(() => undefined);
  };

  /**
   * Remembers a scale the user chose.
   *
   * Debounced, unlike a card's position: a pinch sends dozens of events a
   * second, and writing the file on each one would write a hundred versions of
   * one gesture into a file the user owns — the reason a drag writes once, at
   * the end, applied to a gesture that has no end.
   */
  const rememberZoom = useDebounceFn(
    (nextZoom: number) => {
      writeLayout(moved, nextZoom);
    },
    { wait: 300 },
  ).run;

  const changeZoom = (nextZoom: number): void => {
    setZoomed(nextZoom);
    rememberZoom(nextZoom);
  };

  if (data === null || (data !== undefined && data.note === null)) {
    return (
      <PageShell className="pb-32">
        <PageToolbar>
          <Link to="/notes" aria-label="回到文稿列表" className={PAGE_ICON_ACTION_CLASS}>
            <ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" />
          </Link>
          <PageHeading title="文稿" description="同一篇文稿的正文、引用与画布。" />
        </PageToolbar>
        <PageBody className="pt-5">
          <p className="border-y border-border-toolbar py-4 text-small text-text-secondary">
            找不到这篇文稿「{slug}」。先写下它，再回来整理资料。
          </p>
          <Link to="/notes" className={`${PAGE_ACTION_CLASS} mt-3 w-fit`}>
            回到文稿列表
          </Link>
        </PageBody>
      </PageShell>
    );
  }

  return (
    <DocumentSurface
      className="min-h-full"
      width="wide"
      title={
        <h1 className="truncate font-content-serif text-doc-title font-semibold tracking-[-0.01em]">
          {data?.note?.title ?? slug}
        </h1>
      }
      meta={
        <>
          <span>文稿 · 资料</span>
          <span>
            {materials.length} 件资料
            {usedCount > 0 ? ` · ${String(usedCount)} 件已经写进产出物` : ''}
          </span>
        </>
      }
      actions={
        <>
          <Link to="/notes" aria-label="回到文稿列表" className={PAGE_ICON_ACTION_CLASS}>
            <ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" />
          </Link>
          {output !== null && producer.state === 'agent' && (
            <button
              type="button"
              onClick={() => {
                setIsComposing((open) => !open);
                compose.reset();
              }}
              aria-expanded={isComposing}
              className={PAGE_ACTION_CLASS}
            >
              <Sparkles size={14} strokeWidth={1.6} aria-hidden="true" />
              让 agent 编排一遍
            </button>
          )}
          {output !== null && producer.state === 'ready' && (
            <button
              type="button"
              disabled={producing}
              onClick={() => {
                void runProducer();
              }}
              className={PAGE_ACTION_CLASS}
            >
              <Puzzle size={14} strokeWidth={1.6} aria-hidden="true" />
              {producing ? '正在产…' : `让「${producer.label}」产一遍`}
            </button>
          )}
        </>
      }
      views={<NoteViewSwitch view={view} hrefFor={viewHref} />}
    >

      <div
        data-workbench-controls
        className="border-b border-border-subtle px-[var(--app-page-gutter)] py-2"
      >
        <section
          aria-label="产出物"
          data-workbench-band="output"
          className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1"
        >
          <span className="flex items-center gap-1.5 text-caption font-medium text-text-secondary">
            <FileText size={12} strokeWidth={1.6} aria-hidden="true" />
            产出物
          </span>
          {output === null || isNamingOpen ? (
            <>
              <input
                aria-label="产出物叫什么"
                value={naming}
                onChange={(event) => setNaming(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  if (event.key === 'Enter') {
                    void nameOutput(naming);
                  }
                }}
                placeholder={output?.title ?? '这篇文稿要写出什么？'}
                className="w-56 border-b border-border-toolbar bg-transparent px-1 py-0.5 text-caption text-text-primary outline-none placeholder:text-text-disabled focus:border-brand-primary"
              />
              <button
                type="button"
                onClick={() => {
                  void nameOutput(naming);
                }}
                className="rounded-full bg-panel-strong px-2.5 py-1 text-caption text-text-secondary transition-colors hover:text-text-primary"
              >
                就产出它
              </button>
              {output === null && (
                <span className="text-caption text-text-disabled">
                  写一个名字，它就成为这份工作要去的地方。
                </span>
              )}
            </>
          ) : (
            <>
              <Link
                to={outputHref(output.slug)}
                className="max-w-64 truncate text-caption font-medium text-text-primary hover:underline"
              >
                {output.title}
              </Link>
              {data?.outputNote === null && (
                <span className="text-caption text-text-disabled">还没有写</span>
              )}
              {producer.state !== 'agent' && (
                <span className="rounded-full bg-panel-strong px-2 py-0.5 text-caption text-text-secondary">
                  由「{producer.label}」产出
                  {producer.state === 'off' && ' · 还没启用'}
                  {producer.state === 'absent' && ' · 这台机器上没装'}
                  {producer.state === 'unknown' && ' · 插件清单没读到'}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setNaming(output.title);
                  setIsNamingOpen(true);
                }}
                className="rounded-control px-1.5 py-0.5 text-caption text-text-disabled transition-colors hover:text-text-primary"
              >
                换个名字
              </button>
              <label className="ml-2 text-caption text-text-disabled" htmlFor="output-by">
                谁产它
              </label>
              <select
                id="output-by"
                value={output.producer ?? ''}
                onChange={(event) => {
                  void nameProducer(event.target.value);
                }}
                className="max-w-[14rem] rounded-control bg-panel-strong px-2 py-1 text-caption text-text-primary outline-none"
              >
                <option value="">agent 编排（写成一篇文稿）</option>
                {plugins.map((plugin) => (
                  <option key={plugin.id} value={plugin.id}>
                    {plugin.name}（{plugin.id}）
                  </option>
                ))}
                {(producer.state === 'absent' || producer.state === 'unknown') &&
                  output.producer !== null && (
                    <option value={output.producer}>
                      {output.producer}（{producer.state === 'absent' ? '没装' : '没读到'}）
                    </option>
                  )}
              </select>
            </>
          )}
        </section>

        <section
          aria-label="从名字收料"
          data-workbench-band="gather"
          className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"
        >
          <label className="text-caption font-medium text-text-secondary" htmlFor="gather-name">
            从名字收料
          </label>
          <input
            id="gather-name"
            value={gatherName}
            onChange={(event) => setGatherName(event.target.value)}
            placeholder={slug}
            className="w-40 border-b border-border-toolbar bg-transparent px-1 py-1 text-caption text-text-primary outline-none placeholder:text-text-disabled focus:border-brand-primary"
          />
          {sections.length > 0 && (
            <>
              <label className="text-caption text-text-disabled" htmlFor="gather-target">
                收到
              </label>
              <select
                id="gather-target"
                value={gatherAt}
                onChange={(event) => setGatherAt(event.target.value)}
                className="max-w-[12rem] border-b border-border-toolbar bg-transparent px-1 py-1 text-caption text-text-primary outline-none focus:border-brand-primary"
              >
                <option value="">文末（不指定小节）</option>
                {sections.map((section) => (
                  <option key={section.anchor} value={section.anchor}>
                    {'　'.repeat(Math.max(0, section.level - 1))}
                    {section.title === ''
                      ? `第 ${String(section.line + 1)} 行的一节`
                      : section.title}
                  </option>
                ))}
              </select>
            </>
          )}
          {(data?.candidates.length ?? 0) === 0 ? (
            <p className="text-caption text-text-disabled">
              这个名字下没有还没收进资料的文稿。
            </p>
          ) : (
            <ul className="flex flex-wrap items-center gap-1.5">
              {data?.candidates.map((candidate) => (
                <li key={candidate.key}>
                  <button
                    type="button"
                    disabled={gathering !== null}
                    onClick={() => {
                      void take([candidate]);
                    }}
                    title={`把「${candidate.title}」引用进这篇文稿`}
                    className="rounded-full bg-panel-strong px-2.5 py-1 text-caption text-text-secondary transition-colors hover:bg-panel-surface hover:text-text-primary disabled:opacity-50"
                  >
                    + {candidate.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <span className="text-caption text-text-disabled">
            收下会向{targetLabel}写一条引用，可撤销。
          </span>
        </section>

        {materials.length === 0 && (
          <p className="mt-1.5 text-caption text-text-disabled">
            还没有资料。在这篇文稿里写 <code className="text-text-secondary">[[…]]</code>{' '}
            引用一条随记或另一篇文稿，它会同时出现在引用和画布上。
          </p>
        )}
      </div>

      {production !== null && (
        <div
          aria-label="产出的结果"
          data-workbench-band="production"
          className="flex flex-col gap-0.5 border-b border-border-subtle px-[var(--app-page-gutter)] py-2"
        >
          <p className="flex items-center gap-1.5 text-caption text-text-secondary">
            <Puzzle size={12} strokeWidth={1.6} aria-hidden="true" />
            {production.name}
          </p>
          <PluginRunAnswer run={production} />
        </div>
      )}

      {isComposing && output !== null && (
        <div className="px-[var(--app-page-gutter)] pt-3">
          <DocumentEditPanel
            edit={compose}
            disabled={ai.isRunning}
            title="让 agent 编排一遍"
            hint={`说清这次要什么（例如“写成一篇 800 字的调研报告”），它会用这篇文稿的 ${String(materials.length)} 件资料写「${output.title}」；写完你逐处决定要不要。`}
            onClose={() => {
              setIsComposing(false);
              compose.reset();
            }}
          />
        </div>
      )}

      {view === 'annotations' ? (
        <AnnotationWorkspace
          title={data?.note?.title ?? slug}
          body={data?.note?.body ?? ''}
          materials={materials}
          selected={canvasSelection}
          onSelect={setSelectedKey}
        />
      ) : (
        <section
          aria-label="画布工作区"
          data-workbench-view="canvas"
          className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_var(--app-context-width)]"
        >
          <div className="min-w-0">
            {/*
              How the canvas is read (`ADR-0285`): where the hand put the cards,
              or one column per section of the document with the unfiled
              material last. A way of looking, not a place, so nothing is
              written down and dragging a card takes the arrangement back.
            */}
            <div className="flex items-center justify-end px-2 pb-1">
              <button
                type="button"
                aria-pressed={arrange === 'sections'}
                onClick={() => {
                  setArrange((current) => (current === 'sections' ? 'free' : 'sections'));
                }}
                className={`inline-flex h-7 items-center rounded-full px-3 text-label transition-colors ${
                  arrange === 'sections'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                }`}
              >
                按章节排列
              </button>
            </div>
            <ClusterCanvas
              board={{
                slug,
                title: data?.note?.title ?? slug,
                note: '它的引用就是画布上的资料；被引用的文稿一个字都不用改。',
              }}
              output={
                output === null
                  ? null
                  : {
                      slug: output.slug,
                      title: output.title,
                      note:
                        output.producer === null
                          ? data?.outputNote === null
                            ? '还没有写；让 agent 编排一遍就会建它。'
                            : '由这篇文稿的资料写出来，用到的每条都引用回资料。'
                          : `由「${producer.label}」产出一个文件；这里的文稿还是你自己写。`,
                      missing: data?.outputNote === null,
                    }
              }
              materials={materials}
              edges={data?.edges ?? []}
              positions={arrange === 'sections' ? lanedPositions : positions}
              lanes={
                arrange === 'sections'
                  ? laneGroups.map((lane, column) => ({ title: lane.title, x: laneColumnX(column) }))
                  : undefined
              }
              onMove={(key, point) => {
                /* Moving one card is the hand taking the arrangement back. */
                setArrange('free');
                remember(key, point);
              }}
              zoom={zoom}
              onZoom={changeZoom}
              sections={sections.map((section) => ({
                anchor: section.anchor,
                title: section.title,
              }))}
              onFile={(key, anchor) => {
                void fileMaterial(key, anchor);
              }}
              expanded={expandedCardKey}
              onToggleExpand={expandCard}
              selected={canvasSelection}
              onSelect={setSelectedKey}
            />
          </div>

          {neighbour.data !== null && neighbour.data !== undefined ? (
            <ClusterNeighbourPanel
              embedded
              node={neighbour.data.node}
              outgoing={neighbour.data.outgoing}
              incoming={neighbour.data.incoming}
              target={targetLabel}
              busy={gathering !== null}
              onTake={(candidate) => {
                void take([candidate]);
              }}
              onTakeAll={(candidates) => {
                void take(candidates);
              }}
              onExpand={(candidate) => {
                setExploring({ kind: candidate.kind, id: candidate.id, title: candidate.title });
              }}
              onBack={
                exploring !== null && documentId(exploring.kind, exploring.id) !== boardId
                  ? () => {
                      setExploring({
                        kind: 'note',
                        id: slug,
                        title: data?.note?.title ?? slug,
                      });
                    }
                  : null
              }
              onClose={() => {
                setExploring(null);
              }}
            />
          ) : (
            <MaterialInspector
              subject={inspectedSubject}
              onLocateInAnnotations={showAnnotationsAt}
            />
          )}
        </section>
      )}
    </DocumentSurface>
  );
};

export default ClusterBoardPage;
