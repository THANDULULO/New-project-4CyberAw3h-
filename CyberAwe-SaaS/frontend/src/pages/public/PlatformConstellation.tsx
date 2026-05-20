import { useEffect, useRef, useState } from "react";
import type { Material } from "three";
import { BarChart3, Brain, FileCheck2, Gamepad2, ShieldCheck, Siren } from "lucide-react";

const serviceNodes = [
  {
    label: "Adaptive Training",
    detail: "Assigned learning paths",
    accent: "#38bdf8",
    className: "is-training",
    Icon: FileCheck2
  },
  {
    label: "Risk Intelligence",
    detail: "Evidence-led scoring",
    accent: "#14b8a6",
    className: "is-risk",
    Icon: BarChart3
  },
  {
    label: "Simulations",
    detail: "Phishing readiness",
    accent: "#f59e0b",
    className: "is-simulation",
    Icon: Siren
  },
  {
    label: "Cyber Chips Game",
    detail: "Behavior telemetry",
    accent: "#a855f7",
    className: "is-game",
    Icon: Gamepad2
  },
  {
    label: "Trust Evidence",
    detail: "Audit and reports",
    accent: "#ef4444",
    className: "is-trust",
    Icon: ShieldCheck
  }
];

export function PlatformConstellation() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let cleanup = () => {};

    void import("three").then((THREE) => {
      const mount = mountRef.current;
      if (!isMounted || !mount) return;

      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.setClearColor(0x000000, 0);
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);
      camera.position.set(0, 0.45, 7.2);

      const constellation = new THREE.Group();
      scene.add(constellation);

      const ambientLight = new THREE.AmbientLight(0xc7d2fe, 1.6);
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
      keyLight.position.set(3.2, 4.5, 5);
      const rimLight = new THREE.PointLight(0x38bdf8, 2.8, 12);
      rimLight.position.set(-3, -1, 3);
      scene.add(ambientLight, keyLight, rimLight);

      const coreMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x93c5fd,
        emissive: 0x0f3f73,
        metalness: 0.42,
        roughness: 0.34,
        transmission: 0.08
      });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), coreMaterial);
      constellation.add(core);

      const coreWire = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.12, 1)),
        new THREE.LineBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.32 })
      );
      constellation.add(coreWire);

      const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.34 });
      const rings = [
        new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.012, 8, 160), ringMaterial),
        new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.01, 8, 160), ringMaterial.clone()),
        new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.008, 8, 160), ringMaterial.clone())
      ];
      rings[0].rotation.x = Math.PI / 2.5;
      rings[1].rotation.x = Math.PI / 2.1;
      rings[1].rotation.y = Math.PI / 5;
      rings[2].rotation.x = Math.PI / 2.8;
      rings[2].rotation.y = -Math.PI / 4.5;
      rings.forEach((ring) => constellation.add(ring));

      const nodeGeometry = new THREE.OctahedronGeometry(0.22, 0);
      const nodes = serviceNodes.map((node, index) => {
        const angle = (index / serviceNodes.length) * Math.PI * 2 - Math.PI / 2;
        const radius = index % 2 === 0 ? 2.55 : 3.05;
        const mesh = new THREE.Mesh(
          nodeGeometry,
          new THREE.MeshPhysicalMaterial({
            color: node.accent,
            emissive: node.accent,
            emissiveIntensity: 0.22,
            metalness: 0.2,
            roughness: 0.38
          })
        );
        mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * 1.28, Math.sin(angle) * 0.52);
        mesh.userData.baseY = mesh.position.y;
        mesh.userData.phase = index * 0.72;
        constellation.add(mesh);

        const connectorGeometry = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          mesh.position.clone()
        ]);
        const connector = new THREE.Line(
          connectorGeometry,
          new THREE.LineBasicMaterial({ color: node.accent, transparent: true, opacity: 0.26 })
        );
        constellation.add(connector);

        return mesh;
      });

      const particlesGeometry = new THREE.BufferGeometry();
      const particlePositions = new Float32Array(150 * 3);
      for (let index = 0; index < particlePositions.length; index += 3) {
        const radius = 2.3 + Math.random() * 2.8;
        const angle = Math.random() * Math.PI * 2;
        particlePositions[index] = Math.cos(angle) * radius;
        particlePositions[index + 1] = (Math.random() - 0.5) * 3.8;
        particlePositions[index + 2] = Math.sin(angle) * 1.1;
      }
      particlesGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
      const particles = new THREE.Points(
        particlesGeometry,
        new THREE.PointsMaterial({
          color: 0xe0f2fe,
          size: 0.024,
          transparent: true,
          opacity: 0.55
        })
      );
      constellation.add(particles);

      let targetX = 0;
      let targetY = 0;
      let frameId = 0;
      const startedAt = performance.now();

      const resize = () => {
        const width = Math.max(320, mount.clientWidth);
        const height = Math.max(360, mount.clientHeight);
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(mount);
      resize();

      const handlePointerMove = (event: PointerEvent) => {
        const rect = mount.getBoundingClientRect();
        targetX = ((event.clientY - rect.top) / rect.height - 0.5) * 0.24;
        targetY = ((event.clientX - rect.left) / rect.width - 0.5) * 0.3;
      };
      mount.addEventListener("pointermove", handlePointerMove);

      const render = () => {
        const elapsed = (performance.now() - startedAt) / 1000;
        const motionScale = prefersReducedMotion ? 0.12 : 1;
        constellation.rotation.x += (targetX - constellation.rotation.x) * 0.045;
        constellation.rotation.y += (targetY - constellation.rotation.y) * 0.045;
        core.rotation.y += 0.006 * motionScale;
        core.rotation.x = Math.sin(elapsed * 0.42) * 0.08 * motionScale;
        coreWire.rotation.y -= 0.004 * motionScale;
        rings[0].rotation.z += 0.0032 * motionScale;
        rings[1].rotation.z -= 0.0024 * motionScale;
        rings[2].rotation.z += 0.0018 * motionScale;
        particles.rotation.y += 0.0009 * motionScale;

        nodes.forEach((node) => {
          node.rotation.x += 0.014 * motionScale;
          node.rotation.y += 0.018 * motionScale;
          node.position.y = node.userData.baseY + Math.sin(elapsed * 1.35 + node.userData.phase) * 0.08 * motionScale;
        });

        renderer.render(scene, camera);
        frameId = window.requestAnimationFrame(render);
      };

      setIsReady(true);
      render();

      cleanup = () => {
        window.cancelAnimationFrame(frameId);
        resizeObserver.disconnect();
        mount.removeEventListener("pointermove", handlePointerMove);
        renderer.dispose();
        core.geometry.dispose();
        coreMaterial.dispose();
        coreWire.geometry.dispose();
        (coreWire.material as Material).dispose();
        rings.forEach((ring) => {
          ring.geometry.dispose();
          (ring.material as Material).dispose();
        });
        nodeGeometry.dispose();
        nodes.forEach((node) => {
          (node.material as Material).dispose();
        });
        particlesGeometry.dispose();
        (particles.material as Material).dispose();
        renderer.domElement.remove();
      };
    });

    return () => {
      isMounted = false;
      cleanup();
    };
  }, []);

  return (
    <div className={isReady ? "platform-constellation is-ready" : "platform-constellation"}>
      <div className="constellation-scene" ref={mountRef} aria-hidden="true" />
      <div className="constellation-core-copy">
        <span className="kicker">Live Human-Risk System</span>
        <strong>One platform, many operating environments</strong>
        <p>Training, simulations, game telemetry, reports, and audit evidence move together.</p>
      </div>
      <div className="constellation-service-layer" aria-label="CyberAw3h product capabilities">
        {serviceNodes.map(({ Icon, ...node }) => (
          <div className={`constellation-service ${node.className}`} key={node.label}>
            <Icon size={18} />
            <div>
              <strong>{node.label}</strong>
              <span>{node.detail}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="constellation-signal-strip" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <Brain className="constellation-watermark" size={180} aria-hidden="true" />
    </div>
  );
}
