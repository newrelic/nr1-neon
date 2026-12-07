import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import PropTypes from 'prop-types';

import { EmptyState, PlatformStateContext, Toast, useNerdletState } from 'nr1';

import { BoardView, LastUpdated } from '../../src/components';
import {
  useBoardChrome,
  useBoardData,
  useBoardNavigation,
  useEntityTags,
  useTeamEntities,
  useWorkloadTags,
} from '../../src/hooks';
import BoardNotFound from './board-not-found';
import { MAX_HERO_KPIS } from '../../src/constants';
import { RefreshContext } from '../../src/contexts';
import { buildBoardDoc, historyPeriod, refreshInterval } from '../../src/utils';

// Single board experience: wires the data, navigation (with URL sync) and
// chrome hooks together, owns the board-doc write actions and the
// Settings/Workloads modal open-state, and renders the presentational BoardView.
const Board = ({
  boardId,
  onBack,
  onDeleteBoard,
  defaultBoardId = null,
  defaultBoardTitle = null,
  onSetDefaultBoard,
  issuesRowStyle = 'default',
  onSetIssuesRowStyle,
  entitySort,
  onSetEntitySort,
}) => {
  const { accountId } = useContext(PlatformStateContext);
  const [urlState, setUrlState] = useNerdletState();

  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isWorkloadsModalOpen, setIsWorkloadsModalOpen] = useState(false);
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const openSettingsModal = useCallback(() => setIsSettingsModalOpen(true), []);
  const openJsonModal = useCallback(() => setIsJsonModalOpen(true), []);
  const openWorkloadsModal = useCallback(
    () => setIsWorkloadsModalOpen(true),
    []
  );
  const [editingCardGuid, setEditingCardGuid] = useState(null);

  const {
    docLoading,
    docError,
    docData,
    boardMissing,
    data,
    dataLoading,
    dataError,
    refreshData,
    refreshKey,
    refreshing,
    lastUpdatedAt,
    autoRefreshMinutes,
    issuesData,
    issuesLoading,
    issuesError,
    workloadGuids,
    rootGrid,
    writeBoard,
    replaceBoard,
  } = useBoardData(boardId, accountId, {
    // Hold auto-refresh while a settings modal is being edited.
    paused: isSettingsModalOpen || isWorkloadsModalOpen || !!editingCardGuid,
  });

  const nav = useBoardNavigation({
    rootGrid,
    data,
    issuesData,
    urlState,
    setUrlState,
    refreshKey,
  });

  // Fetch the `team` ownership tag for whichever workloads are currently shown
  // in the grid, so their cards can surface an owning-team badge.
  const workloadGuidsInView = useMemo(
    () => (nav.gridData || []).map((w) => w?.guid).filter(Boolean),
    [nav.gridData]
  );
  const { data: tagsByGuid } = useWorkloadTags(workloadGuidsInView);

  // The entities that generate an open issues modal's issues are usually deep
  // descendants that aren't hydrated, so their tags aren't otherwise in scope.
  // Fetch tags for the union of every issue's `entityGuids` so each IssueRow
  // can show its owning-team pill.
  const issueEntityGuids = useMemo(() => {
    const guids = new Set();
    const issues = [
      ...(nav.issuesWorkload?.issues || []),
      ...(nav.issuesEntity?.issues || []),
    ];
    issues.forEach((issue) =>
      (issue?.entityGuids || []).filter(Boolean).forEach((g) => guids.add(g))
    );
    return [...guids];
  }, [nav.issuesWorkload, nav.issuesEntity]);
  const { data: issueEntityTagsByGuid } = useEntityTags(issueEntityGuids);

  // NR's Entity Ownership discovery stamps the owning Team entity's guid onto
  // each entity as an `nr.teamGuid` tag (multi-valued). Collect those guids —
  // from the workloads in view, the hydrated child entities, and the entities
  // behind the open issues modal — and hydrate them into real Team entities so
  // the badge can show the team name and link through to the entity.
  const teamGuids = useMemo(() => {
    const guids = new Set();
    const collect = (tags) =>
      (tags || [])
        .find((t) => t?.key === 'nr.teamGuid')
        ?.values?.filter(Boolean)
        .forEach((g) => guids.add(g));
    Object.values(tagsByGuid || {}).forEach(collect);
    (nav.hydratedEntities || []).forEach((e) => collect(e?.tags));
    Object.values(issueEntityTagsByGuid || {}).forEach(collect);
    return [...guids];
  }, [tagsByGuid, nav.hydratedEntities, issueEntityTagsByGuid]);
  const { data: teamEntitiesByGuid } = useTeamEntities(teamGuids);

  // Per-card KPI editing. KPI definitions are stored normalized on the board doc
  // (`kpis` keyed by id) and referenced per card by `cardKpis` (workload guid ->
  // ordered ids), so a definition can be shared across cards. Resolve that back
  // into a guid -> [def,...] map for rendering.
  const kpisByGuid = useMemo(() => {
    const defs = docData?.kpis || {};
    const byCard = docData?.cardKpis || {};
    const out = {};
    Object.entries(byCard).forEach(([guid, ids]) => {
      out[guid] = (ids || []).map((id) => defs[id]).filter(Boolean);
    });
    return out;
  }, [docData]);

  // Per-card hero KPIs (workload guid -> [kpiId]), featured as big numbers.
  // Boards saved before multiple heroes store a single id; read it as a list.
  const kpiHeroByGuid = useMemo(() => {
    const out = {};
    Object.entries(docData?.cardHeroKpis || {}).forEach(([guid, ids]) => {
      out[guid] = Array.isArray(ids) ? ids : [ids].filter(Boolean);
    });
    return out;
  }, [docData]);

  // Per-card pinned KPIs (workload guid -> [kpiId]); pinned KPIs stay visible
  // even when a card is collapsed.
  const kpiPinnedByGuid = useMemo(
    () => docData?.cardPinnedKpis || {},
    [docData]
  );

  // Per-card descriptions (workload guid -> text), shown under the card's name.
  const descriptionByGuid = useMemo(
    () => docData?.cardDescriptions || {},
    [docData]
  );

  // Board-level "Expand all" / "Collapse all". `expandToken` is bumped on each
  // action to broadcast the new target state to every card without clobbering
  // per-card toggles in between.
  const [allExpanded, setAllExpanded] = useState(false);
  const [expandToken, setExpandToken] = useState(0);
  const toggleExpandAll = useCallback(() => {
    setAllExpanded((prev) => !prev);
    setExpandToken((t) => t + 1);
  }, []);

  const openCardSettings = useCallback(
    (workload) => setEditingCardGuid(workload?.guid || null),
    []
  );
  const setCardSettingsOpen = useCallback((open) => {
    if (!open) setEditingCardGuid(null);
  }, []);

  const editingCardName = useMemo(() => {
    if (!editingCardGuid) return '';
    const match = (nav.gridData || []).find((w) => w?.guid === editingCardGuid);
    return match?.name || '';
  }, [editingCardGuid, nav.gridData]);

  // Persist the card's description and its working KPI list (ordered) plus
  // hero and pinned selections: upsert its defs into the shared `kpis` map, set
  // this card's ordered id list / hero / pinned ids, then prune anything the
  // card no longer references.
  const saveCardSettings = useCallback(
    async ({
      description = '',
      kpis: workingKpis = [],
      heroIds = [],
      pinnedIds = [],
    } = {}) => {
      const guid = editingCardGuid;
      if (!guid) return {};

      const nextCardDescriptions = { ...(docData?.cardDescriptions || {}) };
      if (description) nextCardDescriptions[guid] = description;
      else delete nextCardDescriptions[guid];

      const nextDefs = { ...(docData?.kpis || {}) };
      workingKpis.forEach((k) => {
        nextDefs[k.id] = {
          id: k.id,
          label: k.label,
          accountId: k.accountId,
          query: k.query,
          ...(k.unit ? { unit: k.unit } : {}),
          ...(k.thresholds ? { thresholds: k.thresholds } : {}),
        };
      });

      const onCard = new Set(workingKpis.map((k) => k.id));
      const nextCardKpis = { ...(docData?.cardKpis || {}) };
      const nextCardHeroKpis = { ...(docData?.cardHeroKpis || {}) };
      const nextCardPinnedKpis = { ...(docData?.cardPinnedKpis || {}) };
      // Heroes are stored in KPI-list order, capped at MAX_HERO_KPIS.
      const heroSet = new Set(heroIds || []);
      const heroesOnCard = workingKpis
        .map((k) => k.id)
        .filter((id) => heroSet.has(id))
        .slice(0, MAX_HERO_KPIS);
      const pinnedOnCard = (pinnedIds || []).filter((id) => onCard.has(id));
      if (workingKpis.length > 0) {
        nextCardKpis[guid] = workingKpis.map((k) => k.id);
        if (heroesOnCard.length > 0) nextCardHeroKpis[guid] = heroesOnCard;
        else delete nextCardHeroKpis[guid];
        if (pinnedOnCard.length > 0) nextCardPinnedKpis[guid] = pinnedOnCard;
        else delete nextCardPinnedKpis[guid];
      } else {
        // No KPIs left on the card — drop its ordering, hero and pins entirely.
        delete nextCardKpis[guid];
        delete nextCardHeroKpis[guid];
        delete nextCardPinnedKpis[guid];
      }

      const referenced = new Set();
      Object.values(nextCardKpis).forEach((ids) =>
        (ids || []).forEach((id) => referenced.add(id))
      );
      Object.keys(nextDefs).forEach((id) => {
        if (!referenced.has(id)) delete nextDefs[id];
      });

      const { error } = await writeBoard({
        cardDescriptions: nextCardDescriptions,
        kpis: nextDefs,
        cardKpis: nextCardKpis,
        cardHeroKpis: nextCardHeroKpis,
        cardPinnedKpis: nextCardPinnedKpis,
      });
      if (error) console.error('Unable to save card settings', error);
      return { error };
    },
    [editingCardGuid, docData, writeBoard]
  );

  useBoardChrome({
    boardMissing,
    docLoading,
    title: docData?.title,
    onRefresh: refreshData,
    onOpenWorkloads: openWorkloadsModal,
    onOpenSettings: openSettingsModal,
    onOpenJson: openJsonModal,
    allExpanded,
    onToggleExpandAll: toggleExpandAll,
  });

  useEffect(() => {
    if (docError) console.log('Error fetching board', docError);
    if (dataError) console.log('Error fetching statuses', dataError);
    if (issuesError) console.log('Error fetching issues', issuesError);
  }, [docError, dataError, issuesError]);

  const saveWorkloads = useCallback(
    async ({ workloads }) => {
      const { error } = await writeBoard({
        start: workloads?.map(({ accountId, guid, name }) => ({
          accountId,
          guid,
          name,
        })),
      });
      if (error) console.error('Unable to save workloads', error);
      return { error };
    },
    [writeBoard]
  );

  const saveBoardMeta = useCallback(
    async ({
      title,
      description,
      hideUnacknowledged,
      showStatusHistory,
      statusHistoryHours,
      autoRefreshMinutes: nextAutoRefreshMinutes,
    }) => {
      const { error } = await writeBoard({
        title,
        description,
        hideUnacknowledged: !!hideUnacknowledged,
        showStatusHistory: !!showStatusHistory,
        statusHistoryHours: historyPeriod(statusHistoryHours).hours,
        autoRefreshMinutes: refreshInterval(nextAutoRefreshMinutes).minutes,
      });
      if (error) console.error('Unable to save settings', error);
      return { error };
    },
    [writeBoard]
  );

  // Replace the board with imported content, keeping its identity and creator.
  // The previous document is held for the toast's Undo, which writes it back.
  const replaceBoardContent = useCallback(
    async (content) => {
      const previous = { ...(docData || {}), id: boardId };
      const { error } = await replaceBoard(
        buildBoardDoc(content, {
          id: boardId,
          createdBy: previous.createdBy,
          createdAt: previous.createdAt,
        })
      );
      if (error) {
        console.error('Unable to replace board', error);
        return { error };
      }
      Toast.showToast({
        title: 'Board replaced',
        description: `"${content.title || 'Untitled board'}" was imported.`,
        actions: [
          {
            label: 'Undo',
            onClick: async () => {
              const { error: undoError } = await replaceBoard(previous);
              Toast.showToast(
                undoError
                  ? {
                      title: 'Couldn’t undo',
                      description: undoError.message || 'Please try again.',
                      type: Toast.TYPE.CRITICAL,
                    }
                  : { title: 'Board restored', type: Toast.TYPE.NORMAL }
              );
            },
          },
        ],
        type: Toast.TYPE.NORMAL,
      });
      return {};
    },
    [boardId, docData, replaceBoard]
  );

  // Deletion is owned by the parent (NexusNerdlet): it redirects to the listing
  // immediately, soft-deletes the board, and shows an undoable toast. We just
  // hand over the current board document so it can be archived/restored.
  const deleteBoard = useCallback(
    () => onDeleteBoard?.({ ...(docData || {}), id: boardId }),
    [onDeleteBoard, docData, boardId]
  );

  const isDefaultBoard = defaultBoardId === boardId;
  const handleSetDefault = useCallback(
    (makeDefault) => onSetDefaultBoard?.(makeDefault ? boardId : null),
    [boardId, onSetDefaultBoard]
  );

  // The issues row style is a per-user pref (like the default board), not scoped
  // to a board — it applies to every card the user views.
  const issuesVariant = issuesRowStyle === 'solid' ? 'solid' : undefined;

  // Show the loading state until the board is genuinely ready: the doc is
  // loading, data is loading, or the board has workloads whose grid hasn't been
  // built yet. That last case covers the render between `data` resolving and the
  // rebuild effect running, which would otherwise flash the empty-grid state.
  // After a refresh the grid from the previous data is still up for that
  // render, so keep showing it instead of unmounting the board.
  const showingGrid =
    nav.gridData.length > 0 ||
    nav.entities.length > 0 ||
    nav.navigationStack.length > 0;
  const preparingContent =
    !boardMissing &&
    (dataLoading ||
      (workloadGuids.length > 0 && !nav.gridSynced && !showingGrid));

  if (docLoading || preparingContent)
    return (
      <EmptyState
        fullHeight
        fullWidth
        title="Setting up..."
        type={EmptyState.TYPE.LOADING}
      />
    );

  if (boardMissing) return <BoardNotFound onBack={onBack} />;

  // The board has workloads but none of them could be loaded — say so, rather
  // than falling through to the "no workloads yet" empty state.
  const loadFailedState =
    workloadGuids.length > 0 && rootGrid.length === 0
      ? {
          type: EmptyState.TYPE.ERROR,
          illustrationType: undefined,
          title: "Couldn't load workloads",
          description: dataError
            ? `NerdGraph returned an error: ${dataError.message || dataError}`
            : "None of this board's workloads were returned. They may have been deleted, or you may not have access to their accounts.",
          action: dataError
            ? { label: 'Retry', onClick: refreshData }
            : { label: 'Workloads', onClick: openWorkloadsModal },
        }
      : null;

  return (
    <RefreshContext.Provider value={refreshKey}>
      <BoardView
        navigationStack={nav.navigationStack}
        gridData={nav.gridData}
        tagsByGuid={tagsByGuid}
        teamEntitiesByGuid={teamEntitiesByGuid}
        issueEntityTagsByGuid={issueEntityTagsByGuid}
        kpisByGuid={kpisByGuid}
        kpiHeroByGuid={kpiHeroByGuid}
        kpiPinnedByGuid={kpiPinnedByGuid}
        descriptionByGuid={descriptionByGuid}
        allExpanded={allExpanded}
        expandToken={expandToken}
        onTeamClick={nav.openEntityInNewTab}
        onEditCard={openCardSettings}
        entities={nav.entities}
        hydratedEntities={nav.hydratedEntities}
        entitiesHydrating={nav.entitiesHydrating}
        entitySort={entitySort}
        onEntitySortChange={onSetEntitySort}
        activeTab={nav.activeTab}
        dataLoading={dataLoading}
        issuesLoading={issuesLoading}
        hideUnacknowledged={!!docData?.hideUnacknowledged}
        showStatusHistory={!!docData?.showStatusHistory}
        statusHistoryHours={historyPeriod(docData?.statusHistoryHours).hours}
        issuesVariant={issuesVariant}
        onCardClick={nav.onCardClick}
        onIssuesClick={nav.onIssuesClick}
        onChipClick={nav.onChipClick}
        onHomeClick={nav.onHomeClick}
        onEntityClick={nav.onEntityClick}
        onTabChange={nav.onTabChange}
        onOpenWorkloads={openWorkloadsModal}
        emptyState={loadFailedState}
        issuesWorkload={nav.issuesWorkload}
        entityNameByGuid={nav.entityNameByGuid}
        workloadAncestorNames={nav.workloadAncestorNames}
        onCloseWorkloadIssues={nav.closeWorkloadIssues}
        issuesEntity={nav.issuesEntity}
        onCloseEntityIssues={nav.closeEntityIssues}
        onOpenEntity={nav.openEntityInNewTab}
        settingsModal={{
          onSave: saveBoardMeta,
          onDelete: deleteBoard,
          onSetDefault: handleSetDefault,
          onSetIssuesStyle: onSetIssuesRowStyle,
          isOpen: isSettingsModalOpen,
          setIsOpen: setIsSettingsModalOpen,
          savedTitle: docData?.title ?? '',
          savedDescription: docData?.description ?? '',
          savedHideUnacknowledged: !!docData?.hideUnacknowledged,
          savedShowStatusHistory: !!docData?.showStatusHistory,
          savedStatusHistoryHours: historyPeriod(docData?.statusHistoryHours)
            .hours,
          savedAutoRefreshMinutes: autoRefreshMinutes,
          savedIsDefault: isDefaultBoard,
          savedIssuesStyle: issuesRowStyle,
          otherDefaultBoardTitle: isDefaultBoard ? null : defaultBoardTitle,
        }}
        jsonModal={{
          isOpen: isJsonModalOpen,
          setIsOpen: setIsJsonModalOpen,
          board: docData,
          onReplace: replaceBoardContent,
        }}
        workloadsModal={{
          onSave: saveWorkloads,
          isOpen: isWorkloadsModalOpen,
          setIsOpen: setIsWorkloadsModalOpen,
          savedWorkloads: docData?.start ?? [],
        }}
        cardSettingsModal={{
          onSave: saveCardSettings,
          isOpen: !!editingCardGuid,
          setIsOpen: setCardSettingsOpen,
          workloadName: editingCardName,
          savedDescription: editingCardGuid
            ? descriptionByGuid[editingCardGuid] ?? ''
            : '',
          savedKpis: editingCardGuid ? kpisByGuid[editingCardGuid] ?? [] : [],
          savedHeroIds: editingCardGuid
            ? kpiHeroByGuid[editingCardGuid]
            : undefined,
          savedPinnedIds: editingCardGuid
            ? kpiPinnedByGuid[editingCardGuid]
            : undefined,
          defaultAccountId: accountId,
        }}
      />
      {workloadGuids.length > 0 && (
        <LastUpdated
          updatedAt={lastUpdatedAt}
          refreshing={refreshing}
          autoRefreshMinutes={autoRefreshMinutes}
        />
      )}
    </RefreshContext.Provider>
  );
};

Board.propTypes = {
  boardId: PropTypes.string,
  onBack: PropTypes.func,
  onDeleteBoard: PropTypes.func,
  defaultBoardId: PropTypes.string,
  defaultBoardTitle: PropTypes.string,
  onSetDefaultBoard: PropTypes.func,
  issuesRowStyle: PropTypes.oneOf(['default', 'solid']),
  onSetIssuesRowStyle: PropTypes.func,
  entitySort: PropTypes.string,
  onSetEntitySort: PropTypes.func,
};

export default Board;
