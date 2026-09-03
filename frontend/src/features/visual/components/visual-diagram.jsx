import * as React from 'react'

/**
 * Renders a validated visual (nodes + edges, from visual-service.js's
 * parseVisualResponse) as plain SVG built entirely from computed
 * coordinates and React elements — never from an AI-authored markup
 * string. There is no dangerouslySetInnerHTML anywhere in this file: node
 * labels/descriptions/edge labels are plain React children, so React's
 * normal text escaping applies exactly like anywhere else on the page.
 * This is the deterministic "SVG generated from validated structured
 * data" option the Sprint 8-15 brief asked for over Mermaid/an image
 * model (see Part 1/Part 12).
 *
 * Two layout strategies:
 *   - concept_map / flowchart / hierarchy: a layered directed-graph
 *     layout. Layer = BFS shortest distance from the graph's "root"
 *     nodes (nodes with no incoming edge; an isolated node is its own
 *     root at layer 0). Plain BFS (each node visited once) so a cyclic
 *     concept map can never loop the layout algorithm — cycles just
 *     don't affect layering; every edge is still drawn regardless of
 *     which ones formed the BFS tree.
 *   - compare_contrast: three fixed columns (A / Shared / B) by each
 *     node's `group`, no edges (enforced server-side already, but this
 *     component doesn't draw edges for this type either way).
 */

const NODE_WIDTH = 176
const NODE_HEIGHT = 72
const H_GAP = 28
const V_GAP = 64
const PADDING = 32

function computeLayeredLayout(nodes, edges) {
  const outgoing = new Map(nodes.map((n) => [n.id, []]))
  const incomingCount = new Map(nodes.map((n) => [n.id, 0]))
  for (const e of edges) {
    if (outgoing.has(e.from) && incomingCount.has(e.to)) {
      outgoing.get(e.from).push(e.to)
      incomingCount.set(e.to, incomingCount.get(e.to) + 1)
    }
  }

  const roots = nodes.filter((n) => incomingCount.get(n.id) === 0).map((n) => n.id)
  const startingRoots = roots.length > 0 ? roots : [nodes[0].id]

  const layerOf = new Map()
  const queue = []
  for (const r of startingRoots) {
    layerOf.set(r, 0)
    queue.push(r)
  }
  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]
    const curLayer = layerOf.get(cur)
    for (const next of outgoing.get(cur) || []) {
      if (!layerOf.has(next)) {
        layerOf.set(next, curLayer + 1)
        queue.push(next)
      }
    }
  }
  // Any node never reached from a root (e.g. part of a component with no
  // zero-indegree entry point) still needs a position — treat it as its
  // own layer-0 root rather than dropping it from the diagram.
  for (const n of nodes) if (!layerOf.has(n.id)) layerOf.set(n.id, 0)

  const rows = new Map()
  for (const n of nodes) {
    const l = layerOf.get(n.id)
    if (!rows.has(l)) rows.set(l, [])
    rows.get(l).push(n)
  }
  const rowKeys = [...rows.keys()].sort((a, b) => a - b)
  const maxCols = Math.max(...rowKeys.map((k) => rows.get(k).length))
  const totalWidth = maxCols * NODE_WIDTH + (maxCols - 1) * H_GAP

  const positions = new Map()
  rowKeys.forEach((layerKey, rowIndex) => {
    const rowNodes = rows.get(layerKey)
    const rowWidth = rowNodes.length * NODE_WIDTH + (rowNodes.length - 1) * H_GAP
    const startX = PADDING + (totalWidth - rowWidth) / 2
    rowNodes.forEach((n, colIndex) => {
      positions.set(n.id, {
        x: startX + colIndex * (NODE_WIDTH + H_GAP),
        y: PADDING + rowIndex * (NODE_HEIGHT + V_GAP),
      })
    })
  })

  return {
    positions,
    width: totalWidth + PADDING * 2,
    height: rowKeys.length * NODE_HEIGHT + (rowKeys.length - 1) * V_GAP + PADDING * 2,
  }
}

const COMPARE_COLUMNS = [
  { group: 'a', title: 'A' },
  { group: 'shared', title: 'Both' },
  { group: 'b', title: 'B' },
]

