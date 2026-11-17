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
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const maxWeight = useMemo(() => Math.max(...nodes.map((node) => node.weight), 1), [nodes]);
  const labelThreshold = maxWeight * 0.06;

  useEffect(() => {
    selectedRef.current = selectedId;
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
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
    const nodeMeshes = new Map<string, THREE.Mesh>();
    const neighborMap = new Map<string, Set<string>>();
    const nodeGeometry = new THREE.SphereGeometry(1, 24, 16);

    nodes.forEach((node, index) => {
      const x = node.x === undefined ? Math.cos((index / nodes.length) * Math.PI * 2) * 270 : (node.x - 500) * 0.72;
      const y = node.y === undefined ? Math.sin((index / nodes.length) * Math.PI * 2) * 200 : -(node.y - 280) * 0.72;
      const z = (hash(`${node.id}:depth`) - 0.5) * 250 + (node.community ?? 0) * 7;
      const position = new THREE.Vector3(x, y, z);
      nodePositions.set(node.id, position);

      const color = nodeColors[Math.min(nodeColors.length - 1, Math.max(0, Math.round(5 - (node.weight / maxWeight) * 5)))];
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.88,
        metalness: 0,
        flatShading: true,
        transparent: true,
        opacity: 0.82,
        emissive: color,
        emissiveIntensity: 0.015,
      });
      const mesh = new THREE.Mesh(nodeGeometry, material);
      const radius = 5 + 16 * Math.sqrt(node.weight / maxWeight);
      mesh.scale.setScalar(radius);
      mesh.position.copy(position);
      mesh.userData.nodeId = node.id;
      graph.add(mesh);
      nodeMeshes.set(node.id, mesh);
    });

    const edgePoints: number[] = [];
    edges.forEach((edge) => {
      const source = nodePositions.get(edge.source);
      const target = nodePositions.get(edge.target);
      if (!source || !target) return;
      edgePoints.push(source.x, source.y, source.z, target.x, target.y, target.z);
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

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pointerDown = new THREE.Vector2();
    const worldPoint = new THREE.Vector3();
    let animationFrame = 0;
    let pointerMoved = false;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const updatePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const intersectNode = () => {
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects([...nodeMeshes.values()], false)[0]?.object as THREE.Mesh | undefined;
    };

    const updateOverlay = () => {
      const rect = stage.getBoundingClientRect();
      const activeId = selectedRef.current;
      const hovered = hoveredRef.current;
      nodeMeshes.forEach((mesh, id) => {
        const node = nodes.find((item) => item.id === id);
        const material = mesh.material as THREE.MeshStandardMaterial;
        const distance = mesh.position.distanceTo(camera.position);
        const depthOpacity = clamp(1.05 - Math.max(distance - 380, 0) / 850, 0.24, 0.92);
        const active = id === activeId || id === hovered;
        const related = activeId ? neighborMap.get(activeId)?.has(id) : false;
        material.opacity = active ? 1 : activeId && !related ? depthOpacity * 0.42 : depthOpacity;
        material.emissiveIntensity = active ? 0.1 : 0.015;
        mesh.scale.setScalar((5 + 16 * Math.sqrt((node?.weight ?? 0) / maxWeight)) * (active ? 1.13 : 1));

        const element = labelRefs.current.get(id);
        if (!element || !node) return;
        mesh.getWorldPosition(worldPoint);
        worldPoint.project(camera);
        const x = (worldPoint.x * 0.5 + 0.5) * rect.width;
        const y = (-worldPoint.y * 0.5 + 0.5) * rect.height;
        const visible = node.weight >= labelThreshold || id === activeId || id === hovered;
        element.style.display = visible ? "inline-flex" : "none";
        element.style.opacity = active ? "1" : activeId && !related ? "0.18" : String(clamp(depthOpacity + 0.08, 0.25, 0.9));
        element.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      });
    };

    const animate = (time: number) => {
      controls.update();
      graph.rotation.y = Math.sin(time * 0.00012) * 0.035;
      graph.rotation.x = Math.cos(time * 0.00009) * 0.018;
      updateOverlay();
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(animate);
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerDown.set(event.clientX, event.clientY);
      pointerMoved = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) pointerMoved = true;
      updatePointer(event);
      const node = intersectNode();
      const id = node?.userData.nodeId ?? null;
      if (id !== hoveredRef.current) {
        hoveredRef.current = id;
        setHoveredId(id);
      }
      canvas.style.cursor = node ? "pointer" : pointerMoved ? "grabbing" : "grab";
    };

    const onPointerUp = (event: PointerEvent) => {
      if (pointerMoved) return;
      updatePointer(event);
      const node = intersectNode();
      if (node?.userData.nodeId) onSelectRef.current?.(node.userData.nodeId);
    };

    const onPointerLeave = () => {
      hoveredRef.current = null;
      setHoveredId(null);
      canvas.style.cursor = "grab";
    };

    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    resize();
    animationFrame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      controls.dispose();
      nodeGeometry.dispose();
      nodeMeshes.forEach((mesh) => (mesh.material as THREE.Material).dispose());
      edgeGeometry.dispose();
      edgeMaterial.dispose();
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
