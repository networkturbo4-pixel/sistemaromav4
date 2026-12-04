import {
  AiBoardBlueprint,
  BgType,
  ConnectorMeta,
  ConnectorStyle,
  CUSTOM_FABRIC_PROPS,
  FrameInfo,
  STICKY_COLORS,
} from './whiteboardTypes';

export function generateWbId(prefix = 'obj'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ensureObjectId(obj: any): string {
  if (!obj) return '';
  if (!obj.wbId) {
    obj.wbId = generateWbId(obj.wbType || obj.type || 'obj');
  }
  return obj.wbId;
}

export function serializeCanvas(canvas: any): string {
  if (!canvas) return '{}';
  canvas.getObjects().forEach((o: any) => ensureObjectId(o));
  return JSON.stringify(canvas.toJSON(CUSTOM_FABRIC_PROPS));
}

export function serializeObject(obj: any): any {
  ensureObjectId(obj);
  return obj.toObject(CUSTOM_FABRIC_PROPS);
}

export function findObjectByWbId(canvas: any, wbId: string): any | null {
  if (!canvas || !wbId) return null;
  return canvas.getObjects().find((o: any) => o.wbId === wbId) || null;
}

// =============================================================================
// 1. FONDO INFINITO SINCRONIZADO CON ZOOM Y PAN (COMO MIRO)
// =============================================================================
export function drawInfiniteBackground(
  canvas: any,
  bgType: BgType,
  solidColor: string,
  isDark: boolean
): void {
  const ctx: CanvasRenderingContext2D | null = canvas?.getContext?.();
  if (!ctx) return;

  const width = canvas.getWidth();
  const height = canvas.getHeight();
  const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
  const zoom = vpt[0] || 1;
  const offsetX = vpt[4] || 0;
  const offsetY = vpt[5] || 0;

  const dpr = typeof canvas.getRetinaScaling === 'function' ? canvas.getRetinaScaling() : 1;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Base fill
  const baseBg =
    bgType === 'solid'
      ? solidColor
      : isDark
      ? '#0b1120'
      : '#f8fafc';
  ctx.fillStyle = baseBg;
  ctx.fillRect(0, 0, width, height);

  if (bgType !== 'solid') {
    // Adaptive grid step so dots/lines never get too dense when zoomed out
    let worldStep = 28;
    if (zoom < 0.35) worldStep = 112;
    else if (zoom < 0.7) worldStep = 56;
    const screenStep = worldStep * zoom;

    const startX = ((offsetX % screenStep) + screenStep) % screenStep;
    const startY = ((offsetY % screenStep) + screenStep) % screenStep;

    if (bgType === 'dots') {
      ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(148, 163, 184, 0.55)';
      const radius = Math.max(0.8, Math.min(2.2, 1.35 * Math.sqrt(zoom)));
      for (let x = startX; x < width; x += screenStep) {
        for (let y = startY; y < height; y += screenStep) {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (bgType === 'grid') {
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(203, 213, 225, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startX; x < width; x += screenStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height; y += screenStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    } else if (bgType === 'lines') {
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(203, 213, 225, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = startY; y < height; y += screenStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

// =============================================================================
// 2. GUÍAS INTELIGENTES DE ALINEACIÓN (SMART GUIDES & SNAP)
// =============================================================================
export function attachSmartGuides(canvas: any): () => void {
  let verticalGuides: number[] = [];
  let horizontalGuides: number[] = [];
  const SNAP_THRESHOLD = 7;

  const onObjectMoving = (e: any) => {
    const active = e.target;
    if (!active || active.wbType === 'connector') return;

    verticalGuides = [];
    horizontalGuides = [];

    const activeCenter = active.getCenterPoint();
    const activeW = active.getScaledWidth();
    const activeH = active.getScaledHeight();
    const activeLeft = activeCenter.x - activeW / 2;
    const activeRight = activeCenter.x + activeW / 2;
    const activeTop = activeCenter.y - activeH / 2;
    const activeBottom = activeCenter.y + activeH / 2;

    const others = canvas
      .getObjects()
      .filter((o: any) => o !== active && o.wbType !== 'connector' && o.visible !== false);

    let snapX: number | null = null;
    let snapY: number | null = null;

    for (const obj of others) {
      const c = obj.getCenterPoint();
      const w = obj.getScaledWidth();
      const h = obj.getScaledHeight();
      const left = c.x - w / 2;
      const right = c.x + w / 2;
      const top = c.y - h / 2;
      const bottom = c.y + h / 2;

      // Vertical alignment checks
      if (Math.abs(activeCenter.x - c.x) < SNAP_THRESHOLD) {
        snapX = c.x - activeCenter.x;
        verticalGuides.push(c.x);
      } else if (Math.abs(activeLeft - left) < SNAP_THRESHOLD) {
        snapX = left - activeLeft;
        verticalGuides.push(left);
      } else if (Math.abs(activeRight - right) < SNAP_THRESHOLD) {
        snapX = right - activeRight;
        verticalGuides.push(right);
      }

      // Horizontal alignment checks
      if (Math.abs(activeCenter.y - c.y) < SNAP_THRESHOLD) {
        snapY = c.y - activeCenter.y;
        horizontalGuides.push(c.y);
      } else if (Math.abs(activeTop - top) < SNAP_THRESHOLD) {
        snapY = top - activeTop;
        horizontalGuides.push(top);
      } else if (Math.abs(activeBottom - bottom) < SNAP_THRESHOLD) {
        snapY = bottom - activeBottom;
        horizontalGuides.push(bottom);
      }
    }

    if (snapX !== null) active.set('left', (active.left || 0) + snapX);
    if (snapY !== null) active.set('top', (active.top || 0) + snapY);
    if (snapX !== null || snapY !== null) active.setCoords();
  };

  const clearGuides = () => {
    if (verticalGuides.length || horizontalGuides.length) {
      verticalGuides = [];
      horizontalGuides = [];
      canvas.requestRenderAll();
    }
  };

  const onAfterRender = () => {
    if (!verticalGuides.length && !horizontalGuides.length) return;
    const ctx = canvas.getContext();
    if (!ctx) return;
    const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
    ctx.save();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    for (const wx of verticalGuides) {
      const sx = wx * vpt[0] + vpt[4];
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, canvas.getHeight());
      ctx.stroke();
    }
    for (const wy of horizontalGuides) {
      const sy = wy * vpt[3] + vpt[5];
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(canvas.getWidth(), sy);
      ctx.stroke();
    }
    ctx.restore();
  };

  canvas.on('object:moving', onObjectMoving);
  canvas.on('mouse:up', clearGuides);
  canvas.on('object:modified', clearGuides);
  canvas.on('after:render', onAfterRender);

  return () => {
    canvas.off('object:moving', onObjectMoving);
    canvas.off('mouse:up', clearGuides);
    canvas.off('object:modified', clearGuides);
    canvas.off('after:render', onAfterRender);
  };
}

// =============================================================================
// 3. CONECTORES INTELIGENTES (RECTA, CURVA BÉZIER, ORTOGONAL CON FLECHA)
// =============================================================================
function getAnchorPoints(obj: any): {
  top: { x: number; y: number };
  bottom: { x: number; y: number };
  left: { x: number; y: number };
  right: { x: number; y: number };
  center: { x: number; y: number };
} {
  const c = obj.getCenterPoint();
  const w = obj.getScaledWidth();
  const h = obj.getScaledHeight();
  return {
    top: { x: c.x, y: c.y - h / 2 },
    bottom: { x: c.x, y: c.y + h / 2 },
    left: { x: c.x - w / 2, y: c.y },
    right: { x: c.x + w / 2, y: c.y },
    center: { x: c.x, y: c.y },
  };
}

function pickBestPorts(fromObj: any, toObj: any): { p1: { x: number; y: number }; p2: { x: number; y: number }; dir: 'h' | 'v' } {
  const a = getAnchorPoints(fromObj);
  const b = getAnchorPoints(toObj);
  const dx = b.center.x - a.center.x;
  const dy = b.center.y - a.center.y;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { p1: a.right, p2: b.left, dir: 'h' }
      : { p1: a.left, p2: b.right, dir: 'h' };
  }
  return dy >= 0
    ? { p1: a.bottom, p2: b.top, dir: 'v' }
    : { p1: a.top, p2: b.bottom, dir: 'v' };
}

function buildConnectorPathData(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  style: ConnectorStyle,
  dir: 'h' | 'v'
): { svgPath: string; arrowAngle: number; mid: { x: number; y: number } } {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (style === 'curved') {
    const offset = Math.max(40, Math.hypot(dx, dy) * 0.35);
    const cp1 = dir === 'h'
      ? { x: p1.x + (dx >= 0 ? offset : -offset), y: p1.y }
      : { x: p1.x, y: p1.y + (dy >= 0 ? offset : -offset) };
    const cp2 = dir === 'h'
      ? { x: p2.x - (dx >= 0 ? offset : -offset), y: p2.y }
      : { x: p2.x, y: p2.y - (dy >= 0 ? offset : -offset) };
    const svgPath = `M ${p1.x} ${p1.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${p2.x} ${p2.y}`;
    const angle = (Math.atan2(p2.y - cp2.y, p2.x - cp2.x) * 180) / Math.PI;
    const mid = {
      x: 0.125 * p1.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * p2.x,
      y: 0.125 * p1.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * p2.y,
    };
    return { svgPath, arrowAngle: angle, mid };
  }

  if (style === 'elbow') {
    if (dir === 'h') {
      const mx = p1.x + dx / 2;
      const svgPath = `M ${p1.x} ${p1.y} L ${mx} ${p1.y} L ${mx} ${p2.y} L ${p2.x} ${p2.y}`;
      const angle = dx >= 0 ? 0 : 180;
      return { svgPath, arrowAngle: angle, mid: { x: mx, y: (p1.y + p2.y) / 2 } };
    }
    const my = p1.y + dy / 2;
    const svgPath = `M ${p1.x} ${p1.y} L ${p1.x} ${my} L ${p2.x} ${my} L ${p2.x} ${p2.y}`;
    const angle = dy >= 0 ? 90 : -90;
    return { svgPath, arrowAngle: angle, mid: { x: (p1.x + p2.x) / 2, y: my } };
  }

  // straight
  const svgPath = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { svgPath, arrowAngle: angle, mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 } };
}

export function createSmartConnector(
  canvas: any,
  fabric: any,
  fromObj: any,
  toObj: any,
  options?: Partial<ConnectorMeta>,
  existingWbId?: string
): any | null {
  if (!canvas || !fabric || !fromObj || !toObj || fromObj === toObj) return null;

  const fromId = ensureObjectId(fromObj);
  const toId = ensureObjectId(toObj);
  const style: ConnectorStyle = options?.style || 'curved';
  const color = options?.color || '#6366f1';
  const strokeWidth = options?.strokeWidth || 2.5;
  const dashed = Boolean(options?.dashed);
  const label = options?.label || '';

  const { p1, p2, dir } = pickBestPorts(fromObj, toObj);
  const { svgPath, arrowAngle, mid } = buildConnectorPathData(p1, p2, style, dir);

  const pathObj = new fabric.Path(svgPath, {
    fill: '',
    stroke: color,
    strokeWidth,
    strokeLineCap: 'round',
    strokeLineJoin: 'round',
    strokeDashArray: dashed ? [8, 6] : undefined,
    objectCaching: false,
  });

  const head = new fabric.Triangle({
    width: 12,
    height: 14,
    fill: color,
    left: p2.x,
    top: p2.y,
    angle: arrowAngle + 90,
    originX: 'center',
    originY: 'center',
  });

  const parts: any[] = [pathObj, head];

  if (label) {
    const lblText = new fabric.Text(label, {
      fontSize: 12,
      fontFamily: 'Inter, sans-serif',
      fontWeight: '600',
      fill: '#334155',
      originX: 'center',
      originY: 'center',
      left: mid.x,
      top: mid.y,
    });
    const lblBg = new fabric.Rect({
      width: (lblText.width || 40) + 16,
      height: (lblText.height || 16) + 8,
      fill: '#ffffff',
      stroke: color,
      strokeWidth: 1,
      rx: 8,
      ry: 8,
      originX: 'center',
      originY: 'center',
      left: mid.x,
      top: mid.y,
    });
    parts.push(lblBg, lblText);
  }

  const group = new fabric.Group(parts, {
    selectable: true,
    hasControls: false,
    lockMovementX: true,
    lockMovementY: true,
    hoverCursor: 'pointer',
    objectCaching: false,
  });

  group.wbId = existingWbId || generateWbId('conn');
  group.wbType = 'connector';
  group.wbConnector = {
    fromId,
    toId,
    style,
    color,
    strokeWidth,
    dashed,
    label,
  } as ConnectorMeta;

  canvas.add(group);
  canvas.sendToBack(group);
  // Keep frames behind connectors
  canvas.getObjects().forEach((o: any) => {
    if (o.isFrame || o.wbType === 'frame') {
      canvas.sendToBack(o);
    }
  });
  return group;
}

export function updateConnectorsForObject(canvas: any, fabric: any, movedObj: any): void {
  if (!canvas || !fabric || !movedObj) return;
  const movedId = movedObj.wbId;
  if (!movedId) return;

  const connectors = canvas
    .getObjects()
    .filter(
      (o: any) =>
        o.wbType === 'connector' &&
        o.wbConnector &&
        (o.wbConnector.fromId === movedId || o.wbConnector.toId === movedId)
    );

  if (connectors.length === 0) return;

  for (const conn of connectors) {
    const meta: ConnectorMeta = conn.wbConnector;
    const fromObj = findObjectByWbId(canvas, meta.fromId);
    const toObj = findObjectByWbId(canvas, meta.toId);
    const wbId = conn.wbId;
    canvas.remove(conn);
    if (fromObj && toObj) {
      createSmartConnector(canvas, fabric, fromObj, toObj, meta, wbId);
    }
  }
  canvas.requestRenderAll();
}

export function recomputeAllConnectors(canvas: any, fabric: any): void {
  if (!canvas || !fabric) return;
  const connectors = canvas.getObjects().filter((o: any) => o.wbType === 'connector' && o.wbConnector);
  for (const conn of connectors) {
    const meta: ConnectorMeta = conn.wbConnector;
    const fromObj = findObjectByWbId(canvas, meta.fromId);
    const toObj = findObjectByWbId(canvas, meta.toId);
    const wbId = conn.wbId;
    canvas.remove(conn);
    if (fromObj && toObj) {
      createSmartConnector(canvas, fabric, fromObj, toObj, meta, wbId);
    }
  }
  canvas.requestRenderAll();
}

// =============================================================================
// 4. FRAMES CONTENEDORES REALES (ARRASTRAN LO QUE CONTIENEN + PRESENTACIÓN)
// =============================================================================
export function createRealFrame(
  canvas: any,
  fabric: any,
  center: { x: number; y: number },
  frameType: '16:9' | '1:1' | '9:16' | 'a4',
  customTitle?: string
): any {
  let w = 1280;
  let h = 720;
  let label = customTitle || 'Slide 16:9';

  if (frameType === '1:1') {
    w = 800;
    h = 800;
    label = customTitle || 'Post Cuadrado 1:1';
  } else if (frameType === '9:16') {
    w = 540;
    h = 960;
    label = customTitle || 'Story / Reel 9:16';
  } else if (frameType === 'a4') {
    w = 840;
    h = 1188;
    label = customTitle || 'Documento A4';
  }

  const frameRect = new fabric.Rect({
    left: center.x,
    top: center.y,
    width: w,
    height: h,
    fill: '#ffffff',
    stroke: '#94a3b8',
    strokeWidth: 2,
    strokeDashArray: [8, 6],
    originX: 'center',
    originY: 'center',
    rx: 14,
    ry: 14,
    shadow: new fabric.Shadow({
      color: 'rgba(15, 23, 42, 0.08)',
      blur: 24,
      offsetY: 8,
    }),
  });

  frameRect.wbId = generateWbId('frame');
  frameRect.wbType = 'frame';
  frameRect.isFrame = true;
  frameRect.wbFrameTitle = label;

  canvas.add(frameRect);
  canvas.sendToBack(frameRect);
  canvas.setActiveObject(frameRect);
  canvas.renderAll();
  return frameRect;
}

export function getCanvasFrames(canvas: any): FrameInfo[] {
  if (!canvas) return [];
  const frames: FrameInfo[] = [];
  let idx = 1;
  for (const obj of canvas.getObjects()) {
    if (obj.isFrame || obj.wbType === 'frame') {
      ensureObjectId(obj);
      const c = obj.getCenterPoint();
      const w = obj.getScaledWidth();
      const h = obj.getScaledHeight();
      frames.push({
        wbId: obj.wbId,
        title: obj.wbFrameTitle || `Marco ${idx}`,
        left: c.x - w / 2,
        top: c.y - h / 2,
        width: w,
        height: h,
        obj,
      });
      idx++;
    }
  }
  return frames;
}

export function attachFrameContainment(canvas: any, fabric: any): () => void {
  let draggedFrame: any = null;
  let lastFramePos = { x: 0, y: 0 };
  let containedObjects: any[] = [];

  const onMouseDown = (opt: any) => {
    const target = opt.target;
    if (!target || !(target.isFrame || target.wbType === 'frame')) {
      draggedFrame = null;
      containedObjects = [];
      return;
    }

    draggedFrame = target;
    lastFramePos = { x: target.left || 0, y: target.top || 0 };

    const fc = target.getCenterPoint();
    const fw = target.getScaledWidth();
    const fh = target.getScaledHeight();
    const fLeft = fc.x - fw / 2;
    const fRight = fc.x + fw / 2;
    const fTop = fc.y - fh / 2;
    const fBottom = fc.y + fh / 2;

    containedObjects = canvas.getObjects().filter((o: any) => {
      if (o === target || o.isFrame || o.wbType === 'frame' || o.wbType === 'connector') return false;
      const oc = o.getCenterPoint();
      return oc.x >= fLeft && oc.x <= fRight && oc.y >= fTop && oc.y <= fBottom;
    });
  };

  const onObjectMoving = (e: any) => {
    if (!draggedFrame || e.target !== draggedFrame) return;
    const dx = (draggedFrame.left || 0) - lastFramePos.x;
    const dy = (draggedFrame.top || 0) - lastFramePos.y;
    lastFramePos = { x: draggedFrame.left || 0, y: draggedFrame.top || 0 };

    if (dx === 0 && dy === 0) return;
    for (const child of containedObjects) {
      child.left = (child.left || 0) + dx;
      child.top = (child.top || 0) + dy;
      child.setCoords();
      updateConnectorsForObject(canvas, fabric, child);
    }
  };

  const onMouseUp = () => {
    draggedFrame = null;
    containedObjects = [];
  };

  // Draw frame titles cleanly above each frame
  const onAfterRender = () => {
    const ctx = canvas.getContext();
    if (!ctx) return;
    const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
    const frames = getCanvasFrames(canvas);
    if (!frames.length) return;

    ctx.save();
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    for (const f of frames) {
      const sx = f.left * vpt[0] + vpt[4];
      const sy = f.top * vpt[3] + vpt[5] - 10;
      const text = f.title;
      const tw = ctx.measureText(text).width;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect?.(sx, sy - 16, tw + 16, 22, 6);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, sx + 8, sy - 1);
    }
    ctx.restore();
  };

  canvas.on('mouse:down', onMouseDown);
  canvas.on('object:moving', onObjectMoving);
  canvas.on('mouse:up', onMouseUp);
  canvas.on('after:render', onAfterRender);

  return () => {
    canvas.off('mouse:down', onMouseDown);
    canvas.off('object:moving', onObjectMoving);
    canvas.off('mouse:up', onMouseUp);
    canvas.off('after:render', onAfterRender);
  };
}

export function focusOnBounds(
  canvas: any,
  bounds: { left: number; top: number; width: number; height: number },
  padding = 60
): number {
  const cw = canvas.getWidth();
  const ch = canvas.getHeight();
  const scaleX = cw / (bounds.width + padding * 2);
  const scaleY = ch / (bounds.height + padding * 2);
  const newZoom = Math.max(0.15, Math.min(2.5, Math.min(scaleX, scaleY)));
  const cx = bounds.left + bounds.width / 2;
  const cy = bounds.top + bounds.height / 2;
  canvas.setViewportTransform([newZoom, 0, 0, newZoom, cw / 2 - cx * newZoom, ch / 2 - cy * newZoom]);
  canvas.requestRenderAll();
  return Math.round(newZoom * 100);
}

// =============================================================================
// 5. NODOS DE MAPA MENTAL & FORMAS CON TEXTO INTERNO EDITABLE
// =============================================================================
export function createMindMapNode(
  canvas: any,
  fabric: any,
  pos: { x: number; y: number },
  text = 'Idea Central',
  color = '#7c3aed',
  depth = 0,
  parentId?: string
): any {
  const isRoot = depth === 0;
  const width = isRoot ? 210 : 175;
  const height = isRoot ? 66 : 54;

  const rect = new fabric.Rect({
    width,
    height,
    fill: isRoot ? color : '#ffffff',
    stroke: color,
    strokeWidth: isRoot ? 0 : 2.5,
    rx: isRoot ? 33 : 16,
    ry: isRoot ? 33 : 16,
    originX: 'center',
    originY: 'center',
    shadow: new fabric.Shadow({
      color: 'rgba(15, 23, 42, 0.12)',
      blur: 14,
      offsetY: 5,
    }),
  });

  const label = new fabric.Textbox(text, {
    width: width - 24,
    fontSize: isRoot ? 16 : 14,
    fontFamily: 'Inter, sans-serif',
    fontWeight: isRoot ? '700' : '600',
    fill: isRoot ? '#ffffff' : '#0f172a',
    textAlign: 'center',
    originX: 'center',
    originY: 'center',
  });

  const group = new fabric.Group([rect, label], {
    left: pos.x,
    top: pos.y,
    originX: 'center',
    originY: 'center',
    subTargetCheck: true,
  });

  group.wbId = generateWbId('mm');
  group.wbType = 'mindmap';
  group.wbMindMapRoot = isRoot;
  group.wbMindMapParentId = parentId || null;
  group.wbMindMapDepth = depth;

  canvas.add(group);
  return group;
}

export function addMindMapChildBranch(
  canvas: any,
  fabric: any,
  parentNode: any,
  paletteColor?: string
): any {
  const parentId = ensureObjectId(parentNode);
  const existingChildren = canvas
    .getObjects()
    .filter((o: any) => o.wbType === 'mindmap' && o.wbMindMapParentId === parentId);

  const colors = ['#2563eb', '#059669', '#d97706', '#db2777', '#7c3aed', '#0891b2'];
  const color = paletteColor || colors[existingChildren.length % colors.length];
  const depth = (parentNode.wbMindMapDepth || 0) + 1;
  const pCenter = parentNode.getCenterPoint();

  const direction = depth === 1 && existingChildren.length % 2 === 1 ? -1 : 1;
  const offsetY = (Math.floor(existingChildren.length / (depth === 1 ? 2 : 1)) - 0.5) * 90;
  const pos = {
    x: pCenter.x + direction * 260,
    y: pCenter.y + offsetY,
  };

  const child = createMindMapNode(canvas, fabric, pos, 'Nueva rama...', color, depth, parentId);
  createSmartConnector(canvas, fabric, parentNode, child, {
    style: 'curved',
    color,
    strokeWidth: 2.5,
  });

  canvas.setActiveObject(child);
  canvas.requestRenderAll();
  return child;
}

// =============================================================================
// 6. ALINEACIÓN, DISTRIBUCIÓN, TIDY-UP, BLOQUEO Y GRUPOS
// =============================================================================
export function toggleLockObject(canvas: any, obj: any): boolean {
  if (!obj) return false;
  const nextLocked = !obj.wbLocked;
  obj.wbLocked = nextLocked;
  obj.set({
    lockMovementX: nextLocked,
    lockMovementY: nextLocked,
    lockScalingX: nextLocked,
    lockScalingY: nextLocked,
    lockRotation: nextLocked,
    hasControls: !nextLocked,
  });
  canvas.requestRenderAll();
  return nextLocked;
}

export function alignSelectedObjects(
  canvas: any,
  direction: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
): void {
  const active = canvas?.getActiveObject();
  if (!active || active.type !== 'activeSelection') return;
  const objs = active.getObjects();
  if (objs.length < 2) return;

  const groupW = active.width || 0;
  const groupH = active.height || 0;

  objs.forEach((o: any) => {
    const ow = o.getScaledWidth();
    const oh = o.getScaledHeight();
    if (direction === 'left') o.set('left', -groupW / 2 + (o.originX === 'center' ? ow / 2 : 0));
    if (direction === 'center') o.set('left', o.originX === 'center' ? 0 : -ow / 2);
    if (direction === 'right') o.set('left', groupW / 2 - (o.originX === 'center' ? ow / 2 : ow));
    if (direction === 'top') o.set('top', -groupH / 2 + (o.originY === 'center' ? oh / 2 : 0));
    if (direction === 'middle') o.set('top', o.originY === 'center' ? 0 : -oh / 2);
    if (direction === 'bottom') o.set('top', groupH / 2 - (o.originY === 'center' ? oh / 2 : oh));
    o.setCoords();
  });
  active.setCoords();
  canvas.requestRenderAll();
}

export function tidyUpSelectionGrid(canvas: any): void {
  const active = canvas?.getActiveObject();
  if (!active || active.type !== 'activeSelection') return;
  const objs = [...active.getObjects()];
  if (objs.length < 2) return;

  canvas.discardActiveObject();
  const cols = Math.ceil(Math.sqrt(objs.length));
  const gap = 24;
  const startLeft = Math.min(...objs.map((o: any) => o.left || 0));
  const startTop = Math.min(...objs.map((o: any) => o.top || 0));
  const cellW = Math.max(...objs.map((o: any) => o.getScaledWidth())) + gap;
  const cellH = Math.max(...objs.map((o: any) => o.getScaledHeight())) + gap;

  objs.forEach((o: any, i: number) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    o.set({
      left: startLeft + col * cellW,
      top: startTop + row * cellH,
    });
    o.setCoords();
  });

  canvas.requestRenderAll();
}

// =============================================================================
// 7. MINIMAPA INTERACTIVO REAL (WORLD BOUNDS + VIEWPORT RECT)
// =============================================================================
export interface MinimapTransform {
  minX: number;
  minY: number;
  scale: number;
  padX: number;
  padY: number;
}

export function renderInteractiveMinimap(
  canvas: any,
  miniCanvas: HTMLCanvasElement | null,
  isDark: boolean
): MinimapTransform | null {
  if (!canvas || !miniCanvas) return null;
  const ctx = miniCanvas.getContext('2d');
  if (!ctx) return null;

  const miniW = (miniCanvas.width = 180);
  const miniH = (miniCanvas.height = 112);

  ctx.clearRect(0, 0, miniW, miniH);
  ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
  ctx.fillRect(0, 0, miniW, miniH);

  const vpt = canvas.viewportTransform || [1, 0, 0, 1, 0, 0];
  const zoom = vpt[0] || 1;
  const viewLeft = -vpt[4] / zoom;
  const viewTop = -vpt[5] / zoom;
  const viewW = canvas.getWidth() / zoom;
  const viewH = canvas.getHeight() / zoom;

  let minX = viewLeft;
  let minY = viewTop;
  let maxX = viewLeft + viewW;
  let maxY = viewTop + viewH;

  const objects = canvas.getObjects();
  for (const obj of objects) {
    const c = obj.getCenterPoint();
    const w = obj.getScaledWidth();
    const h = obj.getScaledHeight();
    minX = Math.min(minX, c.x - w / 2);
    minY = Math.min(minY, c.y - h / 2);
    maxX = Math.max(maxX, c.x + w / 2);
    maxY = Math.max(maxY, c.y + h / 2);
  }

  const worldPad = 240;
  minX -= worldPad;
  minY -= worldPad;
  maxX += worldPad;
  maxY += worldPad;

  const worldW = Math.max(100, maxX - minX);
  const worldH = Math.max(100, maxY - minY);
  const scale = Math.min((miniW - 12) / worldW, (miniH - 12) / worldH);
  const padX = (miniW - worldW * scale) / 2;
  const padY = (miniH - worldH * scale) / 2;

  for (const obj of objects) {
    const c = obj.getCenterPoint();
    const w = obj.getScaledWidth();
    const h = obj.getScaledHeight();
    const x = padX + (c.x - w / 2 - minX) * scale;
    const y = padY + (c.y - h / 2 - minY) * scale;
    const rw = Math.max(2.5, w * scale);
    const rh = Math.max(2.5, h * scale);

    if (obj.isFrame || obj.wbType === 'frame') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, rw, rh);
    } else if (obj.isSticky) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x, y, rw, rh);
    } else if (obj.wbType === 'mindmap') {
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(x, y, rw, rh);
    } else {
      ctx.fillStyle = isDark ? '#64748b' : '#94a3b8';
      ctx.fillRect(x, y, rw, rh);
    }
  }

  // Draw current camera viewport
  const vx = padX + (viewLeft - minX) * scale;
  const vy = padY + (viewTop - minY) * scale;
  const vw = Math.max(8, viewW * scale);
  const vh = Math.max(8, viewH * scale);

  ctx.fillStyle = 'rgba(124, 58, 237, 0.14)';
  ctx.fillRect(vx, vy, vw, vh);
  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(vx, vy, vw, vh);

  return { minX, minY, scale, padX, padY };
}

