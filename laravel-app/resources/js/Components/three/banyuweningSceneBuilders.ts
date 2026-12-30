/**
 * Modular AAA 3D Builders for BanyuWening 2-PCB Aquaculture World
 * - Feed Storage Station (NO X-Y Feeder!)
 * - 5 Physically Animated Sensors + 5-Color Signal Fibers per Pond
 * - Petambak 3D Props (Feed Bucket, Night Flashlight + Beam, Rinse Bottle)
 * - Weather (3D Rain Streaks), Buzzer Waves, LittleFS/Auto-Sync & OTA Particle Pools
 */

export interface FiveSensorRig {
  phHaloMesh: any;
  phHaloMat: any;
  tempAuraMat: any;
  tempRingMesh: any;
  tdsProbeMat: any;
  tdsArcMesh: any;
  tdsArcMat: any;
  turbProbeMat: any;
  turbBeamMesh: any;
  turbBeamMat: any;
  siltCluster: any;
  floatBobber: any;
  dryRunRingMat: any;
  sensorBeads: Array<{ mesh: any; startY: number; endY: number; x: number; z: number; phase: number }>;
}

export interface PetambakPropsRig {
  feedBucket: any;
  flashlight: any;
  flashlightLight: any;
  rinseBottle: any;
  cleanBrush: any;
}

export interface GensetBatteryUnitRig {
  group: any;
  switchMesh: any;
  ledMat: any;
  faceplateTex: any;
}

export type DosingTankKey = "ph_up" | "ph_down" | "molasses";

export interface DosingTanksStationRig {
  group: any;
  tankGroups: Record<DosingTankKey, any>;
  ledMats: Record<DosingTankKey, any>;
  pipeMats: Record<DosingTankKey, any>;
  curves: Record<DosingTankKey, any[]>;
  flowInsts: Record<DosingTankKey, any>;
  textures: any[];
}

export interface WeatherAndEffectsPool {
  rainInst: any;
  rainDrops: Array<{ x: number; y: number; z: number; speed: number }>;
  autoSyncInst: any;
  otaInst: any;
  buzzerWaves: Array<{ mesh: any; mat: any }>;
  littleFsMat: any;
  wifiOfflineCross: any;
  sw1ButtonMesh: any;
  espProcRingMesh: any;
  espProcRingMat: any;
}

/**
 * 1. AAA Feed Storage Station (Replaces X-Y Feeder Gantry completely!)
 */
