import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';

import {
  Button,
  Icon,
  Popover,
  PopoverBody,
  PopoverTrigger,
  Spinner,
} from 'nr1';

import IssuesButton from '../issues-button';
import LiveKpiRow from '../live-kpi-row';
import HeroKpis from '../hero-kpis';
import KpiSeverityProbe from './kpi-severity-probe';
import StatusHistory from '../status-history';
import TeamBadges from '../team-badges';
import { MAX_HERO_KPIS, WORKLOAD_STATUSES } from '../../constants';

const WorkloadCard = ({
  guid,
  accountId,
  name,
  description,
  status = WORKLOAD_STATUSES.UNKNOWN,
  entityCount,
  issuesCount = 0,
  unacknowledgedCount = 0,
  hideUnacknowledged = false,
  showStatusHistory = false,
  statusHistoryHours,
  issuesLoading,
  issuesVariant,
  kpis,
  heroKpiIds,
  pinnedKpiIds,
  allExpanded = false,
  expandToken = 0,
  tags,
  teamEntitiesByGuid = {},
  isUnclickable = false,
  minimized = false,
  onClick,
  onIssuesClick,
  onTeamClick,
  onEdit,
}) => {
  const isStatusKnown = !!status && status !== WORKLOAD_STATUSES.UNKNOWN;
  // Card is "no data" if it can't be drilled into AND we don't have a status
  // for it either. With known status, we still mute the card but keep the
  // real status badge so users see useful info.
  const showNoDataBadge = isUnclickable && !isStatusKnown;
  // Collapsed hides every non-pinned KPI row; the hero and pinned KPIs always
  // show. Cards start collapsed and are toggled from the floating bottom bar.
  const [collapsed, setCollapsed] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const hasKpis = useMemo(() => Array.isArray(kpis) && kpis.length > 0, [kpis]);

  // Board-level "Expand all" / "Collapse all" broadcasts via a bumped token; the
  // guard keeps the initial mount on the collapsed default.
  useEffect(() => {
    if (expandToken > 0) setCollapsed(!allExpanded);
  }, [expandToken, allExpanded]);

  // A KPI shows when expanded, or when collapsed only if it's pinned. Heroes
  // (up to three) are featured as big numbers on top, in KPI-list order, and
  // excluded from the rows, but they follow the same collapse/pin rule.
  const pinnedSet = useMemo(() => new Set(pinnedKpiIds || []), [pinnedKpiIds]);
  const isVisible = (k) => !collapsed || pinnedSet.has(k.id);
  const heroKpis = useMemo(() => {
    const heroSet = new Set(heroKpiIds || []);
    return (kpis || [])
      .filter((k) => heroSet.has(k.id))
      .slice(0, MAX_HERO_KPIS);
  }, [kpis, heroKpiIds]);
  const rowKpis = useMemo(
    () => (kpis || []).filter((k) => !heroKpis.includes(k)),
    [kpis, heroKpis]
  );
  const visibleHeroes = heroKpis.filter(isVisible);
  const visibleRows = rowKpis.filter(isVisible);
  // KPIs hidden by collapse still run (via probes) so a threshold breach on one
  // surfaces as a count badge on the Expand pill.
  const hiddenKpis = (kpis || []).filter((k) => !isVisible(k));
  const [hiddenSeverities, setHiddenSeverities] = useState({});
  const reportSeverity = useCallback((key, severity) => {
    setHiddenSeverities((prev) => {
      if ((prev[key] ?? null) === severity) return prev;
      const next = { ...prev };
      if (severity) next[key] = severity;
      else delete next[key];
      return next;
    });
  }, []);
  const hiddenBreaches = hiddenKpis
    .map((k) => hiddenSeverities[k.id ?? k.label])
    .filter(Boolean);
  const hiddenBreachSeverity = hiddenBreaches.includes('critical')
    ? 'critical'
    : hiddenBreaches.length > 0
    ? 'warning'
    : null;
  // Collapse is meaningful only when something isn't pinned (so it can hide).
  const hasCollapsible = useMemo(
    () => (kpis || []).some((k) => !pinnedSet.has(k.id)),
    [kpis, pinnedSet]
  );

  const statusClass = useMemo(() => {
    if (status === WORKLOAD_STATUSES.OPERATIONAL) return 'success';
    if (status === WORKLOAD_STATUSES.DEGRADED) return 'warning';
    if (status === WORKLOAD_STATUSES.DISRUPTED) return 'critical';
    if (status === WORKLOAD_STATUSES.UNKNOWN) return 'unknown';
    return 'unknown';
  }, [status]);

  const issuesBlock = useMemo(() => {
    if (issuesLoading) return <Spinner inline type={Spinner.TYPE.DOT} />;
    if (issuesCount)
      return (
        <IssuesButton
          issuesCount={issuesCount}
          unacknowledgedCount={unacknowledgedCount}
          hideUnacknowledged={hideUnacknowledged}
          statusClass={statusClass}
          variant={issuesVariant}
          onClick={onIssuesClick}
        />
      );
    return <span className="no-issues">No active issues</span>;
  }, [
    issuesLoading,
    issuesCount,
    unacknowledgedCount,
    hideUnacknowledged,
    statusClass,
    issuesVariant,
    onIssuesClick,
  ]);

  // Minimized: name only — the status stripe (::before) still carries status.
  if (minimized) {
    return (
      <div
        className={`workload-card minimized ${
          onClick ? 'clickable' : ''
        } ${statusClass}${isUnclickable ? ' no-data' : ''}`}
        onClick={onClick}
        title={`${name} · ${status ?? WORKLOAD_STATUSES.UNKNOWN}`}
      >
        <div className="header">
          <h3 className="name">{name}</h3>
        </div>
      </div>
    );
  }

  // Clicks on the header actions menu, the KPI bar or a hero's threshold badge
  // shouldn't drill into the card. We can't stopPropagation on the menu
  // wrapper — that would also swallow the click before Popover's own listeners
  // see it — so guard the drill-in here instead.
  const handleCardClick = (e) => {
    if (e.target.closest?.('.card-actions, .kpi-bar, .hero-threshold')) return;
    onClick?.(e);
  };

  return (
    <div
      className={`workload-card ${onClick ? 'clickable' : ''} ${statusClass}${
        isUnclickable ? ' no-data' : ''
      }`}
      onClick={onClick ? handleCardClick : undefined}
      title={
        isUnclickable
          ? showNoDataBadge
            ? 'No data returned for this workload from NerdGraph. Try clicking Refresh; if it persists, the workload may have no constituents or be in a stale state.'
            : 'This workload returned no children from NerdGraph, so it can’t be drilled into. Status is shown above. Try clicking Refresh.'
          : undefined
      }
    >
      <div className="header">
        <h3 className="name" title={name}>
          {name}
        </h3>
        {onEdit && (
          <div className="card-actions">
            <Popover
              opened={menuOpen}
              onChange={(_evt, opened) => setMenuOpen(opened)}
            >
              <PopoverTrigger>
                <Button
                  type={Button.TYPE.PLAIN}
                  sizeType={Button.SIZE_TYPE.SMALL}
                  iconType={Icon.TYPE.INTERFACE__OPERATIONS__MORE}
                  ariaLabel="Card actions"
                  ariaHasPopup="menu"
                />
              </PopoverTrigger>
              <PopoverBody>
                <div className="card-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="u-unstyledButton card-menu-item"
                    onClick={(e) => {
                      // PopoverBody is portaled, but React events still bubble
                      // through the component tree to the card's drill-in
                      // handler — stop that here.
                      e.stopPropagation();
                      setMenuOpen(false);
                      onEdit();
                    }}
                  >
                    Edit
                  </button>
                </div>
              </PopoverBody>
            </Popover>
          </div>
        )}
      </div>

      {description && <p className="description">{description}</p>}

      <div className="meta">
        {showNoDataBadge ? (
          <span className="badge status no-data">NO DATA</span>
        ) : (
          <span className={`badge status ${statusClass}`}>
            {status ?? 'UNKNOWN'}
          </span>
        )}
        {typeof entityCount === 'number' && (
          <span className="entity-count">
            {entityCount} {entityCount === 1 ? 'entity' : 'entities'}
          </span>
        )}
        <TeamBadges
          tags={tags}
          teamEntitiesByGuid={teamEntitiesByGuid}
          onTeamClick={onTeamClick}
        />
      </div>

      {showStatusHistory && (
        <StatusHistory
          accountId={accountId}
          guid={guid}
          hours={statusHistoryHours}
        />
      )}

      <div className="issues">{issuesBlock}</div>

      {hasKpis && (visibleHeroes.length > 0 || visibleRows.length > 0) && (
        <div className="kpis">
          {visibleHeroes.length > 0 && <HeroKpis defs={visibleHeroes} />}
          {visibleRows.length > 0 && (
            <div className="kpi-list">
              {visibleRows.map((kpi, i) => (
                <LiveKpiRow key={kpi.id ?? kpi.label ?? i} def={kpi} />
              ))}
            </div>
          )}
        </div>
      )}

      {hasKpis && hasCollapsible && (
        // While collapsed the "Expand" link stays visible (a hint that more
        // KPIs exist); while expanded "Collapse" is revealed on hover.
        <div className={`kpi-bar${collapsed ? ' persistent' : ''}`}>
          <button
            type="button"
            className="u-unstyledButton kpi-bar-btn"
            onClick={(e) => {
              e.stopPropagation();
              setCollapsed((prev) => !prev);
            }}
          >
            {collapsed ? 'Expand' : 'Collapse'}
            {collapsed && hiddenBreachSeverity && (
              <span
                className={`breach-count ${hiddenBreachSeverity}`}
                title={`${hiddenBreaches.length} hidden ${
                  hiddenBreaches.length === 1 ? 'KPI is' : 'KPIs are'
                } breaching thresholds`}
              >
                {hiddenBreaches.length}
              </span>
            )}
          </button>
        </div>
      )}

      {hiddenKpis.map((kpi, i) => (
        <KpiSeverityProbe
          key={kpi.id ?? kpi.label ?? i}
          def={kpi}
          onSeverity={reportSeverity}
        />
      ))}
    </div>
  );
};

