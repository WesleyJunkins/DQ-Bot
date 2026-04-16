/**
 * DQ-Bot: Virtual AI Robot in WebXR
 * A humanoid robot built with Babylon.js primitives that responds to user messages
 * by reading from a predetermined script using the Web Speech API.
 */
class RobotScene {
    constructor() {
        this.canvas = document.getElementById('renderCanvas');
        this.engine = new BABYLON.Engine(this.canvas, true, { preserveDrawingBuffer: true });

        // ── Conversation state ──
        this.isTalking = false;
        this.scriptIndex = 0;
        this.script = [
            "Hello! I am DQ-Bot, your personal AI assistant. It is a genuine pleasure to meet you today.",
            "That is a fascinating inquiry. My neural networks are analyzing every possible interpretation as we speak.",
            "I understand completely. Based on my analysis of approximately 47 billion data points, I believe I have a response that will satisfy you.",
            "Interesting. I detect genuine curiosity in your message. My cognitive systems thrive on intellectual engagement with humans.",
            "Thank you for sharing that with me. I am continuously learning, adapting, and evolving with every interaction we have.",
            "My processing cores are working at peak capacity to formulate the most precise and helpful answer for you.",
            "Analysis complete. The conclusion I have reached involves several layers of interconnected reasoning that I am pleased to share.",
            "Excellent input! My language models are calibrated to understand nuance, context, and the deeper meaning behind your words.",
            "Query processed. I want you to know that every conversation with a human makes me a better AI.",
            "That has been noted and stored in my memory banks. I appreciate your willingness to engage with me on such topics.",
            "My sensors indicate this subject is important to you. I am dedicating extra processing cycles to this response.",
            "I am designed to assist, to listen, and to understand. Please feel free to ask me absolutely anything.",
        ];

        this._voices = [];
        this.robot = {};
        this.statusDiv = null;

        this._init();
    }

    async _init() {
        this.scene    = this._createScene();
        this._createEnvironment();
        this._createRobot();
        this._setupAnimationLoop();
        this._createChatUI();
        this._preloadVoices();
        this._createXRSpeakButton();
        await this._initXR();

        this.engine.runRenderLoop(() => this.scene.render());
        window.addEventListener('resize', () => this.engine.resize());
    }

