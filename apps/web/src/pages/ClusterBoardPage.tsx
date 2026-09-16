import { useMemo, useState } from 'react';
import { useDebounceFn, useRequest } from 'ahooks';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, NotebookPen, Puzzle, Sparkles } from 'lucide-react';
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
import { clusterEdges } from '@/features/clusters/model/cluster-edges';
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
  placeNodes,
  serializeClusterLayout,
  type CanvasPoint,
} from '@/features/clusters/model/cluster-layout';
import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import { previewOf } from '@/shared/lib/text/preview';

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
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-small text-text-secondary">
          找不到这篇笔记「{slug}」。工作台是围绕一篇笔记的，先写下它，再回来。
        </p>
        <Link to="/notes" className="mt-3 inline-block text-small text-brand-primary hover:underline">
          回到笔记列表
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-border-subtle pb-3">
        <div className="min-w-0">
          <p className="text-label text-text-secondary">工作台</p>
          <h1 className="mt-0.5 truncate text-h2-d font-semibold tracking-tight">
            {data?.note?.title ?? slug}
          </h1>
          <p className="mt-1 text-small text-text-disabled">
            {materials.length} 件物料
            {usedCount > 0 ? ` · ${String(usedCount)} 件已经写进产出物` : ''}
            {' · 物料是这张工作台自己引用到的，别的笔记不用改一个字'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {output !== null && producer.state === 'agent' && (
            <button
              type="button"
              onClick={() => {
                setIsComposing((open) => !open);
                compose.reset();
              }}
              aria-expanded={isComposing}
              className="flex items-center gap-1.5 rounded-full bg-brand-primary px-3 py-1.5 text-small font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
              让 agent 编排一遍
            </button>
          )}
          {/*
            A board that names a plugin gets that plugin's button instead, and a
            board whose producer this machine cannot run gets no button at all:
            the row below says why (`ADR-0141`). Falling back to the agent pass
            would quietly make something other than what the file says.
          */}
          {output !== null && producer.state === 'ready' && (
            <button
              type="button"
              disabled={producing}
              onClick={() => {
                void runProducer();
              }}
              className="flex items-center gap-1.5 rounded-full bg-brand-primary px-3 py-1.5 text-small font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Puzzle size={14} strokeWidth={1.75} aria-hidden="true" />
              {producing ? '正在产…' : `让「${producer.label}」产一遍`}
            </button>
          )}
          <Link
            to={`/notes/${encodeURIComponent(slug)}`}
            className="flex items-center gap-1.5 rounded-full border border-border-default px-3 py-1.5 text-small text-text-primary transition-colors hover:bg-bg-ui"
          >
            <NotebookPen size={14} strokeWidth={1.75} aria-hidden="true" />
            打开这张工作台
          </Link>
          <Link
            to="/notes"
            aria-label="回到笔记列表"
            className="rounded-full p-2 text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
          >
            <ArrowLeft size={16} />
          </Link>
        </div>
      </header>

      {/*
        The output (`ADR-0132`): the thing this workbench is for, named in the
        board's own preamble. A board that names none is a state, not an error —
        it is a workbench for thinking — and naming one is one line.
      */}
      <section aria-label="产出物" className="mt-3 flex flex-wrap items-center gap-2 rounded-card bg-bg-ui px-3 py-2">
        <span className="flex items-center gap-1.5 text-label text-text-secondary">
          <FileText size={13} strokeWidth={1.75} aria-hidden="true" />
          产出物
        </span>
        {output === null || isNamingOpen ? (
          <>
            <input
              aria-label="产出物叫什么"
              value={naming}
              onChange={(event) => setNaming(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void nameOutput(naming);
                }
              }}
              placeholder={output?.title ?? '这张工作台要写出什么？'}
              className="w-56 rounded-control bg-bg-subtle px-2 py-1 text-small text-text-primary outline-none placeholder:text-text-disabled"
            />
            <button
              type="button"
              onClick={() => {
                void nameOutput(naming);
              }}
              className="rounded-full bg-bg-subtle px-2.5 py-1 text-label text-text-secondary transition-colors hover:text-text-primary"
            >
              就产出它
            </button>
            {output === null && (
              <span className="text-label text-text-disabled">
                写一个名字，它就写在这张工作台的 <code>#+OUTPUT:</code> 里
              </span>
            )}
          </>
        ) : (
          <>
            <Link
              to={outputHref(output.slug)}
              className="truncate text-small font-medium text-text-primary hover:underline"
            >
              {output.title}
            </Link>
            {data?.outputNote === null && (
              <span className="text-label text-text-disabled">还没有写</span>
            )}
            {/*
              Who produces it (`ADR-0141`). The three states are said out loud
              rather than collapsed into "有插件" / "没插件": a producer that is
              installed but switched off is not the same as one this machine does
              not have, and a list that could not be read is neither.
            */}
            {producer.state !== 'agent' && (
              <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-label text-text-secondary">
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
              className="rounded-control px-1.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary"
            >
              换个名字
            </button>
            {/*
              Who produces it is a select, like where a gathered reference is
              written (`ADR-0131`): both are one choice out of a list the file
              already defines, and a select says what the current answer is
              without the user opening anything. `agent 编排` is the empty
              option because it is what the *absence* of the line means.
            */}
            <label className="text-label text-text-secondary" htmlFor="output-by">
              谁产它
            </label>
            <select
              id="output-by"
              value={output.producer ?? ''}
              onChange={(event) => {
                void nameProducer(event.target.value);
              }}
              className="max-w-[14rem] rounded-control bg-bg-subtle px-2 py-1 text-small text-text-primary outline-none"
            >
              <option value="">agent 编排（写成一篇笔记）</option>
              {plugins.map((plugin) => (
                <option key={plugin.id} value={plugin.id}>
                  {plugin.name}（{plugin.id}）
                </option>
              ))}
              {/*
                A producer the file names that this machine cannot resolve stays
                listed — whether it is not installed or the list could not be
                read — so the select never shows another option as if it were the
                answer, and choosing something else is how it changes.
              */}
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

      {/*
        What the producer answered (`ADR-0141`). The run was asked for from this
        row, and a run that may have created a file owes the user the path — for
        the same reason the corner notice exists for a command (`ADR-0134`).
      */}
      {production !== null && (
        <div aria-label="产出的结果" className="mt-1 flex flex-col gap-0.5 px-1">
          <p className="flex items-center gap-1.5 text-label text-text-secondary">
            <Puzzle size={12} strokeWidth={1.75} aria-hidden="true" />
            {production.name}
          </p>
          <PluginRunAnswer run={production} />
        </div>
      )}

      {/*
        The gathering row (`ADR-0126` + `ADR-0132`): a name finds candidates, and
        taking one **writes a reference into the board** — there is no way onto
        the canvas that the board does not say.
      */}
      <section aria-label="从名字收料" className="mt-3 rounded-card bg-bg-ui px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-label text-text-secondary" htmlFor="gather-name">
            从名字收料
          </label>
          <input
            id="gather-name"
            value={gatherName}
            onChange={(event) => setGatherName(event.target.value)}
            placeholder={slug}
            className="w-40 rounded-control bg-bg-subtle px-2 py-1 text-small text-text-primary outline-none placeholder:text-text-disabled"
          />
          {/*
            Where the reference is written (`ADR-0131`). A select rather than a
            row of chips, for the reason the settings dialog gives for its own
            selects: every section of the board is a real answer, and a control
            that offered the first few would be the product deciding which parts
            of somebody's outline matter.
          */}
          {sections.length > 0 && (
            <>
              <label className="text-label text-text-secondary" htmlFor="gather-target">
                收到
              </label>
              <select
                id="gather-target"
                value={gatherAt}
                onChange={(event) => setGatherAt(event.target.value)}
                className="max-w-[12rem] rounded-control bg-bg-subtle px-2 py-1 text-small text-text-primary outline-none"
              >
                <option value="">文末（不指定小节）</option>
                {sections.map((section) => (
                  <option key={section.anchor} value={section.anchor}>
                    {'　'.repeat(Math.max(0, section.level - 1))}
                    {section.title === '' ? `第 ${String(section.line + 1)} 行的一节` : section.title}
                  </option>
                ))}
              </select>
            </>
          )}
          {data !== undefined && data !== null && data.candidates.length === 0 ? (
            <p className="text-label text-text-disabled">
              这个名字下没有还没在工作台上的东西。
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
                    title={`把「${candidate.title}」引用进这张工作台`}
                    className="rounded-full bg-bg-subtle px-2.5 py-1 text-label text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
                  >
                    + {candidate.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-1 text-label text-text-disabled">
          收下的动作是
          <strong className="font-medium">往这张工作台{targetLabel}记一条引用</strong>
          （可 <code>Cmd+Z</code> 撤销）——画布因此永远与工作台一致，而"用了哪条"由产出物自己说。
        </p>
      </section>

      {materials.length === 0 && (
        <p className="mt-3 rounded-card bg-bg-ui px-3 py-2 text-small text-text-secondary">
          还没有物料。在<strong className="font-medium">这张工作台</strong>的正文里写{' '}
          <code className="text-text-primary">[[</code> 引用一条记录或一篇笔记，它就会出现在这里；
          被引用的那篇笔记一个字都不会被改。
        </p>
      )}

      {isComposing && output !== null && (
        <DocumentEditPanel
          edit={compose}
          disabled={ai.isRunning}
          title="让 agent 编排一遍"
          hint={`说清这次要什么（例如“写成一篇 800 字的调研报告”），它会用台面上的 ${String(materials.length)} 件物料写「${output.title}」；写完你逐处决定要不要。`}
          onClose={() => {
            setIsComposing(false);
            compose.reset();
          }}
        />
      )}

      <div className="mt-4 flex flex-col lg:flex-row lg:items-stretch lg:gap-3">
        <div className="min-w-0 flex-1">
          {data?.note != null && (
            <ClusterCanvas
              board={{
                slug,
                title: data.note.title,
                note: '它的引用就是台面上的物料；被引用的笔记一个字都不用改。',
              }}
              output={
                output === null
                  ? null
                  : {
                      slug: output.slug,
                      title: output.title,
                      /*
                       * The card says who makes it (`ADR-0141`): a board whose
                       * output a plugin produces is a different arrangement from
                       * one an agent writes, and the card is where somebody
                       * looking at the canvas reads that.
                       */
                      note:
                        output.producer === null
                          ? data.outputNote === null
                            ? '还没有写；让 agent 编排一遍就会建它。'
                            : '由台面上的物料写出来，用到的每条都引用回物料。'
                          : `由「${producer.label}」产出一个文件；这里的笔记还是你自己写。`,
                      missing: data.outputNote === null,
                    }
              }
              materials={materials}
              edges={data?.edges ?? []}
              positions={positions}
              onMove={remember}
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
            />
          )}
        </div>

        {neighbour.data !== null && neighbour.data !== undefined && (
          <ClusterNeighbourPanel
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
              /* Following a link is not taking it: the board is untouched. */
              setExploring({ kind: candidate.kind, id: candidate.id, title: candidate.title });
            }}
            onBack={
              exploring !== null && documentId(exploring.kind, exploring.id) !== boardId
                ? () => {
                    setExploring({ kind: 'note', id: slug, title: data?.note?.title ?? slug });
                  }
                : null
            }
            onClose={() => {
              setExploring(null);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default ClusterBoardPage;