export function buildFeedStorageStation(
  THREE: any,
  mats: {
    woodPostMat: any;
    sackMat: any;
    drumBlueMat: any;
    blackPlasticMat: any;
    bambooMat: any;
    galvanizedMat: any;
    tealAccentMat: any;
    yellowCapMat: any;
    contactShadowMat: any;
  },
  createRoundedBoxGeo: (THREE: any, w: number, h: number, d: number, r: number, bevel: number) => any
) {
  const grp = new THREE.Group();
  grp.position.set(4.15, -0.78, -1.35);

  // Soft Contact Shadow beneath station
  const shadowDecal = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.1), mats.contactShadowMat);
  shadowDecal.rotation.x = -Math.PI / 2;
  shadowDecal.position.set(0.25, 0.008, 0.05);
  grp.add(shadowDecal);

  // Wooden Pallet
  const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.98), mats.woodPostMat);
  pallet.position.y = 0.04;
  pallet.castShadow = true;
  pallet.receiveShadow = true;
  grp.add(pallet);

  // Stacked Woven "PAKAN LELE 781-2" Sacks
  for (let s = 0; s < 4; s++) {
    const sack = new THREE.Mesh(createRoundedBoxGeo(THREE, 0.46, 0.16, 0.64, 0.07, 0.025), mats.sackMat);
    sack.position.set((s % 2) * 0.46 - 0.23, 0.16 + Math.floor(s / 2) * 0.16, (s % 2) * -0.04);
    sack.rotation.y = (s % 2) * 0.14;
    sack.castShadow = true;
    sack.receiveShadow = true;
    grp.add(sack);
  }

  // Open Main Feed Barrel ("Tong Pakan") with Visible Golden Pellet Mound + Scoop
  const feedBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.29, 0.72, 22), mats.tealAccentMat);
  feedBarrel.position.set(0.98, 0.36, 0.14);
  feedBarrel.castShadow = true;
  feedBarrel.receiveShadow = true;
  const barrelRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 10, 24), mats.yellowCapMat);
  barrelRim.rotation.x = Math.PI / 2;
  barrelRim.position.set(0.98, 0.72, 0.14);
  const pelletMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
    new THREE.MeshStandardMaterial({ color: 0x9c5a21, roughness: 0.85 })
  );
  pelletMound.scale.set(1, 0.42, 1);
  pelletMound.position.set(0.98, 0.64, 0.14);
  const restingScoop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.14, 12), mats.yellowCapMat);
  restingScoop.position.set(1.04, 0.74, 0.18);
  restingScoop.rotation.z = 0.45;
  grp.add(feedBarrel, barrelRim, pelletMound, restingScoop);

  // Secondary Probiotic Drum
  const drum2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.74, 18), mats.drumBlueMat);
  drum2.position.set(1.56, 0.37, -0.14);
  drum2.castShadow = true;
  const drum2Lid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 18), mats.blackPlasticMat);
  drum2Lid.position.set(1.56, 0.76, -0.14);
  grp.add(drum2, drum2Lid);

  // Landing Net (Serok Ikan Lele) + Sorting Bucket
  const netPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.38, 8), mats.bambooMat);
  netPole.position.set(-0.82, 0.68, -0.15);
  netPole.rotation.z = 0.18;
  netPole.castShadow = true;
  const netRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.014, 8, 20), mats.galvanizedMat);
  netRing.position.set(-0.95, 1.36, -0.15);
  netRing.rotation.x = Math.PI / 2;
  const netBag = new THREE.Mesh(
    new THREE.ConeGeometry(0.195, 0.34, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x243b37, wireframe: true, transparent: true, opacity: 0.78 })
  );
  netBag.rotation.x = Math.PI;
  netBag.position.set(-0.95, 1.19, -0.15);
  const sortBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.3, 16), mats.drumBlueMat);
  sortBucket.position.set(-0.72, 0.15, 0.32);
  sortBucket.castShadow = true;
  grp.add(netPole, netRing, netBag, sortBucket);

  // Crisp Wooden Signboard ("TONG PAKAN")
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 256;
  signCanvas.height = 96;
  const sctx = signCanvas.getContext("2d")!;
  sctx.fillStyle = "#163b35";
  sctx.fillRect(0, 0, 256, 96);
  sctx.strokeStyle = "#f2c94c";
  sctx.lineWidth = 6;
  sctx.strokeRect(5, 5, 246, 86);
  sctx.fillStyle = "#f6f2e8";
  sctx.font = "bold 28px sans-serif";
  sctx.textAlign = "center";
  sctx.fillText("TONG PAKAN", 128, 44);
  sctx.fillStyle = "#7fd3a0";
  sctx.font = "bold 18px sans-serif";
  sctx.fillText("KLIK BERI MAKAN", 128, 74);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.encoding = THREE.sRGBEncoding;

  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.05, 8), mats.woodPostMat);
  signPost.position.set(0.98, 0.52, -0.34);
  signPost.castShadow = true;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.28, 0.035),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signBoard.position.set(0.98, 1.12, -0.34);
  signBoard.rotation.y = -0.32;
  grp.add(signPost, signBoard);

  return { group: grp, signTex };
}

/**
 * 2. Physically Animated 5-Sensor Rig + 5-Color Vertical Signal Fibers into PondSensor IP67
 */
