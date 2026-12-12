
import { useMemo, useState } from 'react'

const SVG_W = 720
const SVG_H = 280

const PAD = {
  top: 28,
  right: 24,
  bottom: 44,
  left: 58
}

const COLORS = {
  lavender: '#a887ce',
  lavenderLight: '#c5a5e8',
  green: '#65c99a',
  amber: '#e8b76c',
  red: '#df7891',
  grid: 'rgba(168, 135, 206, 0.15)',
  text: '#b6a8bd'
}

const getX = (index, count) => {
  const width = SVG_W - PAD.left - PAD.right
  if (count <= 1) return PAD.left + width / 2
  return PAD.left + (index / (count - 1)) * width
}

const getY = (value, min, max) => {
  const height = SVG_H - PAD.top - PAD.bottom
  const range = max - min || 1
  return PAD.top + height - ((value - min) / range) * height
}

const formatTime = (label) => {
  if (!label) return ''
  return String(label)
}

function ChartGrid({ ticks, min, max, suffix = '' }) {
  return (
    <>
      {ticks.map((tick) => {
        const y = getY(tick, min, max)

        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={SVG_W - PAD.right}
              y2={y}
              stroke={COLORS.grid}
              strokeDasharray="5 6"
            />
            <text
              x={PAD.left - 12}
              y={y + 4}
              textAnchor="end"
              fill={COLORS.text}
              fontSize="11"
            >
              {tick}{suffix}
            </text>
          </g>
        )
      })}
    </>
  )
}

function ChartTooltip({ children }) {
  return (
    <div className="chart-tooltip">
      {children}
    </div>
  )
}

function ChartEmpty({ message }) {
  return (
    <div className="chart-empty">
      <div>
        <span className="chart-empty-icon">◌</span>
        <p>{message}</p>
      </div>
    </div>
  )
}

function ChartLegend({ items }) {
  return (
    <div className="chart-legend">
      {items.map((item) => (
        <span className="chart-legend-item" key={item.label}>
          <span
            className="legend-dot"
            style={{ background: item.color }}
          />
          {item.label}
        </span>
      ))}
    </div>
  )
}

export function ResponseTimeChart({
  data = [],
  emptyMessage = 'No response-time checks recorded in this timeframe yet.'
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const points = useMemo(
    () =>
      data
        .map((item, index) => ({
          ...item,
          originalIndex: index,
          value: Number(item.avgResponseTime)
        }))
        .filter((item) => Number.isFinite(item.value) && item.checks > 0),
    [data]
  )

  if (!points.length) {
    return <ChartEmpty message={emptyMessage} />
  }

  const values = points.map((point) => point.value)
  const maxValue = Math.max(...values, 100)
  const yMax = Math.ceil(maxValue / 50) * 50
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(
    (fraction) => Math.round(yMax * fraction)
  )

  const coords = points.map((point, index) => ({
    x: getX(index, points.length),
    y: getY(point.value, 0, yMax),
    ...point
  }))

  const linePath = coords
    .map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    )
    .join(' ')

  const first = coords[0]
  const last = coords[coords.length - 1]
  const areaPath = `${linePath} L ${last.x} ${SVG_H - PAD.bottom} L ${first.x} ${SVG_H - PAD.bottom} Z`

  const activePoint =
    hoveredIdx !== null ? coords[hoveredIdx] : null

  return (
    <div className="chart-box">
      <div className="chart-heading-row">
        <div>
          <span className="chart-unit">AVERAGE RESPONSE TIME</span>
          <div className="chart-main-value">
            {points.length
              ? `${Math.round(points[points.length - 1].value)} ms`
              : '—'}
          </div>
        </div>

        <span className="chart-period-label">
          {points.length} data {points.length === 1 ? 'point' : 'points'}
        </span>
      </div>

      <svg
        className="chart-svg"
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Average response time trend chart"
      >
        <defs>
          <linearGradient id="responseArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLORS.lavender} stopOpacity="0.32" />
            <stop offset="100%" stopColor={COLORS.lavender} stopOpacity="0.01" />
          </linearGradient>

          <linearGradient id="responseLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={COLORS.lavender} />
            <stop offset="100%" stopColor={COLORS.lavenderLight} />
          </linearGradient>
        </defs>

        <ChartGrid ticks={ticks} min={0} max={yMax} suffix=" ms" />

        <path d={areaPath} fill="url(#responseArea)" />

        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="url(#responseLine)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            {hoveredIdx === index && (
              <line
                x1={point.x}
                y1={PAD.top}
                x2={point.x}
                y2={SVG_H - PAD.bottom}
                stroke={COLORS.lavender}
                strokeDasharray="4 5"
                opacity="0.6"
              />
            )}

            <circle
              cx={point.x}
              cy={point.y}
              r={hoveredIdx === index ? 7 : 5}
              fill={COLORS.lavenderLight}
              stroke="#292631"
              strokeWidth="3"
              className="chart-point"
              onMouseEnter={() => setHoveredIdx(index)}
              onMouseLeave={() => setHoveredIdx(null)}
            />

            <rect
              x={point.x - 18}
              y={PAD.top}
              width="36"
              height={SVG_H - PAD.top - PAD.bottom}
              fill="transparent"
              onMouseEnter={() => setHoveredIdx(index)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}

        {coords.map((point, index) => {
          const showLabel =
            points.length <= 7 ||
            index === 0 ||
            index === points.length - 1 ||
            index % Math.ceil(points.length / 6) === 0

          return showLabel ? (
            <text
              key={`label-${index}`}
              x={point.x}
              y={SVG_H - 14}
              textAnchor="middle"
              fill={COLORS.text}
              fontSize="11"
            >
              {formatTime(point.label)}
            </text>
          ) : null
        })}
      </svg>

      <ChartTooltip>
        {activePoint ? (
          <>
            <strong>{Math.round(activePoint.value)} ms</strong>
            <span>{activePoint.label}</span>
            <span>{activePoint.checks} checks</span>
          </>
        ) : (
          <span>Hover over a point to inspect response time</span>
        )}
      </ChartTooltip>

      {points.length === 1 && (
        <p className="chart-note">
          More monitoring checks will build a response-time trend.
        </p>
      )}
    </div>
  )
}