function computeCompareLayout(nodes) {
  const byGroup = { a: [], b: [], shared: [] }
  for (const n of nodes) {
    if (byGroup[n.group]) byGroup[n.group].push(n)
  }
  const activeColumns = COMPARE_COLUMNS.filter((c) => byGroup[c.group].length > 0)
  const maxRows = Math.max(...activeColumns.map((c) => byGroup[c.group].length), 1)

  const positions = new Map()
  activeColumns.forEach((col, colIndex) => {
    byGroup[col.group].forEach((n, rowIndex) => {
      positions.set(n.id, {
        x: PADDING + colIndex * (NODE_WIDTH + H_GAP),
        y: PADDING + NODE_HEIGHT / 2 + rowIndex * (NODE_HEIGHT + V_GAP * 0.6),
      })
    })
  })

  return {
    positions,
    activeColumns,
    width: activeColumns.length * NODE_WIDTH + (activeColumns.length - 1) * H_GAP + PADDING * 2,
    height: PADDING * 2 + NODE_HEIGHT + (maxRows - 1) * (NODE_HEIGHT + V_GAP * 0.6),
  }
}

function NodeBox({ node, x, y, variant }) {
  const variantClasses = {
    default: 'border-indigo/40 bg-indigo/10',
    a: 'border-focus/40 bg-focus/10',
    b: 'border-creative/40 bg-creative/10',
    shared: 'border-ink/20 bg-ink/5 dark:border-paper/20 dark:bg-paper/10',
  }
  return (
    <foreignObject x={x} y={y} width={NODE_WIDTH} height={NODE_HEIGHT}>
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-lg border px-2.5 py-1.5 text-center ${variantClasses[variant] || variantClasses.default}`}
      >
        <p className="line-clamp-2 text-xs font-medium leading-tight text-ink dark:text-paper">{node.label}</p>
        {node.description && (
          <p className="line-clamp-2 text-[10px] leading-tight text-ink-soft dark:text-fog">{node.description}</p>
        )}
      </div>
    </foreignObject>
  )
}

function GraphDiagram({ nodes, edges }) {
  const { positions, width, height } = React.useMemo(() => computeLayeredLayout(nodes, edges), [nodes, edges])

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="text-ink-soft dark:text-fog"
      role="img"
      aria-label="Diagram"
    >
      <defs>
        <marker id="visual-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="fill-current" />
        </marker>
      </defs>

      {edges.map((e, i) => {
        const from = positions.get(e.from)
        const to = positions.get(e.to)
        if (!from || !to) return null
        const x1 = from.x + NODE_WIDTH / 2
        const y1 = from.y + NODE_HEIGHT
        const x2 = to.x + NODE_WIDTH / 2
        const y2 = to.y
        const midX = (x1 + x2) / 2
        const midY = (y1 + y2) / 2
        return (
          <g key={`${e.from}-${e.to}-${i}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-current" strokeWidth="1.5" markerEnd="url(#visual-arrow)" opacity="0.55" />
            {e.label && (
              <foreignObject x={midX - 60} y={midY - 10} width={120} height={20}>
                <div className="flex h-full items-center justify-center">
                  <span className="rounded bg-paper px-1 text-[10px] text-ink-soft dark:bg-charcoal dark:text-fog">
                    {e.label}
                  </span>
                </div>
              </foreignObject>
            )}
          </g>
        )
      })}

      {nodes.map((n) => {
        const pos = positions.get(n.id)
        if (!pos) return null
        return <NodeBox key={n.id} node={n} x={pos.x} y={pos.y} variant="default" />
      })}
    </svg>
  )
}

function CompareDiagram({ nodes }) {
  const { positions, activeColumns, width, height } = React.useMemo(() => computeCompareLayout(nodes), [nodes])

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label="Comparison diagram">
      {activeColumns.map((col, i) => (
        <foreignObject key={col.group} x={PADDING + i * (NODE_WIDTH + H_GAP)} y={4} width={NODE_WIDTH} height={20}>
          <p className="text-center text-[11px] font-medium uppercase tracking-wide text-ink-soft dark:text-fog">{col.title}</p>
        </foreignObject>
      ))}
      {nodes.map((n) => {
        const pos = positions.get(n.id)
        if (!pos) return null
        return <NodeBox key={n.id} node={n} x={pos.x} y={pos.y - NODE_HEIGHT / 2} variant={n.group || 'default'} />
      })}
    </svg>
  )
}

/**
 * @param {object} props
 * @param {{ type: string, nodes: object[], edges: object[] }} props.visual
 */
export function VisualDiagram({ visual }) {
  if (!visual || !visual.nodes || visual.nodes.length === 0) return null

  return (
    <div className="overflow-x-auto rounded-lg bg-ink/5 p-4 dark:bg-paper/5">
      {visual.type === 'compare_contrast' ? (
        <CompareDiagram nodes={visual.nodes} />
      ) : (
        <GraphDiagram nodes={visual.nodes} edges={visual.edges || []} />
      )}
    </div>
  )
}