export function buildEnhancedFiveSensorsRig(
  THREE: any,
  parentGrp: any,
  mats: { aluminumMat: any; yellowCapMat: any; blackPlasticMat: any }
): FiveSensorRig {
  // 1) pH Probe (PH-4502C) + Glass Bulb + Ionic Halo Ring
  const phProbe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x2f80ed, roughness: 0.25 })
  );
  phProbe.position.set(-0.048, -0.05, 0.025);
  const phBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 10, 10),
    new THREE.MeshPhysicalMaterial({ color: 0x8ce0d4, roughness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.85 })
  );
  phBulb.position.set(-0.048, -0.25, 0.025);
  const phHaloMat = new THREE.MeshBasicMaterial({ color: 0x2ecc71, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const phHaloMesh = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.052, 20), phHaloMat);
  phHaloMesh.rotation.x = Math.PI / 2;
  phHaloMesh.position.set(-0.048, -0.25, 0.025);

  // 2) Temperature Probe (DS18B20 Stainless) + Thermal Glow Sleeve & Wave Ring
  const ds18Probe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 10), mats.aluminumMat);
  ds18Probe.position.set(-0.012, -0.08, -0.045);
  const tempAuraMat = new THREE.MeshBasicMaterial({ color: 0x2ecc71, transparent: true, opacity: 0.35 });
  const tempRingMesh = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 18), tempAuraMat);
  tempRingMesh.rotation.x = Math.PI / 2;
  tempRingMesh.position.set(-0.012, -0.22, -0.045);

  // 3) TDS Probe (Dual Metal Prongs + Micro-Electric Pulse Arc gated by Q_TDS!)
  const tdsProbeMat = new THREE.MeshStandardMaterial({
    color: 0x56ccf2,
    emissive: 0x2f80ed,
    emissiveIntensity: 0.25,
    metalness: 0.55,
    roughness: 0.2,
  });
  const tdsProng1 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.38, 8), tdsProbeMat);
  tdsProng1.position.set(0.042, -0.08, 0.018);
  const tdsProng2 = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.38, 8), tdsProbeMat);
  tdsProng2.position.set(0.062, -0.08, 0.028);
  const tdsArcMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
  const tdsArcMesh = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14), tdsArcMat);
  tdsArcMesh.position.set(0.052, -0.23, 0.023);

  // 4) Turbidity Optical Fork (LED Emitter -> Visible Optical Beam -> Photodiode Receiver + Silt)
  const turbProbeMat = new THREE.MeshStandardMaterial({
    color: 0xeb5757,
    emissive: 0x6fcf97,
    emissiveIntensity: 0.3,
    roughness: 0.32,
  });
  const turbFork = new THREE.Group();
  turbFork.position.set(0, -0.15, 0.052);
  const turbBase = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.042, 0.036), turbProbeMat);
  const turbArmL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.095, 0.032), mats.blackPlasticMat);
  turbArmL.position.set(-0.025, -0.06, 0);
  const turbArmR = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.095, 0.032), mats.blackPlasticMat);
  turbArmR.position.set(0.025, -0.06, 0);
  const turbBeamMat = new THREE.MeshBasicMaterial({ color: 0x7fd3a0, transparent: true, opacity: 0.85 });
  const turbBeamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.046, 8), turbBeamMat);
  turbBeamMesh.rotation.z = Math.PI / 2;
  turbBeamMesh.position.set(0, -0.085, 0);

  // Drifting silt particles inside optical gap (visible when water is turbid)
  const siltCluster = new THREE.Group();
  const siltMat = new THREE.MeshStandardMaterial({ color: 0x7a5429, roughness: 0.9 });
  for (let s = 0; s < 7; s++) {
    const sp = new THREE.Mesh(new THREE.DodecahedronGeometry(0.0085, 0), siltMat);
    sp.position.set(((s % 3) - 1) * 0.014, -0.082 + ((s % 2) - 0.5) * 0.02, ((s % 4) - 1.5) * 0.012);
    siltCluster.add(sp);
  }
  siltCluster.visible = false;
  turbFork.add(turbBase, turbArmL, turbArmR, turbBeamMesh, siltCluster);

  // 5) Water Level Float Switch (Stem + Sliding Yellow Bobber + Dry-Run Warning Ring)
  const floatStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), mats.aluminumMat);
  floatStem.position.set(0.042, -0.04, -0.042);
  const floatBobber = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.068, 12), mats.yellowCapMat);
  floatBobber.position.set(0.042, 0.03, -0.042);
  const dryRunRingMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const dryRunRing = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.065, 18), dryRunRingMat);
  dryRunRing.rotation.x = Math.PI / 2;
  dryRunRing.position.set(0.042, -0.16, -0.042);

  parentGrp.add(
    phProbe,
    phBulb,
    phHaloMesh,
    ds18Probe,
    tempRingMesh,
    tdsProng1,
    tdsProng2,
    tdsArcMesh,
    turbFork,
    floatStem,
    floatBobber,
    dryRunRing
  );

  // 5 Color-Coded Vertical Signal Beads ascending from Probes into PondSensor IP67 (y: -0.18 -> +0.44)
  const beadSpecs: Array<[number, number, number]> = [
    [-0.048, 0.025, 0xc084fc], // pH (Purple)
    [-0.012, -0.045, 0xfb923c], // Suhu (Orange)
    [0.052, 0.023, 0x38bdf8], // TDS (Cyan)
    [0.0, 0.052, 0xfacc15], // Turbidity (Yellow)
    [0.042, -0.042, 0x60a5fa], // Float (Blue)
  ];
  const sensorBeads: FiveSensorRig["sensorBeads"] = [];
  for (let b = 0; b < beadSpecs.length; b++) {
    const [bx, bz, col] = beadSpecs[b];
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.016, 8, 8),
      new THREE.MeshBasicMaterial({ color: col })
    );
    bead.position.set(bx, 0.1, bz);
    parentGrp.add(bead);
    sensorBeads.push({ mesh: bead, startY: -0.18, endY: 0.44, x: bx, z: bz, phase: b * 0.21 });
  }

  return {
    phHaloMesh,
    phHaloMat,
    tempAuraMat,
    tempRingMesh,
    tdsProbeMat,
    tdsArcMesh,
    tdsArcMat,
    turbProbeMat,
    turbBeamMesh,
    turbBeamMat,
    siltCluster,
    floatBobber,
    dryRunRingMat,
    sensorBeads,
  };
}

