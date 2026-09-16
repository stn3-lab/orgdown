export { buildBacklinkIndex, type BacklinkIndex, type IndexedLinks } from './backlinks.ts';

export {
  buildTaskList,
  type IndexedTask,
  type TaskList,
  type TaskListEntry,
  type TaskSource,
} from './tasks.ts';

export {
  buildTagIndex,
  buildTagTree,
  type IndexedTag,
  type TagNode,
  type TagIndex,
  type TagSource,
  type TagSummary,
} from './tags.ts';

export {
  findNeighbourhood,
  type Neighbour,
  type NeighbourhoodDocument,
  type NeighbourhoodOptions,
} from './neighbourhood.ts';

export {
  findRelated,
  type FindRelatedOptions,
  type RelatedCandidate,
  type RelatedEntry,
} from './related.ts';

export {
  DEFAULT_SEARCH_LIMIT,
  MAX_SNIPPET_LENGTH,
  searchDocuments,
  type DocumentMatch,
  type SearchableDocument,
} from './search.ts';

export { findFolded, foldForMatch, type FoldedHit } from './fold.ts';

export {
  agentView,
  type AgentCandidateDocument,
  type AgentViewOptions,
} from './agent-view.ts';

export {
  clusterBelonging,
  clusterNoteName,
  parseQuery,
  queryDocuments,
  type ClusterBelonging,
  type ParsedQuery,
  type QueryDocument,
  type QueryField,
  type QueryFilter,
  type QueryOptions,
  type QueryTask,
} from './query.ts';

export {
  FIELD_VALUES,
  QUERY_FIELDS,
} from './query.ts';

export {
  queryTokenAt,
  suggestQuery,
  type QuerySuggestion,
  type SuggestionContext,
} from './suggest.ts';