export function UptimeHistoryChart({
  data = [],
  emptyMessage = 'No uptime history available for this timeframe yet.'
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const points = data.filter(
    (item) => Number(item.checks) > 0
  )

  if (!points.length) {
    return <ChartEmpty message={emptyMessage} />
  }

  const plotHeight = SVG_H - PAD.top - PAD.bottom
  const baseline = SVG_H - PAD.bottom
  const chartWidth = SVG_W - PAD.left - PAD.right
  const slotWidth = chartWidth / points.length
  const barWidth = Math.min(38, slotWidth * 0.48)

  const activePoint =
    hoveredIdx !== null ? points[hoveredIdx] : null

  const getBarColor = (uptime) => {
    if (uptime >= 99) return COLORS.green
    if (uptime >= 95) return COLORS.amber
    return COLORS.red
  }

  return (
    <div className="chart-box">
      <div className="chart-heading-row">
        <div>
          <span className="chart-unit">SERVICE AVAILABILITY</span>
          <div className="chart-main-value">
            {Number(points[points.length - 1].uptimePercent).toFixed(2)}%
          </div>
        </div>

        <span className="chart-period-label">
          {points.length} recorded periods
        </span>
      </div>

      <ChartLegend
        items={[
          { label: '99–100%', color: COLORS.green },
          { label: '95–98%', color: COLORS.amber },
          { label: 'Below 95%', color: COLORS.red }
        ]}
      />

      <svg
        className="chart-svg"
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Uptime history chart"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick, 0, 100)

          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                y1={y}
                x2={SVG_W - PAD.right}
                y2={y}
                stroke={COLORS.grid}
                strokeDasharray="5 6"
              />
              <text
                x={PAD.left - 12}
                y={y + 4}
                textAnchor="end"
                fill={COLORS.text}
                fontSize="11"
              >
                {tick}%
              </text>
            </g>
          )
        })}

        {points.map((point, index) => {
          const uptime = Math.max(
            0,
            Math.min(100, Number(point.uptimePercent) || 0)
          )

          const height = (uptime / 100) * plotHeight
          const x =
            PAD.left + slotWidth * index + (slotWidth - barWidth) / 2
          const y = baseline - height
          const color = getBarColor(uptime)

          return (
            <g
              key={`${point.label}-${index}`}
              onMouseEnter={() => setHoveredIdx(index)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {hoveredIdx === index && (
                <rect
                  x={x - 8}
                  y={PAD.top}
                  width={barWidth + 16}
                  height={plotHeight}
                  rx="6"
                  fill="rgba(168, 135, 206, 0.08)"
                />
              )}

              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(height, 2)}
                rx="6"
                fill={color}
                opacity={hoveredIdx === index ? 1 : 0.78}
                className="chart-bar"
              />

              <text
                x={x + barWidth / 2}
                y={SVG_H - 14}
                textAnchor="middle"
                fill={COLORS.text}
                fontSize="11"
              >
                {formatTime(point.label)}
              </text>
            </g>
          )
        })}
      </svg>

      <ChartTooltip>
        {activePoint ? (
          <>
            <strong>
              {Number(activePoint.uptimePercent).toFixed(2)}%
            </strong>
            <span>{activePoint.label}</span>
            <span>{activePoint.checks} checks</span>
            <span>{activePoint.failedChecks} failed</span>
          </>
        ) : (
          <span>Hover over a bar to inspect uptime</span>
        )}
      </ChartTooltip>
    </div>
  )
}