/**
 * 3. Petambak 3D Props attached to hands (Feed Bucket, Night Flashlight + Light Beam, Rinse Bottle)
 */
export function buildPetambakProps(
  THREE: any,
  petambakRig: { lowerArmL: any; lowerArmR: any },
  mats: { tealAccentMat: any; yellowCapMat: any; blackPlasticMat: any; aluminumMat: any }
): PetambakPropsRig {
  // Feed Bucket held in Left Hand
  const feedBucket = new THREE.Group();
  feedBucket.position.set(0, -0.26, 0.12);
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.17, 14), mats.tealAccentMat);
  bBody.castShadow = true;
  const bPellets = new THREE.Mesh(
    new THREE.CylinderGeometry(0.098, 0.098, 0.03, 14),
    new THREE.MeshStandardMaterial({ color: 0xa66224, roughness: 0.8 })
  );
  bPellets.position.y = 0.065;
  const bHandle = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.01, 6, 16, Math.PI), mats.yellowCapMat);
  bHandle.position.y = 0.08;
  feedBucket.add(bBody, bPellets, bHandle);
  feedBucket.visible = false;
  petambakRig.lowerArmL.add(feedBucket);

  // Night Flashlight + Volumetric Beam held in Right Hand (for Power Outage LCD Check)
  const flashlight = new THREE.Group();
  flashlight.position.set(0, -0.24, 0.1);
  flashlight.rotation.x = Math.PI / 2;
  const fBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.15, 10), mats.blackPlasticMat);
  const fLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.022, 0.025, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff5c2 })
  );
  fLens.position.y = 0.085;
  const fBeam = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.35, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  fBeam.rotation.x = Math.PI;
  fBeam.position.y = 0.75;
  const flashlightLight = new THREE.PointLight(0xfff0b5, 0, 5.5, 2);
  flashlightLight.position.set(0, 0.35, 0);
  flashlight.add(fBody, fLens, fBeam, flashlightLight);
  flashlight.visible = false;
  petambakRig.lowerArmR.add(flashlight);

  // Rinse Spray Bottle held in Right Hand (for Mud Watchdog Cleaning)
  const rinseBottle = new THREE.Group();
  rinseBottle.position.set(0, -0.24, 0.09);
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.14, 12), mats.aluminumMat);
  const rNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.07), mats.yellowCapMat);
  rNozzle.position.set(0, 0.09, 0.02);
  rinseBottle.add(rBody, rNozzle);
  rinseBottle.visible = false;
  petambakRig.lowerArmR.add(rinseBottle);

  // Realistic Long-Handled Scrubbing Brush held in Right Hand (Storyboard V2 Sensor Lumutan)
  const cleanBrush = new THREE.Group();
  cleanBrush.position.set(0, -0.24, 0.08);

  const woodHandleMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.58 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.25,
    transparent: true,
    opacity: 0.88,
  });

  // Ergonomic wooden handle extending forward out of the hand
  const handleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.26, 10), woodHandleMat);
  handleShaft.rotation.x = Math.PI / 2;
  handleShaft.position.set(0, 0, 0.04);
  const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.095, 10), gripMat);
  handleGrip.rotation.x = Math.PI / 2;
  handleGrip.position.set(0, 0, -0.04);
  const hangRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), mats.aluminumMat);
  hangRing.position.set(0, 0, -0.10);

  // Curved yellow-orange brush head block + rounded front nose
  const brushHead = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.030, 0.135), headMat);
  brushHead.position.set(0, 0.004, 0.19);
  const brushNose = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.030, 12), headMat);
  brushNose.position.set(0, 0.004, 0.255);

  cleanBrush.add(handleShaft, handleGrip, hangRing, brushHead, brushNose);

  // 20 individual visible bristle tufts (4x5 grid) protruding downward
  for (let gx = 0; gx < 4; gx++) {
    for (let gz = 0; gz < 5; gz++) {
      const bx = (gx - 1.5) * 0.021;
      const bz = 0.135 + gz * 0.028;
      const tuft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0085, 0.052, 6), bristleMat);
      tuft.position.set(bx, -0.034, bz);
      tuft.rotation.z = (gx - 1.5) * 0.08;
      tuft.rotation.x = (gz - 2) * 0.06;
      cleanBrush.add(tuft);
    }
  }

  // Soap-foam accent bubbles near bristle tips
  const foamCoords: Array<[number, number, number]> = [
    [-0.032, -0.055, 0.22],
    [0.028, -0.052, 0.17],
    [0.005, -0.058, 0.25],
  ];
  for (const [fx, fy, fz] of foamCoords) {
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), foamMat);
    bubble.position.set(fx, fy, fz);
    cleanBrush.add(bubble);
  }

  cleanBrush.visible = false;
  petambakRig.lowerArmR.add(cleanBrush);

  return { feedBucket, flashlight, flashlightLight, rinseBottle, cleanBrush };
}