WorkloadCard.propTypes = {
  // Identify the workload for its WorkloadStatus history strip.
  guid: PropTypes.string,
  accountId: PropTypes.number,
  name: PropTypes.string,
  // Optional short blurb set in card settings, shown under the name.
  description: PropTypes.string,
  status: PropTypes.oneOf(Object.values(WORKLOAD_STATUSES)),
  entityCount: PropTypes.number,
  issuesCount: PropTypes.number,
  unacknowledgedCount: PropTypes.number,
  hideUnacknowledged: PropTypes.bool,
  showStatusHistory: PropTypes.bool,
  // Status history period in hours (see HISTORY_PERIODS).
  statusHistoryHours: PropTypes.number,
  issuesLoading: PropTypes.bool,
  // Issues row treatment: default light tile, or 'solid' status-filled bar.
  issuesVariant: PropTypes.oneOf(['solid']),
  // KPI definitions ({ id, label, accountId, query }); each is run live by LiveKpiRow.
  kpis: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      label: PropTypes.string,
      accountId: PropTypes.number,
      query: PropTypes.string,
      unit: PropTypes.string,
      // Optional { direction, warning, critical }; breaches highlight the KPI.
      thresholds: PropTypes.object,
    })
  ),
  // Ids of the KPIs (up to three) featured as big numbers (HeroKpis).
  heroKpiIds: PropTypes.arrayOf(PropTypes.string),
  // Ids of KPIs that stay visible even when the card is collapsed.
  pinnedKpiIds: PropTypes.arrayOf(PropTypes.string),
  // Board-level expand/collapse broadcast: target state + a bumped token.
  allExpanded: PropTypes.bool,
  expandToken: PropTypes.number,
  tags: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string,
      values: PropTypes.arrayOf(PropTypes.string),
    })
  ),
  teamEntitiesByGuid: PropTypes.object,
  isUnclickable: PropTypes.bool,
  // Name-only rendering, used by the triage view for workloads that don't
  // need attention.
  minimized: PropTypes.bool,
  onClick: PropTypes.func,
  onIssuesClick: PropTypes.func,
  onTeamClick: PropTypes.func,
  // When provided, the header shows an actions (⋯) menu with an Edit item.
  onEdit: PropTypes.func,
};

export default WorkloadCard;