export function IncidentFrequencyChart({
  data = [],
  emptyMessage = 'No incident activity recorded in this timeframe yet.'
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const points = data.filter(
    (item) => Number(item.total) > 0
  )

  if (!points.length) {
    return <ChartEmpty message={emptyMessage} />
  }

  const maxTotal = Math.max(
    ...points.map((point) => Number(point.total) || 0),
    1
  )

  const yMax = Math.max(4, Math.ceil(maxTotal / 2) * 2)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(
    (fraction) => Math.round(yMax * fraction)
  )

  const plotHeight = SVG_H - PAD.top - PAD.bottom
  const baseline = SVG_H - PAD.bottom
  const chartWidth = SVG_W - PAD.left - PAD.right
  const slotWidth = chartWidth / points.length
  const barWidth = Math.min(42, slotWidth * 0.5)

  const activePoint =
    hoveredIdx !== null ? points[hoveredIdx] : null

  return (
    <div className="chart-box">
      <div className="chart-heading-row">
        <div>
          <span className="chart-unit">INCIDENT ACTIVITY</span>
          <div className="chart-main-value">
            {points.reduce(
              (sum, point) => sum + Number(point.total || 0),
              0
            )}
          </div>
        </div>

        <span className="chart-period-label">
          Total incidents
        </span>
      </div>

      <ChartLegend
        items={[
          { label: 'Resolved', color: COLORS.lavender },
          { label: 'Open', color: COLORS.red }
        ]}
      />

      <svg
        className="chart-svg"
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        role="img"
        aria-label="Incident frequency chart"
      >
        <ChartGrid ticks={ticks} min={0} max={yMax} />

        {points.map((point, index) => {
          const resolved = Number(point.resolved) || 0
          const open = Number(point.open) || 0

          const resolvedHeight = (resolved / yMax) * plotHeight
          const openHeight = (open / yMax) * plotHeight

          const x =
            PAD.left + slotWidth * index + (slotWidth - barWidth) / 2

          const resolvedY = baseline - resolvedHeight
          const openY = resolvedY - openHeight

          return (
            <g
              key={`${point.label}-${index}`}
              onMouseEnter={() => setHoveredIdx(index)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {hoveredIdx === index && (
                <rect
                  x={x - 8}
                  y={PAD.top}
                  width={barWidth + 16}
                  height={plotHeight}
                  rx="6"
                  fill="rgba(168, 135, 206, 0.08)"
                />
              )}

              <rect
                x={x}
                y={resolvedY}
                width={barWidth}
                height={Math.max(resolvedHeight, 0)}
                rx="5"
                fill={COLORS.lavender}
                opacity={hoveredIdx === index ? 1 : 0.85}
              />

              <rect
                x={x}
                y={openY}
                width={barWidth}
                height={Math.max(openHeight, 0)}
                rx="5"
                fill={COLORS.red}
                opacity={hoveredIdx === index ? 1 : 0.85}
              />

              <text
                x={x + barWidth / 2}
                y={SVG_H - 14}
                textAnchor="middle"
                fill={COLORS.text}
                fontSize="11"
              >
                {formatTime(point.label)}
              </text>
            </g>
          )
        })}
      </svg>

      <ChartTooltip>
        {activePoint ? (
          <>
            <strong>{activePoint.total} incidents</strong>
            <span>{activePoint.label}</span>
            <span>{activePoint.resolved} resolved</span>
            <span>{activePoint.open} open</span>
          </>
        ) : (
          <span>Hover over a bar to inspect incidents</span>
        )}
      </ChartTooltip>
    </div>
  )
}