/**
 * 3b. Grounded 3D Genset / Backup Battery Unit (Storyboard V2 Mati Lampu Recovery)
 */
export function buildGensetBatteryUnit(
  THREE: any,
  mats: {
    blackPlasticMat: any;
    aluminumMat: any;
    contactShadowMat: any;
  }
): GensetBatteryUnitRig {
  const group = new THREE.Group();
  group.position.set(-1.68, -0.78, -0.32);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.85), mats.contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  group.add(shadow);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.56, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 })
  );
  body.position.y = 0.30;
  body.castShadow = true;
  body.receiveShadow = true;

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.28 });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.055, 0.52), frameMat);
  topBar.position.y = 0.60;
  const botBase = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.52), mats.blackPlasticMat);
  botBase.position.y = 0.03;

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = 256;
  faceCanvas.height = 128;
  const fctx = faceCanvas.getContext("2d")!;
  fctx.fillStyle = "#0f172a";
  fctx.fillRect(0, 0, 256, 128);
  fctx.fillStyle = "#f59e0b";
  fctx.fillRect(14, 14, 228, 46);
  fctx.fillStyle = "#0f172a";
  fctx.font = "bold 24px sans-serif";
  fctx.textAlign = "center";
  fctx.fillText("GENSET / BAT", 128, 46);
  fctx.fillStyle = "#6ee7b7";
  fctx.font = "bold 18px sans-serif";
  fctx.fillText("DAYA CADANGAN", 128, 96);
  const faceplateTex = new THREE.CanvasTexture(faceCanvas);
  faceplateTex.encoding = THREE.sRGBEncoding;

  const faceplate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.28),
    new THREE.MeshBasicMaterial({ map: faceplateTex })
  );
  faceplate.position.set(0, 0.38, 0.245);

  const switchMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.05), mats.aluminumMat);
  switchMesh.position.set(-0.18, 0.16, 0.25);
  switchMesh.rotation.x = 0.45;

  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), ledMat);
  ledMesh.position.set(0.18, 0.16, 0.25);

  group.add(body, topBar, botBase, faceplate, switchMesh, ledMesh);

  return { group, switchMesh, ledMat, faceplateTex };
}

