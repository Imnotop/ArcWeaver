'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface GraphNode {
  id: string;
  name: string;
  avatar: string | null;
  description: string | null;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
  strength: number;
  sentiment: number;
  trust: number;
  notes: string;
}

interface RelationshipGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onNodeClick?: (node: GraphNode) => void;
  onEdgeClick?: (edge: GraphEdge) => void;
  selectedNodeId?: string | null;
}

// Fixed coordinate space
const VIEW_W = 900;
const VIEW_H = 650;

// Relationship type colors
const REL_COLORS: Record<string, string> = {
  friend: '#4ade80',
  enemy: '#ef4444',
  rival: '#f97316',
  ally: '#3b82f6',
  lover: '#ec4899',
  family: '#a855f7',
  mentor: '#eab308',
  student: '#06b6d4',
  acquaintance: '#94a3b8',
  colleague: '#8b5cf6',
};

const REL_LABELS: Record<string, string> = {
  friend: '朋友',
  enemy: '敌人',
  rival: '对手',
  ally: '盟友',
  lover: '恋人',
  family: '家人',
  mentor: '导师',
  student: '学生',
  acquaintance: '相识',
  colleague: '同事',
};

function sentimentColor(sentiment: number): string {
  if (sentiment >= 70) return '#4ade80';
  if (sentiment >= 55) return '#a3e635';
  if (sentiment >= 45) return '#fbbf24';
  if (sentiment >= 30) return '#f97316';
  return '#ef4444';
}