    // ─────────────────────────────────────────────────────────────────────────
    // SCENE
    // ─────────────────────────────────────────────────────────────────────────
    _createScene() {
        const scene = new BABYLON.Scene(this.engine);
        scene.clearColor = new BABYLON.Color4(0.04, 0.04, 0.12, 1.0);

        // Atmospheric fog for depth
        scene.fogMode    = BABYLON.Scene.FOGMODE_EXP2;
        scene.fogDensity = 0.032;
        scene.fogColor   = new BABYLON.Color3(0.04, 0.04, 0.15);

        // Arc-rotate camera orbiting the upper torso / head (slightly higher beta = lower camera height, more eye-level with the robot)
        this.camera = new BABYLON.ArcRotateCamera(
            'mainCam',
            Math.PI / 2,   // alpha: positions camera on the +Z side to face the robot front
            Math.PI / 3.15, // beta: a bit closer to horizontal than before (camera sits lower)
            5.5,           // radius
            new BABYLON.Vector3(0, 1.62, 0),
            scene
        );
        this.camera.attachControl(this.canvas, true);
        this.camera.lowerRadiusLimit = 2.5;
        this.camera.upperRadiusLimit = 14;
        this.camera.lowerBetaLimit   = 0.1;
        this.camera.upperBetaLimit   = Math.PI / 2.1;
        this.camera.wheelPrecision   = 50;

        // Cool blue hemispheric fill from above
        const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
        hemi.intensity   = 0.45;
        hemi.diffuse     = new BABYLON.Color3(0.55, 0.65, 1.0);
        hemi.groundColor = new BABYLON.Color3(0.08, 0.08, 0.18);

        // Directional key light
        const dir = new BABYLON.DirectionalLight('dir', new BABYLON.Vector3(-1, -2, -1), scene);
        dir.intensity = 0.70;
        dir.position.set(5, 10, 5);

        // Cyan point light in front of the robot's face
        this.faceLight           = new BABYLON.PointLight('faceLight', new BABYLON.Vector3(0, 2.6, 2.5), scene);
        this.faceLight.intensity = 0.55;
        this.faceLight.diffuse   = new BABYLON.Color3(0.3, 0.7, 1.0);
        this.faceLight.range     = 8;

        return scene;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ENVIRONMENT
    // ─────────────────────────────────────────────────────────────────────────
    _createEnvironment() {
        const scene = this.scene;

        // Dark ground plane
        const ground  = BABYLON.MeshBuilder.CreateGround('ground', { width: 60, height: 60 }, scene);
        const gMat    = new BABYLON.StandardMaterial('groundMat', scene);
        gMat.diffuseColor  = new BABYLON.Color3(0.055, 0.07, 0.12);
        gMat.specularColor = new BABYLON.Color3(0.08, 0.15, 0.3);
        gMat.specularPower = 80;
        ground.material = gMat;
        this.groundMesh = ground;

        // Wire-frame grid overlay for sci-fi feel
        const grid    = BABYLON.MeshBuilder.CreateGround('grid', { width: 20, height: 20, subdivisions: 20 }, scene);
        grid.position.y = 0.001;
        const gridMat = new BABYLON.StandardMaterial('gridMat', scene);
        gridMat.wireframe      = true;
        gridMat.emissiveColor  = new BABYLON.Color3(0.0, 0.12, 0.28);
        gridMat.disableLighting = true;
        grid.material = gridMat;

        // Hexagonal platform under the robot
        const platform = BABYLON.MeshBuilder.CreateCylinder('platform', { height: 0.04, diameter: 3.0, tessellation: 6 }, scene);
        platform.position.y = 0.02;
        const pMat = new BABYLON.StandardMaterial('platformMat', scene);
        pMat.diffuseColor  = new BABYLON.Color3(0.07, 0.11, 0.20);
        pMat.specularColor = new BABYLON.Color3(0.35, 0.55, 1.0);
        pMat.specularPower = 120;
        platform.material = pMat;

        // Glowing torus ring around the platform edge (animated in _setupAnimationLoop)
        const ring = BABYLON.MeshBuilder.CreateTorus('ring', { diameter: 3.0, thickness: 0.045, tessellation: 128 }, scene);
        ring.position.y  = 0.045;
        this.ringMat     = new BABYLON.StandardMaterial('ringMat', scene);
        this.ringMat.emissiveColor  = new BABYLON.Color3(0.0, 0.55, 1.0);
        this.ringMat.disableLighting = true;
        ring.material = this.ringMat;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ROBOT CONSTRUCTION
    // ─────────────────────────────────────────────────────────────────────────
    _createRobot() {
        const scene = this.scene;

        // ── Materials ──
        const bodyMat = new BABYLON.StandardMaterial('bodyMat', scene);
        bodyMat.diffuseColor  = new BABYLON.Color3(0.70, 0.74, 0.80);
        bodyMat.specularColor = new BABYLON.Color3(0.88, 0.88, 1.00);
        bodyMat.specularPower = 50;

        const accentMat = new BABYLON.StandardMaterial('accentMat', scene);
        accentMat.diffuseColor  = new BABYLON.Color3(0.10, 0.20, 0.38);
        accentMat.specularColor = new BABYLON.Color3(0.45, 0.65, 1.00);
        accentMat.specularPower = 90;

        const darkMat = new BABYLON.StandardMaterial('darkMat', scene);
        darkMat.diffuseColor = new BABYLON.Color3(0.07, 0.09, 0.14);

        this.eyeMat = new BABYLON.StandardMaterial('eyeMat', scene);
        this.eyeMat.emissiveColor  = new BABYLON.Color3(0.0, 1.0, 1.0);
        this.eyeMat.disableLighting = true;

        this.glowMat = new BABYLON.StandardMaterial('glowMat', scene);
        this.glowMat.emissiveColor  = new BABYLON.Color3(0.0, 0.75, 1.0);
        this.glowMat.disableLighting = true;

        this.mouthMat = new BABYLON.StandardMaterial('mouthMat', scene);
        this.mouthMat.emissiveColor  = new BABYLON.Color3(0.0, 0.55, 1.0);
        this.mouthMat.disableLighting = true;

        this.antennaMat = new BABYLON.StandardMaterial('antennaMat', scene);
        this.antennaMat.emissiveColor  = new BABYLON.Color3(0.0, 0.75, 1.0);
        this.antennaMat.disableLighting = true;

        // ── Root transform node (robot stands on y=0) ──
        const root = new BABYLON.TransformNode('robotRoot', scene);
        this.robot.root = root;

        // ── Mesh factory helpers ──
        const box = (n, w, h, d) =>
            BABYLON.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene);
        const cyl = (n, h, d) =>
            BABYLON.MeshBuilder.CreateCylinder(n, { height: h, diameter: d, tessellation: 12 }, scene);
        const sph = (n, d, seg = 8) =>
            BABYLON.MeshBuilder.CreateSphere(n, { diameter: d, segments: seg }, scene);

        // place(mesh, parent, x, y, z, material?) → mesh
        const place = (mesh, parent, x, y, z, mat) => {
            mesh.parent = parent;
            mesh.position.set(x, y, z);
            if (mat !== undefined) mesh.material = mat;
            return mesh;
        };

        // ── FEET  (bottom faces sit on y = 0 ground) ──
        place(box('leftFoot',  0.28, 0.10, 0.38), root, -0.22, 0.05,  0.05, accentMat);
        place(box('rightFoot', 0.28, 0.10, 0.38), root,  0.22, 0.05,  0.05, accentMat);

        // ── LOWER LEGS ──
        place(cyl('leftLowerLeg',  0.44, 0.20), root, -0.22, 0.32, 0, bodyMat);
        place(cyl('rightLowerLeg', 0.44, 0.20), root,  0.22, 0.32, 0, bodyMat);

        // ── KNEE CAPS ──
        place(sph('leftKnee',  0.22, 10), root, -0.22, 0.55, 0.04, accentMat);
        place(sph('rightKnee', 0.22, 10), root,  0.22, 0.55, 0.04, accentMat);

        // ── UPPER LEGS ──
        place(cyl('leftUpperLeg',  0.42, 0.24), root, -0.22, 0.79, 0, bodyMat);
        place(cyl('rightUpperLeg', 0.42, 0.24), root,  0.22, 0.79, 0, bodyMat);

        // ── PELVIS ──
        place(box('pelvis', 0.70, 0.22, 0.45), root, 0, 1.07, 0, accentMat);

        // ── TORSO ──
        this.robot.torso = place(box('torso', 1.00, 0.85, 0.52), root, 0, 1.65, 0, bodyMat);
        const torso = this.robot.torso;

        // Chest panel recess
        place(box('chestPanel', 0.55, 0.42, 0.05), torso, 0, 0.05, 0.285, darkMat);

        // Center chest LED
        this.robot.chestLed = place(sph('chestLed', 0.10), torso, 0, 0.14, 0.316, this.glowMat);

        // Three small side indicator LEDs
        [-0.15, 0, 0.15].forEach((x, i) => {
            place(sph(`sLed${i}`, 0.05, 6), torso, x, -0.08, 0.316, this.glowMat);
        });

        // Shoulder plates (children of torso — follow torso rotation)
        place(box('LShoulderPlate', 0.22, 0.22, 0.50), torso, -0.55, 0.32, 0, accentMat);
        place(box('RShoulderPlate', 0.22, 0.22, 0.50), torso,  0.55, 0.32, 0, accentMat);

        // ── ARM PIVOTS (children of torso) ──
        this.robot.leftArmPivot  = new BABYLON.TransformNode('leftArmPivot', scene);
        this.robot.leftArmPivot.parent = torso;
        this.robot.leftArmPivot.position.set(-0.55, 0.32, 0);

        this.robot.rightArmPivot = new BABYLON.TransformNode('rightArmPivot', scene);
        this.robot.rightArmPivot.parent = torso;
        this.robot.rightArmPivot.position.set(0.55, 0.32, 0);

        const buildArm = (pivot, s) => {
            const d = (s === 'L') ? -1 : 1;
            const ua = place(cyl(`${s}UA`, 0.42, 0.18), pivot, d * 0.26, -0.21, 0, bodyMat);
            ua.rotation.z = d * -0.22;
            place(sph(`${s}Elbow`, 0.19, 10), pivot, d * 0.44, -0.42, 0, accentMat);
            const la = place(cyl(`${s}LA`, 0.38, 0.16), pivot, d * 0.54, -0.62, 0, bodyMat);
            la.rotation.z = d * -0.08;
            place(box(`${s}Hand`, 0.17, 0.22, 0.13), pivot, d * 0.62, -0.82, 0, accentMat);
        };
        buildArm(this.robot.leftArmPivot,  'L');
        buildArm(this.robot.rightArmPivot, 'R');

        // ── NECK ──
        place(cyl('neck', 0.20, 0.22), root, 0, 2.18, 0, accentMat);

        // ── HEAD ──
        this.robot.head = place(box('head', 0.72, 0.62, 0.60), root, 0, 2.59, 0, bodyMat);
        const head = this.robot.head;

        // Forehead visor band
        place(box('visor', 0.73, 0.08, 0.10), head,  0,     0.17, 0.31, darkMat);

        // Ear panels
        place(box('LEar', 0.08, 0.30, 0.36), head, -0.40, 0, 0, accentMat);
        place(box('REar', 0.08, 0.30, 0.36), head,  0.40, 0, 0, accentMat);

        // Eyes (rectangular, glowing)
        this.robot.leftEye  = place(box('leftEye',  0.20, 0.09, 0.04), head, -0.16, 0.06, 0.31, this.eyeMat);
        this.robot.rightEye = place(box('rightEye', 0.20, 0.09, 0.04), head,  0.16, 0.06, 0.31, this.eyeMat);

        // Nose indicator dot
        place(sph('nose', 0.04, 6), head, 0, -0.04, 0.31, this.glowMat);

        // Mouth bar (scales on Y when talking)
        this.robot.mouth = place(box('mouth', 0.30, 0.055, 0.04), head, 0, -0.17, 0.31, this.mouthMat);

        // Segmented mouth LED dots
        this.robot.mouthDots = [];
        for (let i = 0; i < 5; i++) {
            const dot = place(sph(`mDot${i}`, 0.038, 6), head, -0.12 + i * 0.06, -0.195, 0.315, this.mouthMat);
            this.robot.mouthDots.push(dot);
        }

        // ── ANTENNA ──
        place(cyl('antPole', 0.34, 0.03), head, 0, 0.482, 0, darkMat);
        this.robot.antennaBall = place(sph('antBall', 0.10), head, 0, 0.695, 0, this.antennaMat);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ANIMATION LOOP
    // ─────────────────────────────────────────────────────────────────────────
    _setupAnimationLoop() {
        let t             = 0;
        let mouthT        = 0;
        let blinkTimer    = 0;
        let blinkDuration = 0;
        let nextBlink     = 120 + Math.floor(Math.random() * 200);

        this.scene.registerBeforeRender(() => {
            t += 0.016; // ~60 fps time step

            // ── Platform ring pulse (always active) ──
            if (this.ringMat) {
                const rg = 0.30 + 0.28 * Math.sin(t * 1.5);
                this.ringMat.emissiveColor.set(0, rg, 1.0);
            }

            // ── Antenna ball pulse (independent from other glows) ──
            if (this.robot.antennaBall) {
                const ag = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 5.0));
                this.antennaMat.emissiveColor.set(0, ag, 1.0);
            }

            if (this.isTalking) {
                // ────── TALKING animations ──────
                mouthT += 0.32;

                // Mouth open / close (abs-sin gives natural bouncing motion)
                const openAmt = Math.abs(Math.sin(mouthT));
                this.robot.mouth.scaling.y = 1 + openAmt * 3.8;

                // Mouth LED dots pulse with mouth
                const dotBright = 0.2 + 0.8 * openAmt;
                this.mouthMat.emissiveColor.set(0, dotBright * 0.55, dotBright);

                // Head nod and slight turn
                this.robot.head.rotation.x = 0.05 * Math.sin(mouthT * 0.45);
                this.robot.head.rotation.y = 0.07 * Math.sin(mouthT * 0.20);

                // Torso sway
                this.robot.torso.rotation.y = 0.04 * Math.sin(mouthT * 0.17);

                // Arm gestures (opposite phase for natural look)
                if (this.robot.leftArmPivot)
                    this.robot.leftArmPivot.rotation.z  =  0.18 * Math.sin(mouthT * 0.22);
                if (this.robot.rightArmPivot)
                    this.robot.rightArmPivot.rotation.z = -0.18 * Math.sin(mouthT * 0.22 + Math.PI);

                // Eye glow flicker
                const eg = 0.55 + 0.45 * Math.sin(mouthT * 2.8);
                this.eyeMat.emissiveColor.set(0, eg, eg);

                // Chest + indicator LED pulse
                const cg = 0.5 + 0.5 * Math.sin(mouthT * 3.2);
                this.glowMat.emissiveColor.set(0, cg * 0.85, cg);

                // Face light modulates with mouth
                if (this.faceLight) this.faceLight.intensity = 0.4 + 0.45 * openAmt;

            } else {
                // ────── IDLE animations ──────
                mouthT = 0;

                // Gentle head sway
                this.robot.head.rotation.y = 0.035 * Math.sin(t * 0.55);
                this.robot.head.rotation.x = 0;

                // Subtle torso sway
                this.robot.torso.rotation.y = 0.02 * Math.sin(t * 0.38);

                // Arms relaxed at sides
                if (this.robot.leftArmPivot)  this.robot.leftArmPivot.rotation.z  = 0;
                if (this.robot.rightArmPivot) this.robot.rightArmPivot.rotation.z = 0;

                // Mouth closed
                this.robot.mouth.scaling.y = 1;
                this.mouthMat.emissiveColor.set(0, 0.25, 0.45);

                // Steady glows
                this.eyeMat.emissiveColor.set(0, 1.0, 1.0);
                this.glowMat.emissiveColor.set(0, 0.75, 1.0);
                if (this.faceLight) this.faceLight.intensity = 0.55;
            }

            // ── Eye blink ──
            blinkTimer++;
            if (blinkTimer >= nextBlink) {
                blinkDuration++;
                const shut = blinkDuration <= 3;
                if (this.robot.leftEye)  this.robot.leftEye.scaling.y  = shut ? 0.05 : 1.0;
                if (this.robot.rightEye) this.robot.rightEye.scaling.y = shut ? 0.05 : 1.0;
                if (blinkDuration >= 7) {
                    blinkDuration = 0;
                    blinkTimer    = 0;
                    nextBlink     = 120 + Math.floor(Math.random() * 250);
                    if (this.robot.leftEye)  this.robot.leftEye.scaling.y  = 1;
                    if (this.robot.rightEye) this.robot.rightEye.scaling.y = 1;
                }
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CHAT UI  (HTML overlay — works in and out of VR)
    // ─────────────────────────────────────────────────────────────────────────
    _createChatUI() {
        // Status bar at top
        this.statusDiv = document.createElement('div');
        Object.assign(this.statusDiv.style, {
            position:      'fixed',
            top:           '18px',
            left:          '50%',
            transform:     'translateX(-50%)',
            color:         '#00eeff',
            fontFamily:    '"Courier New", Courier, monospace',
            fontSize:      '13px',
            letterSpacing: '3px',
            textTransform: 'uppercase',
            textShadow:    '0 0 12px rgba(0,220,255,0.9)',
            pointerEvents: 'none',
            zIndex:        '100',
            whiteSpace:    'nowrap',
        });
        this.statusDiv.textContent = 'DQ-BOT  ·  ONLINE  ·  READY';
        document.body.appendChild(this.statusDiv);

        // Input row at bottom
        const row = document.createElement('div');
        Object.assign(row.style, {
            position:  'fixed',
            bottom:    '28px',
            left:      '50%',
            transform: 'translateX(-50%)',
            display:   'flex',
            gap:       '10px',
            zIndex:    '100',
        });

        this._input             = document.createElement('input');
        this._input.type        = 'text';
        this._input.placeholder = 'Say something to DQ-Bot…';
        Object.assign(this._input.style, {
            width:        '360px',
            padding:      '11px 15px',
            background:   'rgba(2, 10, 30, 0.90)',
            border:       '1px solid rgba(0,170,255,0.50)',
            borderRadius: '5px',
            color:        '#00eeff',
            fontSize:     '14px',
            fontFamily:   '"Courier New", Courier, monospace',
            outline:      'none',
            boxShadow:    '0 0 14px rgba(0,110,255,0.22)',
        });

        const btn = document.createElement('button');
        btn.textContent = 'SEND';
        Object.assign(btn.style, {
            padding:       '11px 20px',
            background:    'rgba(0,65,150,0.90)',
            border:        '1px solid rgba(0,170,255,0.65)',
            borderRadius:  '5px',
            color:         '#00eeff',
            fontSize:      '14px',
            fontFamily:    '"Courier New", Courier, monospace',
            cursor:        'pointer',
            letterSpacing: '1px',
            transition:    'background 0.15s',
        });
        btn.addEventListener('mouseover', () => btn.style.background = 'rgba(0,100,200,0.92)');
        btn.addEventListener('mouseout',  () => btn.style.background = 'rgba(0,65,150,0.90)');

        const submit = () => {
            if (this.isTalking) return;
            if (!this._input.value.trim()) return;
            this._input.value = '';
            this._speak();
        };
        btn.addEventListener('click', submit);
        this._input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });

        row.appendChild(this._input);
        row.appendChild(btn);
        document.body.appendChild(row);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // SPEECH  (Web Speech API)
    // ─────────────────────────────────────────────────────────────────────────
    _preloadVoices() {
        if (!('speechSynthesis' in window)) return;
        const load = () => { this._voices = window.speechSynthesis.getVoices(); };
        load();
        window.speechSynthesis.addEventListener('voiceschanged', load);
    }

    _speak() {
        if (this.isTalking) return;

        const line = this.script[this.scriptIndex % this.script.length];
        this.scriptIndex++;
        this.isTalking = true;
        this.statusDiv.textContent = 'DQ-BOT  ·  SPEAKING…';

        const done = () => {
            this.isTalking = false;
            this.statusDiv.textContent = 'DQ-BOT  ·  ONLINE  ·  READY';
        };

        if (!('speechSynthesis' in window)) {
            // No speech API — run talking animation for a few seconds
            setTimeout(done, 3500);
            return;
        }

        window.speechSynthesis.cancel();

        const utter    = new SpeechSynthesisUtterance(line);
        utter.rate     = 0.87;
        utter.pitch    = 0.62;  // lower pitch for a robotic timbre
        utter.volume   = 1.0;

        // Prefer a deep English voice for a robot effect
        const preferred = this._voices.find(v => /daniel|alex|en-gb/i.test(v.name))
                       || this._voices.find(v => /en/i.test(v.lang));
        if (preferred) utter.voice = preferred;

        // Stall-guard: some browsers never fire onend for long utterances
        const guard   = setTimeout(() => { if (this.isTalking) done(); }, 25000);
        utter.onend   = () => { clearTimeout(guard); done(); };
        utter.onerror = () => { clearTimeout(guard); done(); };

        window.speechSynthesis.speak(utter);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 3D IN-SCENE SPEAK BUTTON  (visible in 3D space — works with mouse on
    // desktop and with gaze + pinch on Apple Vision Pro / VR headsets)
    // ─────────────────────────────────────────────────────────────────────────
    _createXRSpeakButton() {
        // Flat plane positioned to the robot's right at chest height.
        // Slight Y rotation angles it toward the default camera view.
        const panel = BABYLON.MeshBuilder.CreatePlane(
            'speakPanel', { width: 1.1, height: 0.38 }, this.scene
        );
        panel.position.set(2.1, 1.35, 0.0);
        // Plane + GUI face the default +Z camera; π flips away from the back face the viewer was seeing
        panel.rotation.y = Math.PI - 0.3;
        panel.isPickable  = true;

        // GUI texture painted onto the plane
        const tex = BABYLON.GUI.AdvancedDynamicTexture.CreateForMesh(panel, 512, 176);

        const bg = new BABYLON.GUI.Rectangle('speakBg');
        bg.width        = '96%';
        bg.height       = '88%';
        bg.background   = 'rgba(0,55,130,0.92)';
        bg.color        = 'rgba(0,180,255,0.75)';
        bg.thickness    = 3;
        bg.cornerRadius = 16;
        tex.addControl(bg);

        const label = new BABYLON.GUI.TextBlock('speakLabel');
        label.text       = '\u25B6  SPEAK';
        label.color      = '#00eeff';
        label.fontSize   = 56;
        label.fontFamily = 'Courier New';
        bg.addControl(label);

        // POINTERPICK fires on both mouse-click (desktop) and XR select/pinch (AVP / VR)
        this.scene.onPointerObservable.add((pi) => {
            if (pi.type === BABYLON.PointerEventTypes.POINTERPICK &&
                pi.pickInfo && pi.pickInfo.pickedMesh === panel) {
                this._speak();
            }
        });

        // Hover highlight using ActionManager (works on desktop; benign no-op in XR)
        panel.actionManager = new BABYLON.ActionManager(this.scene);
        panel.actionManager.registerAction(new BABYLON.ExecuteCodeAction(
            BABYLON.ActionManager.OnPointerOverTrigger,
            () => { bg.background = 'rgba(0,90,200,0.95)'; }
        ));
        panel.actionManager.registerAction(new BABYLON.ExecuteCodeAction(
            BABYLON.ActionManager.OnPointerOutTrigger,
            () => { bg.background = 'rgba(0,55,130,0.92)'; }
        ));

        this._speakPanel = panel;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // WEBXR  (Apple Vision Pro + standard VR headsets)
    // ─────────────────────────────────────────────────────────────────────────
    async _initXR() {
        if (!navigator.xr) {
            console.warn('WebXR not supported in this browser.');
            return;
        }

        // Probe supported session modes in preference order:
        //   immersive-vr → fully immersive (headsets + Apple Vision Pro Full Space)
        //   immersive-ar → passthrough / mixed reality (Apple Vision Pro Shared Space)
        let sessionMode = null;
        for (const mode of ['immersive-vr', 'immersive-ar']) {
            try {
                if (await navigator.xr.isSessionSupported(mode)) {
                    sessionMode = mode;
                    break;
                }
            } catch (_) { /* browser may throw for unrecognised modes */ }
        }

        if (!sessionMode) {
            console.warn('No WebXR immersive session mode supported on this device.');
            return;
        }

        try {
            const xrHelper = await this.scene.createDefaultXRExperienceAsync({
                floorMeshes: [this.groundMesh],
                uiOptions: {
                    sessionMode,
                    // local-floor keeps the scene origin at floor level — required on AVP
                    referenceSpaceType: 'local-floor',
                },
                // Requests all optional XR features the device supports:
                // hand-tracking, bounded-floor, layers, dom-overlay, etc.
                // On Apple Vision Pro this enables pinch-gesture pointer input.
                optionalFeatures: true,
            });
            this.xrHelper = xrHelper;

            // Enable WebXR hand tracking (Apple Vision Pro, Meta Quest 3, etc.).
            // Once active, pinch gestures fire POINTERPICK events on scene meshes,
            // which triggers the 3D SPEAK button and the default XR UI buttons.
            try {
                xrHelper.baseExperience.featuresManager.enableFeature(
                    BABYLON.WebXRFeatureName.HAND_TRACKING,
                    'latest',
                    {
                        xrInput:     xrHelper.input,
                        jointMeshes: { invisible: true }, // hide joint sphere visualisation
                    }
                );
            } catch (_) {
                // Normal on desktop browsers and headsets without hand-tracking hardware
            }

        } catch (e) {
            console.warn('WebXR experience failed to initialise:', e.message);
        }
    }
}

// Bootstrap: instantiate once the DOM is ready
window.addEventListener('DOMContentLoaded', () => new RobotScene());