/**
 * 4. Weather Rain Streaks + Buzzer Waves + LittleFS/Auto-Sync + OTA + Wi-Fi Offline Cross
 */
export function buildWeatherAndEffectPools(
  THREE: any,
  scene: any,
  coreHubPcbLayer: any,
  cloudGroup: any
): WeatherAndEffectsPool {
  // 220 3D Rain Streaks
  const rainCount = 220;
  const rainInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.36, 4),
    new THREE.MeshBasicMaterial({ color: 0xb8dff0, transparent: true, opacity: 0.52 }),
    rainCount
  );
  rainInst.visible = false;
  scene.add(rainInst);
  const rainDrops: WeatherAndEffectsPool["rainDrops"] = [];
  for (let i = 0; i < rainCount; i++) {
    rainDrops.push({
      x: ((i * 37.3) % 18) - 9,
      y: (i * 13.7) % 10,
      z: ((i * 23.9) % 16) - 6,
      speed: 8.5 + (i % 5) * 1.1,
    });
  }

  // 36 Auto-Sync Burst Particles (LittleFS -> Cloud)
  const autoSyncInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.042, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x4ef0b5 }),
    36
  );
  autoSyncInst.visible = false;
  scene.add(autoSyncInst);

  // 28 OTA Firmware Download Particles (Cloud -> ESP32)
  const otaInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.055, 0.055, 0.055),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    28
  );
  otaInst.visible = false;
  scene.add(otaInst);

  // Active Buzzer BZ1 + 2 Expanding Acoustic Alarm Wave Rings on CoreHub PCB
  const bzBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.085, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e2426, roughness: 0.4 })
  );
  bzBody.position.set(0.76, 0.075, -0.52);
  coreHubPcbLayer.add(bzBody);

  const buzzerWaves: WeatherAndEffectsPool["buzzerWaves"] = [];
  for (let w = 0; w < 2; w++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5e52, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 24), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0.76, 0.14, -0.52);
    coreHubPcbLayer.add(mesh);
    buzzerWaves.push({ mesh, mat });
  }

  // Hard Reset SW1 Tactile Button on CoreHub PCB
  const sw1Base = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.045, 0.11),
    new THREE.MeshStandardMaterial({ color: 0x2a3134, roughness: 0.5 })
  );
  sw1Base.position.set(0.95, 0.05, -0.52);
  const sw1ButtonMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0xd6392e, roughness: 0.3 })
  );
  sw1ButtonMesh.position.set(0.95, 0.085, -0.52);
  coreHubPcbLayer.add(sw1Base, sw1ButtonMesh);

  // LittleFS Flash Storage Glow Chip on CoreHub PCB
  const littleFsMat = new THREE.MeshStandardMaterial({
    color: 0x2b6cb0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.1,
    roughness: 0.35,
  });
  const littleFsChip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.18), littleFsMat);
  littleFsChip.position.set(0.18, 0.055, 0.22);
  coreHubPcbLayer.add(littleFsChip);

  // ESP32 Processing Ring (spins when processing X-Ray or OTA)
  const espProcRingMat = new THREE.MeshBasicMaterial({ color: 0x7fd3a0, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const espProcRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.31, 28), espProcRingMat);
  espProcRingMesh.rotation.x = -Math.PI / 2;
  espProcRingMesh.position.set(-0.26, 0.16, -0.22);
  coreHubPcbLayer.add(espProcRingMesh);

  // Red Wi-Fi Offline Cross on Cloud Billboard during Power Outage
  const wifiOfflineCross = new THREE.Group();
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f });
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.03), crossMat);
  bar1.rotation.z = Math.PI / 4;
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.03), crossMat);
  bar2.rotation.z = -Math.PI / 4;
  wifiOfflineCross.add(bar1, bar2);
  wifiOfflineCross.position.set(0, -0.42, 0.04);
  wifiOfflineCross.visible = false;
  cloudGroup.add(wifiOfflineCross);

  return {
    rainInst,
    rainDrops,
    autoSyncInst,
    otaInst,
    buzzerWaves,
    littleFsMat,
    wifiOfflineCross,
    sw1ButtonMesh,
    espProcRingMesh,
    espProcRingMat,
  };
}