export function RelationshipGraph({
  nodes,
  edges,
  onNodeClick,
  onEdgeClick,
  selectedNodeId,
}: RelationshipGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [simulatedNodes, setSimulatedNodes] = useState<GraphNode[]>([]);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const simulationRef = useRef<{ nodes: GraphNode[]; running: boolean }>({ nodes: [], running: false });
  const animFrameRef = useRef<number>(0);
  const stableNodesRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const dragNodeRef = useRef<string | null>(null);
  const [dragNodeState, setDragNodeState] = useState<string | null>(null);

  // Stable data key for detecting real changes
  const nodesKey = nodes.map(n => n.id).sort().join(',');
  const edgesKey = edges.map(e => `${e.source}-${e.target}`).sort().join(',');
  const dataKey = `${nodesKey}|${edgesKey}`;

  // Run simulation only when data changes
  const runSimulation = useCallback(() => {
    if (nodes.length === 0) return;

    const centerX = VIEW_W / 2;
    const centerY = VIEW_H / 2;

    // Initialize positions - use cached positions for existing nodes, wide circle for new
    const simNodes = nodes.map((n, i) => {
      const cached = stableNodesRef.current.get(n.id);
      if (cached) {
        return { ...n, x: cached.x, y: cached.y, vx: 0, vy: 0 };
      }
      // Place in a wide circle for better initial spread
      const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
      const radius = Math.min(VIEW_W, VIEW_H) * 0.35;
      return {
        ...n,
        x: centerX + radius * Math.cos(angle) + (Math.random() - 0.5) * 20,
        y: centerY + radius * Math.sin(angle) + (Math.random() - 0.5) * 20,
        vx: 0,
        vy: 0,
      };
    });

    const nodeMap = new Map(simNodes.map(n => [n.id, n]));

    // High repulsion, moderate link strength for good spread
    const alpha = 0.4;
    const chargeStrength = -500;
    const linkStrength = 0.04;
    const centerStrength = 0.008;
    const damping = 0.82;

    let iter = 0;
    const maxIter = 220;
    simulationRef.current.running = true;

    let lastSyncTime = 0;
    const SYNC_INTERVAL = 50;

    const updateDOMPositions = () => {
      if (!svgRef.current) return;
      const svg = svgRef.current;

      // Update node positions
      for (const node of simNodes) {
        const nodeEl = svg.querySelector(`[data-node-id="${node.id}"]`);
        if (nodeEl) {
          nodeEl.setAttribute('transform', `translate(${node.x}, ${node.y})`);
        }
      }

      // Update edge paths in real-time
      for (const edge of edges) {
        const srcNode = nodeMap.get(edge.source);
        const tgtNode = nodeMap.get(edge.target);
        if (!srcNode || !tgtNode) continue;

        const source = { x: srcNode.x || centerX, y: srcNode.y || centerY };
        const target = { x: tgtNode.x || centerX, y: tgtNode.y || centerY };

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const edgeLen = Math.sqrt(dx * dx + dy * dy) || 1;

        // Slight curve for visual separation
        const curveAmount = 0.03;
        const midX = (source.x + target.x) / 2;
        const midY = (source.y + target.y) / 2;
        const perpX = -dy * curveAmount;
        const perpY = dx * curveAmount;
        const curveMidX = midX + perpX;
        const curveMidY = midY + perpY;

        const nodeRadius = 24;
        const arrowOffsetX = (dx / edgeLen) * nodeRadius;
        const arrowOffsetY = (dy / edgeLen) * nodeRadius;

        const edgeGroup = svg.querySelector(`[data-edge-id="${edge.id}"]`);
        if (edgeGroup) {
          const mainPath = edgeGroup.querySelector('.edge-path');
          if (mainPath) {
            mainPath.setAttribute('d',
              `M ${source.x + arrowOffsetX} ${source.y + arrowOffsetY} Q ${curveMidX} ${curveMidY} ${target.x - arrowOffsetX} ${target.y - arrowOffsetY}`
            );
          }
          const labelGroup = edgeGroup.querySelector('.edge-label-group');
          if (labelGroup) {
            labelGroup.setAttribute('transform', `translate(${curveMidX}, ${curveMidY})`);
          }
        }
      }
    };

    const tick = () => {
      if (iter >= maxIter || !simulationRef.current.running) {
        simulationRef.current.running = false;
        for (const node of simNodes) {
          stableNodesRef.current.set(node.id, { x: node.x || centerX, y: node.y || centerY });
        }
        setSimulatedNodes([...simNodes]);
        return;
      }
      iter++;

      const currentAlpha = alpha * (1 - iter / maxIter);

      // Charge repulsion
      for (let i = 0; i < simNodes.length; i++) {
        for (let j = i + 1; j < simNodes.length; j++) {
          const a = simNodes[i];
          const b = simNodes[j];
          const dx = (b.x || 0) - (a.x || 0);
          const dy = (b.y || 0) - (a.y || 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = (chargeStrength * currentAlpha) / (dist * dist);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx = (a.vx || 0) - fx;
          a.vy = (a.vy || 0) - fy;
          b.vx = (b.vx || 0) + fx;
          b.vy = (b.vy || 0) + fy;
        }
      }

      // Link attraction
      for (const edge of edges) {
        const srcNode = nodeMap.get(edge.source);
        const tgtNode = nodeMap.get(edge.target);
        if (!srcNode || !tgtNode) continue;

        const dx = (tgtNode.x || 0) - (srcNode.x || 0);
        const dy = (tgtNode.y || 0) - (srcNode.y || 0);
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const avgStrength = edge.strength || 50;
        const force = (dist - 180) * linkStrength * currentAlpha * (avgStrength / 50);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        srcNode.vx = (srcNode.vx || 0) + fx;
        srcNode.vy = (srcNode.vy || 0) + fy;
        tgtNode.vx = (tgtNode.vx || 0) - fx;
        tgtNode.vy = (tgtNode.vy || 0) - fy;
      }

      // Center gravity
      for (const node of simNodes) {
        node.vx = (node.vx || 0) + (centerX - (node.x || 0)) * centerStrength;
        node.vy = (node.vy || 0) + (centerY - (node.y || 0)) * centerStrength;
      }

      // Apply velocity with damping and bounds - skip dragged node
      const padding = 50;
      for (const node of simNodes) {
        if (dragNodeRef.current === node.id) continue;
        node.vx = (node.vx || 0) * damping;
        node.vy = (node.vy || 0) * damping;
        node.x = Math.max(padding, Math.min(VIEW_W - padding, (node.x || 0) + (node.vx || 0)));
        node.y = Math.max(padding, Math.min(VIEW_H - padding, (node.y || 0) + (node.vy || 0)));
      }

      // Update DOM directly for smooth animation
      updateDOMPositions();

      const now = Date.now();
      if (now - lastSyncTime >= SYNC_INTERVAL) {
        lastSyncTime = now;
        setSimulatedNodes([...simNodes]);
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    // Cancel any previous animation
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }
    simulationRef.current.nodes = simNodes;
    tick();

    return () => {
      simulationRef.current.running = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey]);

  // Re-run simulation when data changes
  const prevDataKeyRef = useRef<string>('');
  useEffect(() => {
    if (dataKey !== prevDataKeyRef.current) {
      prevDataKeyRef.current = dataKey;
      const cleanup = runSimulation();
      return () => {
        cleanup?.();
      };
    }
  }, [dataKey, runSimulation]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      simulationRef.current.running = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Drag handling - update both nodes AND edges in real-time
  const handleMouseDown = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    dragNodeRef.current = nodeId;
    setDragNodeState(nodeId);
    const node = simulationRef.current.nodes.find(n => n.id === nodeId);
    if (node) {
      node.vx = 0;
      node.vy = 0;
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const dragId = dragNodeRef.current;
    if (!dragId || !svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const scaleX = VIEW_W / rect.width;
    const scaleY = VIEW_H / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const node = simulationRef.current.nodes.find(n => n.id === dragId);
    if (node) {
      node.x = Math.max(50, Math.min(VIEW_W - 50, x));
      node.y = Math.max(50, Math.min(VIEW_H - 50, y));
      node.vx = 0;
      node.vy = 0;

      // Update dragged node position directly in DOM
      const nodeEl = svg.querySelector(`[data-node-id="${dragId}"]`);
      if (nodeEl) {
        nodeEl.setAttribute('transform', `translate(${node.x}, ${node.y})`);
      }
      stableNodesRef.current.set(dragId, { x: node.x, y: node.y });

      // Update ALL connected edges in real-time during drag
      const nodeMap = new Map(simulationRef.current.nodes.map(n => [n.id, n]));
      for (const edge of edges) {
        if (edge.source !== dragId && edge.target !== dragId) continue;

        const srcNode = nodeMap.get(edge.source);
        const tgtNode = nodeMap.get(edge.target);
        if (!srcNode || !tgtNode) continue;

        const source = { x: srcNode.x || VIEW_W / 2, y: srcNode.y || VIEW_H / 2 };
        const target = { x: tgtNode.x || VIEW_W / 2, y: tgtNode.y || VIEW_H / 2 };

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const edgeLen = Math.sqrt(dx * dx + dy * dy) || 1;

        const nodeRadius = 24;
        const arrowOffsetX = (dx / edgeLen) * nodeRadius;
        const arrowOffsetY = (dy / edgeLen) * nodeRadius;

        const curveAmount = 0.03;
        const midX = (source.x + target.x) / 2;
        const midY = (source.y + target.y) / 2;
        const perpX = -dy * curveAmount;
        const perpY = dx * curveAmount;
        const curveMidX = midX + perpX;
        const curveMidY = midY + perpY;

        const edgeGroup = svg.querySelector(`[data-edge-id="${edge.id}"]`);
        if (edgeGroup) {
          const mainPath = edgeGroup.querySelector('.edge-path');
          if (mainPath) {
            mainPath.setAttribute('d',
              `M ${source.x + arrowOffsetX} ${source.y + arrowOffsetY} Q ${curveMidX} ${curveMidY} ${target.x - arrowOffsetX} ${target.y - arrowOffsetY}`
            );
          }
          const labelGroup = edgeGroup.querySelector('.edge-label-group');
          if (labelGroup) {
            labelGroup.setAttribute('transform', `translate(${curveMidX}, ${curveMidY})`);
          }
        }
      }
    }
  }, [edges]);

  const handleMouseUp = useCallback(() => {
    const dragId = dragNodeRef.current;
    dragNodeRef.current = null;
    setDragNodeState(null);
    if (dragId) {
      setSimulatedNodes([...simulationRef.current.nodes]);
    }
  }, []);

  const getNodePosition = (id: string) => {
    const node = simulatedNodes.find(n => n.id === id);
    return { x: node?.x || VIEW_W / 2, y: node?.y || VIEW_H / 2 };
  };

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <div className="text-center">
          <div className="text-4xl mb-3 opacity-30">🕸️</div>
          <p>暂无关系数据</p>
          <p className="text-xs mt-1">开始对话后，角色间的关系将自动生成</p>
        </div>
      </div>
    );
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-full"
      style={{ minHeight: 400 }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <defs>
        {/* Small arrow markers for each relationship type color */}
        {Object.entries(REL_COLORS).map(([type, color]) => (
          <marker
            key={type}
            id={`arrow-${type}`}
            markerWidth="4"
            markerHeight="3"
            refX="3.5"
            refY="1.5"
            orient="auto"
          >
            <polygon points="0 0, 4 1.5, 0 3" fill={color} opacity="0.7" />
          </marker>
        ))}
        {/* Default arrow */}
        <marker
          id="arrow-default"
          markerWidth="4"
          markerHeight="3"
          refX="3.5"
          refY="1.5"
          orient="auto"
        >
          <polygon points="0 0, 4 1.5, 0 3" fill="#94a3b8" opacity="0.7" />
        </marker>

        {/* Glow filter */}
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Shadow filter */}
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="oklch(0 0 0 / 30%)" />
        </filter>

        {/* Node gradient */}
        <radialGradient id="nodeGrad" cx="40%" cy="35%">
          <stop offset="0%" stopColor="oklch(0.28 0.04 270)" />
          <stop offset="100%" stopColor="oklch(0.16 0.02 270)" />
        </radialGradient>
      </defs>

      {/* Background pattern */}
      <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <circle cx="20" cy="20" r="0.5" fill="oklch(0.5 0 0 / 15%)" />
      </pattern>
      <rect width={VIEW_W} height={VIEW_H} fill="url(#grid)" />

      {/* Edges - one per relationship (single direction, no reverse) */}
      {edges.map((edge) => {
        const source = getNodePosition(edge.source);
        const target = getNodePosition(edge.target);

        const color = REL_COLORS[edge.type] || REL_COLORS.acquaintance;
        const isHighlighted = hoveredEdgeId === edge.id ||
          hoveredNode === edge.source ||
          hoveredNode === edge.target;

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const edgeLen = Math.sqrt(dx * dx + dy * dy) || 1;

        // Slight curve for visual clarity
        const curveAmount = 0.03;
        const midX = (source.x + target.x) / 2;
        const midY = (source.y + target.y) / 2;
        const perpX = -dy * curveAmount;
        const perpY = dx * curveAmount;
        const curveMidX = midX + perpX;
        const curveMidY = midY + perpY;

        // Arrow offset from node center
        const nodeRadius = 24;
        const arrowOffsetX = (dx / edgeLen) * nodeRadius;
        const arrowOffsetY = (dy / edgeLen) * nodeRadius;

        // Line width based on strength
        const lineWidth = 1 + (edge.strength / 100) * 1.5;

        // Source and target names
        const sourceName = nodes.find(n => n.id === edge.source)?.name || '';
        const targetName = nodes.find(n => n.id === edge.target)?.name || '';

        const edgeLabel = edge.label || REL_LABELS[edge.type] || edge.type;

        return (
          <g key={edge.id} data-edge-id={edge.id}>
            {/* Main edge line */}
            <path
              className="edge-path"
              d={`M ${source.x + arrowOffsetX} ${source.y + arrowOffsetY} Q ${curveMidX} ${curveMidY} ${target.x - arrowOffsetX} ${target.y - arrowOffsetY}`}
              fill="none"
              stroke={color}
              strokeWidth={lineWidth}
              strokeLinecap="round"
              opacity={isHighlighted ? 0.8 : 0.35}
              markerEnd={`url(#arrow-${edge.type || 'default'})`}
              style={{ cursor: 'pointer', transition: 'opacity 0.2s' }}
              onMouseEnter={() => { setHoveredEdgeId(edge.id); }}
              onMouseLeave={() => { setHoveredEdgeId(null); }}
              onClick={() => {
                onEdgeClick?.(edge);
              }}
            />

            {/* Edge label group */}
            <g className="edge-label-group" transform={`translate(${curveMidX}, ${curveMidY})`}>
              {/* Label background */}
              <rect
                x={-36}
                y={-9}
                width="72"
                height="18"
                rx="4"
                fill="oklch(0.15 0.015 270 / 90%)"
                opacity={isHighlighted ? 1 : 0.65}
              />
              {/* Label text - show: label (source→target) */}
              <text
                textAnchor="middle"
                y={4}
                className="text-[9px] fill-foreground pointer-events-none select-none"
              >
                {edgeLabel}
              </text>
            </g>

            {/* Hover detail overlay */}
            {isHighlighted && (
              <g>
                {/* Direction indicator */}
                <text
                  x={curveMidX}
                  y={curveMidY - 18}
                  textAnchor="middle"
                  className="text-[8px] fill-muted-foreground pointer-events-none select-none"
                >
                  {sourceName} → {targetName}
                </text>

                {/* Stats panel */}
                <g>
                  <rect
                    x={curveMidX - 48}
                    y={curveMidY + 12}
                    width="96"
                    height="30"
                    rx="6"
                    fill="oklch(0.18 0.02 270 / 95%)"
                    stroke="oklch(1 0 0 / 10%)"
                  />
                  <text x={curveMidX} y={curveMidY + 26} textAnchor="middle" className="text-[9px] fill-muted-foreground">
                    紧密 {edge.strength} | 好感 {edge.sentiment} | 信任 {edge.trust}
                  </text>
                  <rect
                    x={curveMidX - 40}
                    y={curveMidY + 30}
                    width="80"
                    height="3"
                    rx="1.5"
                    fill="oklch(0.3 0 0)"
                  />
                  <rect
                    x={curveMidX - 40}
                    y={curveMidY + 30}
                    width={edge.strength * 0.8}
                    height="3"
                    rx="1.5"
                    fill={sentimentColor(edge.sentiment)}
                  />
                </g>
              </g>
            )}
          </g>
        );
      })}

      {/* Nodes */}
      {simulatedNodes.map(node => {
        const isSelected = selectedNodeId === node.id;
        const isHovered = hoveredNode === node.id;
        const isDragging = dragNodeState === node.id;
        const hasEdges = edges.some(e => e.source === node.id || e.target === node.id);
        const nodeColor = hasEdges ? 'var(--mood)' : 'oklch(0.5 0 0)';
        const nodeRadius = 22;

        return (
          <g
            key={node.id}
            data-node-id={node.id}
            transform={`translate(${node.x}, ${node.y})`}
            className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
            onMouseEnter={() => setHoveredNode(node.id)}
            onMouseLeave={() => { if (!isDragging) setHoveredNode(null); }}
            onClick={(e) => { if (!isDragging) onNodeClick?.(node); }}
            onMouseDown={(e) => handleMouseDown(node.id, e)}
          >
            {/* Selection ring */}
            {(isSelected || isHovered) && (
              <circle
                r={nodeRadius + 6}
                fill="none"
                stroke={nodeColor}
                strokeWidth="2"
                opacity="0.4"
                filter="url(#glow)"
              />
            )}

            {/* Outer ring */}
            <circle
              r={nodeRadius + 2}
              fill="none"
              stroke={nodeColor}
              strokeWidth={isSelected ? 2.5 : 1}
              opacity={0.5}
            />

            {/* Node background */}
            <circle
              r={nodeRadius}
              fill="url(#nodeGrad)"
              stroke={nodeColor}
              strokeWidth={isSelected ? 2 : 1.5}
              filter="url(#shadow)"
            />

            {/* Character initial */}
            <text
              textAnchor="middle"
              y="1"
              className="text-sm font-bold pointer-events-none select-none"
              fill="var(--mood)"
              dominantBaseline="middle"
            >
              {node.name.charAt(0)}
            </text>

            {/* Name label */}
            <text
              textAnchor="middle"
              y={nodeRadius + 14}
              className="text-[11px] font-medium pointer-events-none select-none"
              fill="var(--foreground)"
            >
              {node.name}
            </text>

            {/* Relationship count badge */}
            {hasEdges && (() => {
              const relCount = edges.filter(e => e.source === node.id || e.target === node.id).length;
              return (
                <g>
                  <circle
                    cx={nodeRadius - 4}
                    cy={-(nodeRadius - 4)}
                    r="8"
                    fill="var(--mood)"
                    opacity="0.9"
                  />
                  <text
                    x={nodeRadius - 4}
                    y={-(nodeRadius - 7)}
                    textAnchor="middle"
                    className="text-[7px] font-bold fill-white pointer-events-none select-none"
                  >
                    {relCount}
                  </text>
                </g>
              );
            })()}
          </g>
        );
      })}

      {/* Legend */}
      <g transform={`translate(16, ${VIEW_H - 16 - Object.keys(REL_COLORS).length * 16})`}>
        <rect
          x="-6"
          y="-6"
          width="116"
          height={Object.keys(REL_COLORS).length * 16 + 12}
          rx="8"
          fill="oklch(0.18 0.02 270 / 90%)"
          stroke="oklch(1 0 0 / 8%)"
        />
        {Object.entries(REL_COLORS).map(([type, color], i) => (
          <g key={type} transform={`translate(8, ${i * 16 + 8})`}>
            <line x1="0" y1="5" x2="16" y2="5" stroke={color} strokeWidth="2" />
            <text x="22" y="9" className="text-[9px] fill-muted-foreground select-none">
              {REL_LABELS[type]}
            </text>
          </g>
        ))}
      </g>

      {/* Direction legend */}
      <g transform={`translate(16, 16)`}>
        <rect
          x="-6"
          y="-6"
          width="100"
          height="28"
          rx="8"
          fill="oklch(0.18 0.02 270 / 90%)"
          stroke="oklch(1 0 0 / 8%)"
        />
        <g transform="translate(8, 10)">
          <line x1="0" y1="4" x2="14" y2="4" stroke="oklch(0.6 0 0)" strokeWidth="1.5" markerEnd="url(#arrow-default)" />
          <text x="20" y="8" className="text-[9px] fill-muted-foreground select-none">A → B</text>
        </g>
      </g>
    </svg>
  );
}
