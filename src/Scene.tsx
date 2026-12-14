import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { start, sense, positions, plates, type Pose, type Board } from "./game";
type XYZ = [number, number, number];
type Props = {
  board: Board;
  p: Pose;
  trail: Pose[];
  beams: boolean;
  duration: number;
  camera: string;
  control: { op: string; id: number };
};
const up = new T.Vector3(0, 1, 0);
function Terrain({ board }: { board: Board }) {
  const group = useMemo(() => {
    const g = new T.Group();
    const batch = new Map<
      string,
      { geo: T.BufferGeometry; color: string; matrices: T.Matrix4[] }
    >();
    function add(
      key: string,
      color: string,
      make: () => T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      r = 0,
      axis = up,
    ) {
      const k = key + color;
      if (!batch.has(k)) batch.set(k, { geo: make(), color, matrices: [] });
      batch
        .get(k)!
        .matrices.push(
          new T.Matrix4().makeRotationAxis(axis, r).setPosition(x, y, z),
        );
    }
    function box(
      color: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      r = 0,
      axis = up,
      round = 0.025,
    ) {
      add(
        [w, h, d, round].join(),
        color,
        () =>
          round
            ? new RoundedBoxGeometry(w, h, d, 1, round)
            : new T.BoxGeometry(w, h, d),
        x,
        y,
        z,
        r,
        axis,
      );
    }
    const h = board.rows.length,
      w = board.rows[0].length;
    box(
      "#243450",
      (w - 1) / 2,
      -0.25,
      (h - 1) / 2,
      w + 0.06,
      0.32,
      h + 0.06,
      0,
      up,
      0.09,
    );
    board.rows.forEach((row, z) =>
      [...row].forEach((v, x) => {
        const wall = v === "#",
          goal = v === "F",
          pad = "<>^v".includes(v);
        if (wall) {
          const low = z === h - 1;
          box(
            "#4e6482",
            x,
            low ? -0.047 : 0.16,
            z,
            0.997,
            low ? 0.256 : 0.67,
            0.997,
            0,
            up,
            0.045,
          );
          box("#849cbd", x, low ? 0.09 : 0.502, z, 0.985, 0.085, 0.985);
        } else {
          box(
            goal
              ? "#00d876"
              : pad
                ? "#398bff"
                : (x + z) % 2
                  ? "#b6c5da"
                  : "#bfcee1",
            x,
            -0.083,
            z,
            0.985,
            0.166,
            0.985,
          );
          if (goal || pad)
            box(goal ? "#35ef96" : "#89cdff", x, 0.005, z, 0.8, 0.02, 0.8);
        }
        if (!wall) {
          for (const [dx, dz] of [
            [0, -1],
            [0, 1],
            [1, 0],
            [-1, 0],
          ])
            if (!board.rows[z + dz]?.[x + dx]) {
              for (let j = -2; j <= 2; j++) {
                const a = x + dx * 0.435 + dz * j * 0.175,
                  b = z + dz * 0.435 + dx * j * 0.175;
                box(
                  j % 2 ? "#19243a" : "#ffad21",
                  a,
                  0.017,
                  b,
                  dx ? 0.12 : 0.174,
                  0.034,
                  dz ? 0.12 : 0.174,
                  0,
                  up,
                  0,
                );
              }
            }
        }
        if (v === "R")
          for (const i of [-1, 0, 1])
            add(
              "rock" + i,
              i ? "#687993" : "#59677d",
              () => new T.DodecahedronGeometry(i ? 0.22 : 0.39),
              x + i * 0.28,
              i ? 0.13 : 0.25,
              z + (i ? 0.23 : -0.08),
              x + z + i,
            );
        if (goal) {
          box("#224154", x - 0.19, 0.77, z, 0.058, 1.5, 0.058);
          for (let i = 0; i < 5; i++)
            for (let j = 0; j < 4; j++)
              box(
                (i + j) % 2 ? "#142738" : "#f9ffff",
                x - 0.105 + i * 0.137,
                1.44 - j * 0.135,
                z,
                0.138,
                0.136,
                0.035,
                0,
                up,
                0,
              );
        }
      }),
    );
    batch.forEach(({ geo, color, matrices }) => {
      const m = new T.InstancedMesh(
        geo,
        new T.MeshStandardMaterial({
          color,
          roughness: 0.84,
          flatShading: true,
        }),
        matrices.length,
      );
      matrices.forEach((mat, i) => m.setMatrixAt(i, mat));
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    });
    return g;
  }, [board]);
  useEffect(
    () => () => {
      group.children.forEach((child) => {
        const mesh = child as T.InstancedMesh;
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
        mesh.dispose();
      });
    },
    [group],
  );
  const z = board.rows.findIndex((r) => r.includes("F")),
    x = board.rows[z].indexOf("F");
  return (
    <>
      <primitive object={group} />
      <group position={[x, 0.03, z]}>
        <pointLight
          color="#00ff80"
          intensity={2}
          distance={2}
          position={[0, 0.5, 0]}
        />
        {[1, 2, 3].map((i) => (
          <mesh key={i} position={[0, i * 0.11, 0]}>
            <boxGeometry args={[0.99, i * 0.22, 0.99]} />
            <meshBasicMaterial
              color="#00ff86"
              transparent
              opacity={0.1}
              depthWrite={false}
            />
          </mesh>
        ))}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.32, 0.36, 32]} />
          <meshBasicMaterial color="#fff" />
        </mesh>
      </group>
    </>
  );
}
function boxGeometry() {
  const parts: T.BufferGeometry[] = [];
  function box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    axis = up,
  ) {
    const part = new T.BoxGeometry(w, h, d);
    part.applyMatrix4(
      new T.Matrix4().makeRotationAxis(axis, angle).setPosition(x, y, z),
    );
    const rgb = new T.Color(color),
      colors = new T.BufferAttribute(
        new Float32Array(part.attributes.position.count * 3),
        3,
      );
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    part.setAttribute("color", colors);
    parts.push(part);
  }
  const x = 0,
    z = 0;
  {
    box("#9c5127", x, 0.36, z, 0.79, 0.72, 0.79);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        box("#f5ab52", x + 0.354 * i, 0.38, z + 0.354 * j, 0.112, 0.76, 0.112);
        box("#f6ab53", x, 0.38 + j * 0.33, z + 0.355 * i, 0.76, 0.105, 0.103);
        box("#f6ab53", x + 0.355 * i, 0.38 + j * 0.33, z, 0.103, 0.105, 0.76);
      }
      box(
        "#ef9d44",
        x,
        0.38,
        z + 0.36 * i,
        0.86,
        0.09,
        0.073,
        i * 0.78,
        new T.Vector3(0, 0, 1),
      );
      box(
        "#ef9d44",
        x + 0.36 * i,
        0.38,
        z,
        0.073,
        0.09,
        0.86,
        i * 0.78,
        new T.Vector3(1, 0, 0),
      );
      box("#ffc36b", x, 0.74, z, 0.87, 0.065, 0.086, i * 0.785);
    }
  }

  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geometry;
}
function Cargo({ board, p, duration }: Props) {
  const geometry = useMemo(boxGeometry, []);
  const invalidate = useThree((s) => s.invalidate);
  const boxes = useRef<T.InstancedMesh>(null!);
  const previous = useRef(positions(board, "C") as readonly number[]);
  const animate = useRef(() => {});
  const pads = useMemo(() => positions(board, "P"), [board]),
    doors = useMemo(() => positions(board, "D"), [board]);
  const open = plates(board, p).open;
  useEffect(() => {
    const ids = p.boxes ?? [],
      before = previous.current;
    if (!boxes.current || ids === before) return;
    previous.current = ids;
    const t = performance.now(),
      m = new T.Matrix4();
    const moving = ids.findIndex((id, i) => id !== before[i]);
    function place(i: number, f: number) {
      const id = ids[i],
        old = before[i];
      const falling = id === -1 && old >= 0 && f < 1;
      const a = old % 50,
        b = Math.floor(old / 50);
      const x = falling ? 2 * a - p.x : id % 50,
        z = falling ? 2 * b - p.y : Math.floor(id / 50);
      const k = f * f * (3 - 2 * f);
      const drop = falling ? Math.pow(Math.max(0, (f - 0.52) / 0.48), 2) : 0;
      m.makeRotationZ(drop * 1.4).setPosition(
        a + (x - a) * k,
        id === -1 && !falling ? -200 : -6 * drop,
        b + (z - b) * k,
      );
      boxes.current.setMatrixAt(i, m);
    }
    ids.forEach((_, i) => place(i, i === moving && duration ? 0 : 1));
    boxes.current.instanceMatrix.needsUpdate = true;
    animate.current = () => {
      if (moving < 0) return;
      const f = duration ? Math.min(1, (performance.now() - t) / duration) : 1;
      place(moving, f);
      boxes.current.instanceMatrix.needsUpdate = true;
      if (f < 1) invalidate();
      else animate.current = () => {};
    };
    invalidate();
  }, [p.boxes]);
  useFrame(() => animate.current());
  return (
    <>
      <instancedMesh
        ref={boxes}
        args={[geometry, undefined, p.boxes?.length ?? 0]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.82} />
      </instancedMesh>
      {pads.map((id) => {
        const color = p.boxes?.includes(id) ? "#13dcab" : "#ffbd24";
        return (
          <group key={id} position={[id % 50, 0.02, Math.floor(id / 50)]}>
            <Part color="#263750" pos={[0, 0, 0]} size={[0.96, 0.04, 0.96]} />
            <Part
              color={color}
              pos={[0, 0.023, 0]}
              size={[0.91, 0.034, 0.91]}
              lit
            />
            <Part
              color="#56432f"
              pos={[0, 0.043, 0]}
              size={[0.74, 0.018, 0.74]}
            />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.056, 0]}>
              <ringGeometry args={[0.19, 0.26, 20]} />
              <meshBasicMaterial color={color} />
            </mesh>
          </group>
        );
      })}
      {doors.map((id) => (
        <group key={id} position={[id % 50, 0, Math.floor(id / 50)]}>
          <Part color="#263750" pos={[0, 0.02, 0]} size={[0.96, 0.04, 0.96]} />
          {[-1, 1].map((i) => (
            <group key={i}>
              <Part
                color={open ? "#24dfb3" : "#ff9f34"}
                lit
                pos={[0, 0.055, i * 0.39]}
                size={[0.9, 0.04, 0.065]}
              />
              <Part
                color={open ? "#24dfb3" : "#ff9f34"}
                lit
                pos={[i * 0.39, 0.055, 0]}
                size={[0.065, 0.04, 0.9]}
              />
            </group>
          ))}
          {!open && (
            <>
              <Part
                color="#4c3d66"
                pos={[0, 0.51, 0]}
                size={[0.91, 0.96, 0.91]}
                r={0.085}
              />
              <Part
                color="#302944"
                pos={[0, 0.94, 0]}
                size={[0.87, 0.12, 0.87]}
              />
              {[-1, 0, 1].map((i) => (
                <Part
                  key={i}
                  color="#ff8830"
                  lit
                  pos={[0, 0.51 + i * 0.21, 0]}
                  size={[0.93, 0.065, 0.93]}
                />
              ))}
              <Part
                color="#ffd16a"
                lit
                pos={[0, 1.02, 0]}
                size={[0.37, 0.045, 0.28]}
              />
              <mesh
                position={[0, 1.018, -0.13]}
                rotation={[-Math.PI / 2, 0, 0]}
              >
                <torusGeometry args={[0.115, 0.036, 8, 20]} />
                <meshBasicMaterial color="#ffe5a3" />
              </mesh>
            </>
          )}
        </group>
      ))}
    </>
  );
}
function Part({
  pos,
  size,
  color,
  r = 0.04,
  lit = false,
}: {
  pos: XYZ;
  size: XYZ;
  color: string;
  r?: number;
  lit?: boolean;
}) {
  const geo = useMemo(
    () => new RoundedBoxGeometry(...size, 2, r),
    [...size, r],
  );
  return (
    <mesh position={pos} geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial
        color={color}
        emissive={lit ? color : "#000"}
        emissiveIntensity={1.3}
      />
    </mesh>
  );
}
function Rover({ p, board, beams, duration }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const ref = useRef<T.Group>(null!),
    read = sense(board, p),
    origin = useMemo(() => start(board), [board]);
  const dest = useRef({ x: origin.x, y: origin.y, d: origin.d });
  const animation = useRef<() => void>(() => {});
  useEffect(() => {
    const obj = ref.current,
      old = dest.current;
    dest.current = p;
    const from = obj.position.clone(),
      a = obj.rotation.y,
      delta = -a - (p.d * Math.PI) / 2,
      b = a + Math.atan2(Math.sin(delta), Math.cos(delta));
    const ms = Math.abs(old.x - p.x) + Math.abs(old.y - p.y) > 1 ? 0 : duration;
    let t0 = performance.now();
    animation.current = () => {
      const f = ms ? Math.min(1, (performance.now() - t0) / ms) : 1,
        k = f * f * (3 - 2 * f);
      obj.position.lerpVectors(from, new T.Vector3(p.x, 0, p.y), k);
      obj.rotation.y = a + (b - a) * k;
      const drop = p.fallen ? Math.pow(Math.max(0, (f - 0.52) / 0.48), 2) : 0;
      obj.rotation.x = drop * 1.6;
      if (p.fallen) obj.position.y -= drop * 6;
      obj.visible = drop < 1;
      if (f < 1) invalidate();
    };
    invalidate();
  }, [p]);
  useFrame(() => animation.current());
  const yellow = "#ffac15",
    black = "#162239";
  return (
    <group
      ref={ref}
      position={[origin.x, 0, origin.y]}
      scale={1.06}
      rotation={[0, (-origin.d * Math.PI) / 2, 0]}
    >
      <Part
        pos={[0, 0.24, 0]}
        size={[0.7, 0.33, 0.81]}
        color={yellow}
        r={0.09}
      />
      <Part pos={[0, 0.44, 0]} size={[0.48, 0.18, 0.44]} color={black} />
      <Part
        pos={[0, 0.68, -0.035]}
        size={[0.82, 0.56, 0.65]}
        color={yellow}
        r={0.15}
      />
      <Part
        pos={[0, 0.66, -0.319]}
        size={[0.71, 0.42, 0.16]}
        color={black}
        r={0.08}
      />
      <Part
        pos={[0, 0.3, -0.42]}
        size={[0.4, 0.094, 0.04]}
        color="#fffadc"
        lit
      />
      <Part pos={[-0.23, 1, 0.11]} size={[0.04, 0.36, 0.04]} color={black} />
      <mesh position={[-0.23, 1.2, 0.11]}>
        <sphereGeometry args={[0.072]} />
        <meshBasicMaterial color="#ff6244" />
      </mesh>
      {[-1, 1].map((i) => (
        <group key={i}>
          <Part
            pos={[i * 0.15, 0.67, -0.405]}
            size={[0.083, 0.18, 0.045]}
            color="#4cfaff"
            lit
          />
          <Part
            pos={[i * 0.416, 0.64, 0]}
            size={[0.075, 0.25, 0.22]}
            color={black}
          />
          <Part
            pos={[i * 0.46, 0.64, 0]}
            size={[0.02, 0.12, 0.1]}
            color="#56deff"
            lit
          />
          {[-1, 1].map((j) => (
            <group
              key={j}
              position={[i * 0.357, 0.197, j * 0.236]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <mesh castShadow>
                <cylinderGeometry args={[0.197, 0.197, 0.21, 16]} />
                <meshStandardMaterial color="#121b2c" />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.104, 0.104, 0.228, 16]} />
                <meshStandardMaterial color="#adbed2" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {beams &&
        !p.fallen &&
        [read.left_clear, read.front_clear, read.right_clear].map(
          (clear, i) => (
            <group key={i} rotation={[0, ((1 - i) * Math.PI) / 2, 0]}>
              <mesh position={[0, 0.36, clear ? -0.74 : -0.46]}>
                <boxGeometry args={[0.037, 0.044, clear ? 0.67 : 0.14]} />
                <meshBasicMaterial
                  color={
                    clear
                      ? "#00cde8"
                      : [read.left_tile, read.front_tile, read.right_tile][
                            i
                          ] === "box"
                        ? "#ffb800"
                        : "#ff4956"
                  }
                />
              </mesh>
              <mesh position={[0, 0.36, clear ? -1.07 : -0.52]}>
                <sphereGeometry args={[0.059, 10, 8]} />
                <meshBasicMaterial
                  color={
                    clear
                      ? "#04eeff"
                      : [read.left_tile, read.front_tile, read.right_tile][
                            i
                          ] === "box"
                        ? "#ffb800"
                        : "#ff384d"
                  }
                />
              </mesh>
            </group>
          ),
        )}
    </group>
  );
}
function Rig({ board, p, camera, control }: Props) {
  const { camera: cam, gl, size, invalidate } = useThree(),
    orbit = useMemo(() => new OrbitControls(cam, gl.domElement), [cam, gl]);
  useEffect(() => {
    const update = () => invalidate();
    orbit.addEventListener("change", update);
    return () => {
      orbit.removeEventListener("change", update);
      orbit.dispose();
    };
  }, [orbit]);
  const w = board.rows[0].length,
    h = board.rows.length;
  const home = () => {
    const target = new T.Vector3((w - 1) / 2, 0.17, (h - 1) / 2),
      top = camera === "Top down",
      follow = camera === "Follow";
    orbit.target.copy(target);
    cam.position
      .copy(target)
      .add(top ? new T.Vector3(0, 60, 0.001) : new T.Vector3(31, 48, 43));
    const fit = Math.min(
      size.width / (top ? w : w * 0.83 + h * 0.56),
      size.height / (top ? h : (w * 0.56 + h * 0.83) * 0.69 + 1.1),
    );
    cam.zoom = follow ? Math.max(fit, size.height / 5) : fit * 0.88;
    orbit.maxPolarAngle = 1.39;
    orbit.minZoom = fit * 0.4;
    orbit.maxZoom = Math.max(500, fit * 4);
    orbit.enableDamping = true;
    cam.updateProjectionMatrix();
    orbit.update();
    invalidate();
  };
  useEffect(home, [camera, board, size.width, size.height]);
  useEffect(() => {
    if (control.op === "home") home();
    else if (control.op) {
      cam.zoom = T.MathUtils.clamp(
        cam.zoom * (control.op === "+" ? 1.22 : 1 / 1.22),
        orbit.minZoom,
        orbit.maxZoom,
      );
      cam.updateProjectionMatrix();
      invalidate();
    }
  }, [control.id]);
  useFrame(() => {
    if (camera === "Follow") {
      const delta = new T.Vector3(p.x, 0, p.y)
        .sub(orbit.target)
        .multiplyScalar(0.13);
      orbit.target.add(delta);
      cam.position.add(delta);
    }
    orbit.update();
  });
  return null;
}
export default function Scene(props: Props) {
  const max = Math.max(props.board.rows.length, props.board.rows[0].length),
    s = max * 0.76;
  const target = useMemo(() => {
    const t = new T.Object3D();
    t.position.set(
      (props.board.rows[0].length - 1) / 2,
      0,
      (props.board.rows.length - 1) / 2,
    );
    return t;
  }, [props.board]);
  return (
    <Canvas
      frameloop="demand"
      orthographic
      shadows={{ type: T.PCFShadowMap }}
      camera={{ near: 0.01, far: 200 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
    >
      <hemisphereLight args={["#ffffff", "#c9dfff", 1.55]} />
      <primitive object={target} />
      <directionalLight
        target={target}
        position={[target.position.x - 5, 10, target.position.z + 4]}
        intensity={2.12}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-s}
        shadow-camera-right={s}
        shadow-camera-bottom={-s}
        shadow-camera-top={s}
        shadow-normalBias={0.016}
        shadow-bias={-0.00015}
      />
      <Rig {...props} />
      <Terrain board={props.board} />
      <Cargo {...props} />
      <Rover {...props} />
      {props.trail.map(({ x, y }, i) => (
        <mesh key={i} position={[x, 0.035, y]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.094, 12]} />
          <meshBasicMaterial color="#3575ff" />
        </mesh>
      ))}
    </Canvas>
  );
}