// =============================================================================
// 8. RENDERIZADOR DE BLUEPRINTS DE IA EN EL LIENZO
// =============================================================================
export function renderAiBlueprintOnCanvas(
  canvas: any,
  fabric: any,
  blueprint: AiBoardBlueprint,
  center: { x: number; y: number }
): void {
  if (!canvas || !fabric || !blueprint?.nodes?.length) return;

  const nodeMap = new Map<string, any>();
  const colorLookup: Record<string, string> = {
    purple: '#7c3aed',
    blue: '#2563eb',
    green: '#059669',
    pink: '#db2777',
    orange: '#ea580c',
    yellow: '#ca8a04',
  };

  blueprint.nodes.forEach((n, idx) => {
    let x = center.x;
    let y = center.y;

    if (blueprint.mode === 'mindmap') {
      if (idx === 0) {
        x = center.x;
        y = center.y;
      } else {
        const total = blueprint.nodes.length - 1;
        const angle = ((idx - 1) / Math.max(1, total)) * Math.PI * 2;
        x = center.x + Math.cos(angle) * 300;
        y = center.y + Math.sin(angle) * 210;
      }
      const hex = colorLookup[n.color || 'purple'] || '#7c3aed';
      const node = createMindMapNode(canvas, fabric, { x, y }, n.label, hex, idx === 0 ? 0 : 1);
      nodeMap.set(n.id, node);
    } else if (blueprint.mode === 'brainstorm') {
      const cols = 3;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      x = center.x + (col - 1) * 220;
      y = center.y + (row - 0.5) * 215;

      const stickyColor =
        STICKY_COLORS.find((c) => c.id === n.color) || STICKY_COLORS[idx % STICKY_COLORS.length];
      const size = 190;
      const bgRect = new fabric.Rect({
        width: size,
        height: size,
        fill: stickyColor.bg,
        stroke: stickyColor.border,
        strokeWidth: 1,
        rx: 10,
        ry: 10,
        objectCaching: false,
        shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.12)', blur: 14, offsetY: 6 }),
      });
      const tape = new fabric.Rect({
        width: 52,
        height: 14,
        fill: stickyColor.tape,
        rx: 3,
        ry: 3,
        opacity: 0.85,
        top: 0,
        left: size / 2 - 26,
        objectCaching: false,
      });
      const stickyText = new fabric.Textbox(n.label, {
        width: size - 32,
        fontSize: 15,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '600',
        fill: stickyColor.text,
        top: 26,
        left: 16,
        splitByGrapheme: true,
        objectCaching: false,
      });
      const group = new fabric.Group([bgRect, tape, stickyText], {
        left: x,
        top: y,
        originX: 'center',
        originY: 'center',
        subTargetCheck: true,
        objectCaching: false,
      });
      group.wbId = generateWbId('sticky');
      group.isSticky = true;
      group.stickyBg = bgRect;
      group.stickyText = stickyText;
      canvas.add(group);
      nodeMap.set(n.id, group);
    } else {
      // flowchart or journey (left-to-right columns)
      const stepX = 250;
      const row = blueprint.mode === 'flowchart' && idx >= 4 ? 1 : 0;
      const col = blueprint.mode === 'flowchart' && idx >= 4 ? idx - 4 : idx;
      x = center.x + (col - 1.5) * stepX;
      y = center.y + row * 150;
      const hex = colorLookup[n.color || 'blue'] || '#2563eb';
      const node = createMindMapNode(canvas, fabric, { x, y }, n.label, hex, idx === 0 ? 0 : 1);
      nodeMap.set(n.id, node);
    }
  });

  // Connect edges with real smart connectors
  for (const edge of blueprint.edges || []) {
    const fromObj = nodeMap.get(edge.from);
    const toObj = nodeMap.get(edge.to);
    if (fromObj && toObj) {
      createSmartConnector(canvas, fabric, fromObj, toObj, {
        style: blueprint.mode === 'flowchart' ? 'elbow' : 'curved',
        color: '#6366f1',
        strokeWidth: 2.5,
        label: edge.label,
      });
    }
  }

  canvas.requestRenderAll();
}