/**
 * 5. 3 Dedicated Chemical Dosing Storage Tanks (pH Up, pH Down, Molasses) + 3 Distribution Pipes to 4 Ponds
 */
export function buildDosingTanksStation(
  THREE: any,
  pondPositions: any[],
  mats: {
    concreteMat: any;
    blackPlasticMat: any;
    aluminumMat: any;
    contactShadowMat: any;
  }
): DosingTanksStationRig {
  const group = new THREE.Group();
  const textures: any[] = [];

  // Raised concrete plinth platform on the left side behind Kolam 1 (-4.05, -0.78, -0.55)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.25), mats.contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(-4.05, -0.774, -0.55);
  group.add(shadow);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.10, 0.92), mats.concreteMat);
  plinth.position.set(-4.05, -0.73, -0.55);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const tankSpecs: Array<{
    key: DosingTankKey;
    x: number;
    colorHex: number;
    pipeHex: number;
    title: string;
    subtitle: string;
    headerColor: string;
  }> = [
    {
      key: "ph_up",
      x: -3.25,
      colorHex: 0x10b981,
      pipeHex: 0x10b981,
      title: "PENAIK pH",
      subtitle: "CAIRAN pH UP",
      headerColor: "#10b981",
    },
    {
      key: "ph_down",
      x: -4.05,
      colorHex: 0x38bdf8,
      pipeHex: 0x38bdf8,
      title: "PENURUN pH",
      subtitle: "CAIRAN pH DOWN",
      headerColor: "#38bdf8",
    },
    {
      key: "molasses",
      x: -4.85,
      colorHex: 0xd97706,
      pipeHex: 0xd97706,
      title: "MOLASE",
      subtitle: "PENJERNIH AIR",
      headerColor: "#f59e0b",
    },
  ];

  const tankGroups = {} as Record<DosingTankKey, any>;
  const ledMats = {} as Record<DosingTankKey, any>;
  const pipeMats = {} as Record<DosingTankKey, any>;
  const curves = {} as Record<DosingTankKey, any[]>;
  const flowInsts = {} as Record<DosingTankKey, any>;

  const tankGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.34,
    clearcoat: 0.9,
  });

  tankSpecs.forEach((spec, modeIdx) => {
    const tGrp = new THREE.Group();
    tGrp.position.set(spec.x, -0.68, -0.55);

    // Bottom & top steel collar rings
    const botCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.295, 0.06, 20), mats.blackPlasticMat);
    botCollar.position.y = 0.03;
    const topCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.06, 20), mats.blackPlasticMat);
    topCollar.position.y = 0.78;
    tGrp.add(botCollar, topCollar);

    // Translucent outer tank cylinder
    const outerCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.74, 20), tankGlassMat);
    outerCyl.position.y = 0.41;
    outerCyl.castShadow = true;
    tGrp.add(outerCyl);

    // Colored inner liquid cylinder
    const liquidMat = new THREE.MeshStandardMaterial({
      color: spec.colorHex,
      emissive: spec.colorHex,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      transparent: true,
      opacity: 0.88,
    });
    const liquidCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.56, 18), liquidMat);
    liquidCyl.position.y = 0.33;
    tGrp.add(liquidCyl);

    // Top peristaltic dosing pump motor + glowing LED
    const pumpBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), mats.blackPlasticMat);
    pumpBox.position.set(0, 0.89, 0);
    pumpBox.castShadow = true;
    const pumpRotor = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), mats.aluminumMat);
    pumpRotor.rotation.x = Math.PI / 2;
    pumpRotor.position.set(0, 0.89, 0.095);
    const ledMat = new THREE.MeshStandardMaterial({
      color: spec.colorHex,
      emissive: spec.colorHex,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), ledMat);
    ledMesh.position.set(0.075, 0.94, 0.092);
    tGrp.add(pumpBox, pumpRotor, ledMesh);

    // Crisp front canvas signboard
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 96;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = spec.headerColor;
    ctx.fillRect(6, 6, 244, 42);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(spec.title, 128, 35);
    ctx.fillStyle = "#f1f5f9";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(spec.subtitle, 128, 76);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    textures.push(tex);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.17, 0.022),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    signBoard.position.set(0, 0.44, 0.275);
    tGrp.add(signBoard);

    group.add(tGrp);
    tankGroups[spec.key] = tGrp;
    ledMats[spec.key] = ledMat;

    // 3 Color-Coded Distribution Pipes from this tank to all 4 ponds' dosing nozzles
    const pipeMat = new THREE.MeshStandardMaterial({
      color: spec.pipeHex,
      emissive: spec.pipeHex,
      emissiveIntensity: 0.12,
      roughness: 0.35,
      metalness: 0.15,
    });
    pipeMats[spec.key] = pipeMat;
    const modeCurves: any[] = [];
    const headerZ = 0.28 + modeIdx * 0.085;
    const headerY = -0.69 + modeIdx * 0.022;

    for (let i = 0; i < pondPositions.length; i++) {
      const end = pondPositions[i];
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(spec.x, -0.52, -0.27),
        new THREE.Vector3(spec.x, headerY, headerZ),
        new THREE.Vector3(end.x + 0.36, headerY, headerZ),
        new THREE.Vector3(end.x + 0.36, headerY, end.z - 0.85),
        new THREE.Vector3(end.x + 0.36, end.y + 0.43, end.z - 0.58),
      ]);
      modeCurves.push(curve);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.015, 6, false), pipeMat);
      group.add(tube);
    }
    curves[spec.key] = modeCurves;

    // Flowing liquid beads (24 total = 6 beads x 4 ponds) along this tank's pipe
    const flowInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: spec.colorHex }),
      24
    );
    flowInst.visible = false;
    group.add(flowInst);
    flowInsts[spec.key] = flowInst;
  });

  return { group, tankGroups, ledMats, pipeMats, curves, flowInsts, textures };
}
