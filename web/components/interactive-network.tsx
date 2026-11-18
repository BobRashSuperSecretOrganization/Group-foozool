"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type NetworkNode = {
  id: string;
  name: string;
  weight: number;
  community: number | null;
  x?: number;
  y?: number;
};

type NetworkEdge = {
  source: string;
  target: string;
  weight: number;
};

const nodeColors = ["#1a1a19", "#4d4d4a", "#71716d", "#969691", "#b8b8b2", "#d2d2cc"];

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0) / 4294967295;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function InteractiveNetwork({
  nodes,
  edges,
  label,
  selectedId,
  onSelect,
}: {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  label: string;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const hoveredRef = useRef<string | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const maxWeight = useMemo(() => Math.max(...nodes.map((node) => node.weight), 1), [nodes]);
  const labelThreshold = maxWeight * 0.06;

  useEffect(() => {
    selectedRef.current = selectedId;
    invalidateRef.current?.();
  }, [selectedId]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || !nodes.length) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 2000);
    camera.position.set(0, 0, 680);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: window.devicePixelRatio <= 1.5,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.25 : 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minDistance = 180;
    controls.maxDistance = 1100;
    controls.rotateSpeed = 0.42;
    controls.zoomSpeed = 0.72;

    scene.add(new THREE.AmbientLight("#ffffff", 2.2));
    const keyLight = new THREE.DirectionalLight("#ffffff", 3.2);
    keyLight.position.set(-240, 320, 520);
    scene.add(keyLight);

    const graph = new THREE.Group();
    scene.add(graph);

    const nodePositions = new Map<string, THREE.Vector3>();
    const neighborMap = new Map<string, Set<string>>();
    const nodeGeometry = new THREE.SphereGeometry(1, 16, 12);
    const nodeMaterial = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.88,
      metalness: 0,
      flatShading: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      emissive: "#ffffff",
      emissiveIntensity: 0.015,
    });
    nodeMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float instanceAlpha;\nvarying float vInstanceAlpha;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInstanceAlpha = instanceAlpha;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vInstanceAlpha;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vInstanceAlpha;");
    };
    const nodeMesh = new THREE.InstancedMesh(nodeGeometry, nodeMaterial, nodes.length);
    nodeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const nodeAlpha = new THREE.InstancedBufferAttribute(new Float32Array(nodes.length), 1);
    nodeGeometry.setAttribute("instanceAlpha", nodeAlpha);
    const nodeEntries: { id: string; node: NetworkNode; position: THREE.Vector3; baseRadius: number }[] = [];
    const nodeMatrix = new THREE.Matrix4();
    const nodeQuaternion = new THREE.Quaternion();
    const nodeScale = new THREE.Vector3();

    nodes.forEach((node, index) => {
      const x = node.x === undefined ? Math.cos((index / nodes.length) * Math.PI * 2) * 270 : (node.x - 500) * 0.72;
      const y = node.y === undefined ? Math.sin((index / nodes.length) * Math.PI * 2) * 200 : -(node.y - 280) * 0.72;
      const z = (hash(`${node.id}:depth`) - 0.5) * 250 + (node.community ?? 0) * 7;
      const position = new THREE.Vector3(x, y, z);
      nodePositions.set(node.id, position);

      const radius = 5 + 16 * Math.sqrt(node.weight / maxWeight);
      const color = new THREE.Color(nodeColors[Math.min(nodeColors.length - 1, Math.max(0, Math.round(5 - (node.weight / maxWeight) * 5)))]);
      nodeMesh.setColorAt(index, color);
      nodeAlpha.array[index] = 0.9;
      nodeScale.setScalar(radius);
      nodeMatrix.compose(position, nodeQuaternion, nodeScale);
      nodeMesh.setMatrixAt(index, nodeMatrix);
      nodeEntries.push({ id: node.id, node, position, baseRadius: radius });
    });
    nodeMesh.instanceMatrix.needsUpdate = true;
    if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    nodeAlpha.needsUpdate = true;
    graph.add(nodeMesh);

    const edgePoints: number[] = [];
    const edgePairs: { source: string; target: string; points: [number, number, number, number, number, number] }[] = [];
    edges.forEach((edge) => {
      const source = nodePositions.get(edge.source);
      const target = nodePositions.get(edge.target);
      if (!source || !target) return;
      edgePoints.push(source.x, source.y, source.z, target.x, target.y, target.z);
      edgePairs.push({ source: edge.source, target: edge.target, points: [source.x, source.y, source.z, target.x, target.y, target.z] });
      if (!neighborMap.has(edge.source)) neighborMap.set(edge.source, new Set());
      if (!neighborMap.has(edge.target)) neighborMap.set(edge.target, new Set());
      neighborMap.get(edge.source)?.add(edge.target);
      neighborMap.get(edge.target)?.add(edge.source);
    });

    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute("position", new THREE.Float32BufferAttribute(edgePoints, 3));
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: "#5c5c58",
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    const edgeLines = new THREE.LineSegments(edgeGeometry, edgeMaterial);
    graph.add(edgeLines);
    const selectedEdgeGeometry = new THREE.BufferGeometry();
    const selectedEdgePosition = new THREE.Float32BufferAttribute(new Float32Array(Math.max(edgePairs.length * 6, 6)), 3);
    selectedEdgeGeometry.setAttribute("position", selectedEdgePosition);
    selectedEdgeGeometry.setDrawRange(0, 0);
    const selectedEdgeMaterial = new THREE.LineBasicMaterial({
      color: "#1a1a19",
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const selectedEdgeLines = new THREE.LineSegments(selectedEdgeGeometry, selectedEdgeMaterial);
    selectedEdgeLines.visible = false;
    graph.add(selectedEdgeLines);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pointerDown = new THREE.Vector2();
    const worldPoint = new THREE.Vector3();
    let animationFrame = 0;
    let pointerMoved = false;
    let overlayDirty = true;
    let lastFocusId: string | null | undefined;
    let lastSelectionId: string | null | undefined;
    let rendering = false;
    let focusAnimation: {
      fromCamera: THREE.Vector3;
      fromTarget: THREE.Vector3;
      toCamera: THREE.Vector3;
      toTarget: THREE.Vector3;
      startedAt: number;
    } | null = null;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      overlayDirty = true;
    };

    const updatePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const intersectNode = () => {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(nodeMesh, false)[0];
      return hit?.instanceId === undefined ? undefined : nodeEntries[hit.instanceId];
    };

    const focusNode = (id: string | null) => {
      if (lastSelectionId === id) return;
      lastSelectionId = id;
      if (!id) {
        focusAnimation = null;
        return;
      }
      const entry = nodeEntries.find((item) => item.id === id);
      if (!entry) return;
      const offset = camera.position.clone().sub(controls.target);
      if (offset.lengthSq() < 1) offset.set(0, 0, 1);
      offset.setLength(clamp(offset.length(), controls.minDistance, controls.maxDistance));
      focusAnimation = {
        fromCamera: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toCamera: entry.position.clone().add(offset),
        toTarget: entry.position.clone(),
        startedAt: performance.now(),
      };
    };

    const updateFocus = (time: number) => {
      if (!focusAnimation) return false;
      const progress = clamp((time - focusAnimation.startedAt) / 720, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      camera.position.lerpVectors(focusAnimation.fromCamera, focusAnimation.toCamera, eased);
      controls.target.lerpVectors(focusAnimation.fromTarget, focusAnimation.toTarget, eased);
      if (progress === 1) focusAnimation = null;
      return true;
    };

    const updateOverlay = () => {
      const rect = stage.getBoundingClientRect();
      const activeId = selectedRef.current;
      const hovered = hoveredRef.current;
      const focusId = activeId ?? hovered;
      focusNode(activeId ?? null);
      const alphaArray = nodeAlpha.array as Float32Array;
      let matrixDirty = false;
      nodeEntries.forEach((entry, index) => {
        const distance = entry.position.distanceTo(camera.position);
        const depthOpacity = clamp(1.08 - Math.max(distance - 420, 0) / 900, 0.42, 0.96);
        const id = entry.id;
        const active = id === focusId;
        const related = focusId ? neighborMap.get(focusId)?.has(id) : false;
        const opacity = active ? 1 : related ? Math.max(depthOpacity, 0.78) : focusId ? depthOpacity * 0.2 : depthOpacity;
        if (alphaArray[index] !== opacity) {
          alphaArray[index] = opacity;
          nodeAlpha.needsUpdate = true;
        }
        nodeScale.setScalar(entry.baseRadius * (active ? 1.16 : related ? 1.05 : 1));
        nodeMatrix.compose(entry.position, nodeQuaternion, nodeScale);
        nodeMesh.setMatrixAt(index, nodeMatrix);
        matrixDirty = true;

        const element = labelRefs.current.get(id);
        if (!element) return;
        worldPoint.copy(entry.position);
        graph.localToWorld(worldPoint);
        worldPoint.project(camera);
        const x = (worldPoint.x * 0.5 + 0.5) * rect.width;
        const y = (-worldPoint.y * 0.5 + 0.5) * rect.height;
        const visible = entry.node.weight >= labelThreshold || id === focusId || related;
        element.style.display = visible ? "inline-flex" : "none";
        element.style.opacity = active ? "1" : related ? "0.88" : focusId ? "0.16" : String(clamp(depthOpacity + 0.08, 0.25, 0.9));
        element.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      });
      if (matrixDirty) nodeMesh.instanceMatrix.needsUpdate = true;
      if (lastFocusId !== focusId) {
        let selectedCount = 0;
        edgePairs.forEach((edge) => {
          if (!focusId || (edge.source !== focusId && edge.target !== focusId)) return;
          selectedEdgePosition.array.set(edge.points, selectedCount * 6);
          selectedCount += 1;
        });
        selectedEdgeGeometry.setDrawRange(0, selectedCount * 2);
        selectedEdgeLines.visible = selectedCount > 0;
        selectedEdgePosition.needsUpdate = true;
        lastFocusId = focusId;
      }
    };

    const invalidate = () => {
      overlayDirty = true;
      if (!animationFrame && !rendering) animationFrame = window.requestAnimationFrame(render);
    };

    function render() {
      animationFrame = 0;
      rendering = true;
      const focusing = updateFocus(performance.now());
      const controlsChanged = controls.update();
      if (overlayDirty || controlsChanged || focusing) {
        updateOverlay();
        renderer.render(scene, camera);
        overlayDirty = false;
      }
      rendering = false;
      if (controlsChanged || focusing) animationFrame = window.requestAnimationFrame(render);
    };
    invalidateRef.current = invalidate;
    controls.addEventListener("change", invalidate);

    const onPointerDown = (event: PointerEvent) => {
      pointerDown.set(event.clientX, event.clientY);
      pointerMoved = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) pointerMoved = true;
      updatePointer(event);
      const node = intersectNode();
      const id = node?.id ?? null;
      if (id !== hoveredRef.current) {
        hoveredRef.current = id;
        setHoveredId(id);
        invalidate();
      }
      canvas.style.cursor = node ? "pointer" : pointerMoved ? "grabbing" : "grab";
    };

    const onPointerUp = (event: PointerEvent) => {
      if (pointerMoved) return;
      updatePointer(event);
      const node = intersectNode();
      if (node?.id) onSelectRef.current?.(node.id);
    };

    const onPointerLeave = () => {
      hoveredRef.current = null;
      setHoveredId(null);
      invalidate();
      canvas.style.cursor = "grab";
    };

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    resize();
    invalidate();

    return () => {
      invalidateRef.current = null;
      window.cancelAnimationFrame(animationFrame);
      observer.disconnect();
      controls.removeEventListener("change", invalidate);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      controls.dispose();
      nodeGeometry.dispose();
      nodeMaterial.dispose();
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      selectedEdgeGeometry.dispose();
      selectedEdgeMaterial.dispose();
      renderer.dispose();
    };
  }, [edges, labelThreshold, maxWeight, nodes]);

  return (
    <div className="network-visual network-3d-stage" ref={stageRef} role="application" aria-label={label}>
      <canvas ref={canvasRef} aria-describedby="network-3d-help" />
      <div className="network-3d-labels" aria-hidden="true">
        {nodes.map((node) => (
          <button
            className={`network-node-label ${node.id === selectedId ? "is-selected" : ""} ${node.id === hoveredId ? "is-hovered" : ""}`}
            key={node.id}
            ref={(element) => {
              if (element) labelRefs.current.set(node.id, element);
              else labelRefs.current.delete(node.id);
            }}
            onClick={() => onSelect?.(node.id)}
            tabIndex={-1}
          >
            {node.name}
          </button>
        ))}
      </div>
      <div className="network-3d-guide" id="network-3d-help">
        <span>Drag to orbit</span>
        <span>Scroll to zoom</span>
        <span>Click a node to inspect</span>
      </div>
    </div>
  );
}
