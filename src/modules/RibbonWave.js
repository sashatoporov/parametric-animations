import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';

export class RibbonWave {
    constructor(container) {
        this.container = container;
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xffffff);

        this.camera = new THREE.PerspectiveCamera(60, this.width / this.height, 0.1, 100);
        this.camera.position.set(0, 0, 8);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        this.renderer.setSize(this.width, this.height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.container.appendChild(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;

        this.clock = new THREE.Clock();
        this.reqId = null;

        // Configurable Parameters
        this.params = {
            linesCount: 150,
            pointsPerLine: 300,
            color1: '#a0c4ff',
            color2: '#333333',
            color3: '#e0eaff',
            bgColor: '#ffffff',
            speed: 0.4,
            widthSpread: 1.2,
            twistFrequency: 1.5,
            waveFrequency: 1.5,
            opacityMultiplier: 0.45
        };

        this.lines = null;
        this.gui = null;

        this.initGeometry();
        this.initGUI();

        this.onWindowResize = this.onWindowResize.bind(this);
        window.addEventListener('resize', this.onWindowResize);
    }

    initGeometry() {
        if (this.lines) {
            this.scene.remove(this.lines);
            this.lines.geometry.dispose();
            this.lines.material.dispose();
        }

        const positions = [];
        const pointIndices = [];
        const lineIndices = [];

        const LINES = Math.floor(this.params.linesCount);
        const POINTS = Math.floor(this.params.pointsPerLine);

        for (let i = 0; i < LINES; i++) {
            const vIndex = i / (LINES - 1);
            for (let j = 0; j < POINTS - 1; j++) {
                const uIndex1 = j / (POINTS - 1);
                const uIndex2 = (j + 1) / (POINTS - 1);
                
                positions.push(0, 0, 0, 0, 0, 0);
                pointIndices.push(uIndex1, uIndex2);
                lineIndices.push(vIndex, vIndex);
            }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('aPointIndex', new THREE.Float32BufferAttribute(pointIndices, 1));
        geometry.setAttribute('aLineIndex', new THREE.Float32BufferAttribute(lineIndices, 1));

        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending,
            uniforms: {
                uTime: { value: 0 },
                uColor1: { value: new THREE.Color(this.params.color1) },
                uColor2: { value: new THREE.Color(this.params.color2) },
                uColor3: { value: new THREE.Color(this.params.color3) },
                uWidthSpread: { value: this.params.widthSpread },
                uTwistFreq: { value: this.params.twistFrequency },
                uWaveFreq: { value: this.params.waveFrequency },
                uOpacity: { value: this.params.opacityMultiplier }
            },
            vertexShader: `
                uniform float uTime;
                uniform float uWidthSpread;
                uniform float uTwistFreq;
                uniform float uWaveFreq;
                
                attribute float aPointIndex;
                attribute float aLineIndex;
                varying float vLineIndex;
                varying float vPointIndex;

                void main() {
                    vLineIndex = aLineIndex;
                    vPointIndex = aPointIndex;
                    float u = aPointIndex * 3.14159 * 2.0 - 3.14159; 
                    float v = aLineIndex * 3.14159 * 2.0;            

                    float time = uTime;
                    
                    float x = u * 1.5;
                    float y = sin(u * uWaveFreq + time) * 1.5;
                    float z = cos(u * 1.0 - time) * 1.5;

                    x += sin(v * 1.0 + time * 0.5) * uWidthSpread;
                    y += cos(v * 1.0 + u * 0.5) * 1.5;
                    z += sin(v * 1.0 - u * 0.8) * uWidthSpread;

                    float twist = aPointIndex * uTwistFreq;
                    float twistedX = x * cos(twist) - z * sin(twist);
                    float twistedZ = x * sin(twist) + z * cos(twist);
                    
                    y += sin(u * 5.0 + v * 2.0 + time * 2.0) * 0.2;

                    vec3 newPosition = vec3(twistedX, y, twistedZ);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 uColor1;
                uniform vec3 uColor2;
                uniform vec3 uColor3;
                uniform float uOpacity;

                varying float vLineIndex;
                varying float vPointIndex;

                void main() {
                    vec3 finalColor = mix(uColor2, uColor1, smoothstep(0.0, 0.5, vLineIndex));
                    finalColor = mix(finalColor, uColor3, smoothstep(0.5, 1.0, vLineIndex));
                    float edgeFade = sin(vPointIndex * 3.14159); 
                    float opacity = uOpacity * edgeFade;
                    gl_FragColor = vec4(finalColor, opacity);
                }
            `
        });

        this.lines = new THREE.LineSegments(geometry, material);
        this.scene.add(this.lines);
    }

    initGUI() {
        this.gui = new GUI({ title: 'Ribbon Wave Configuration' });
        
        const geomFolder = this.gui.addFolder('Geometry');
        geomFolder.add(this.params, 'linesCount', 10, 500, 1).onChange(() => this.initGeometry());
        geomFolder.add(this.params, 'pointsPerLine', 50, 600, 1).onChange(() => this.initGeometry());
        geomFolder.add(this.params, 'widthSpread', 0.1, 5.0).onChange(v => this.lines.material.uniforms.uWidthSpread.value = v);
        geomFolder.add(this.params, 'twistFrequency', 0.0, 5.0).onChange(v => this.lines.material.uniforms.uTwistFreq.value = v);
        geomFolder.add(this.params, 'waveFrequency', 0.1, 5.0).onChange(v => this.lines.material.uniforms.uWaveFreq.value = v);

        const visualFolder = this.gui.addFolder('Visuals');
        visualFolder.addColor(this.params, 'bgColor').onChange(v => this.scene.background.set(v));
        visualFolder.addColor(this.params, 'color1').onChange(v => this.lines.material.uniforms.uColor1.value.set(v));
        visualFolder.addColor(this.params, 'color2').onChange(v => this.lines.material.uniforms.uColor2.value.set(v));
        visualFolder.addColor(this.params, 'color3').onChange(v => this.lines.material.uniforms.uColor3.value.set(v));
        visualFolder.add(this.params, 'opacityMultiplier', 0.1, 1.0).onChange(v => this.lines.material.uniforms.uOpacity.value = v);
        
        const animFolder = this.gui.addFolder('Animation');
        animFolder.add(this.params, 'speed', 0.0, 2.0);
    }

    onWindowResize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
    }

    start() {
        this.clock.start();
        this.animate();
    }

    stop() {
        cancelAnimationFrame(this.reqId);
        if (this.gui) {
            this.gui.destroy();
            this.gui = null;
        }
        window.removeEventListener('resize', this.onWindowResize);
        this.container.removeChild(this.renderer.domElement);
    }

    animate() {
        this.reqId = requestAnimationFrame(this.animate.bind(this));
        const dt = this.clock.getDelta();
        const time = this.clock.getElapsedTime();
        
        if (this.lines) {
            this.lines.material.uniforms.uTime.value += dt * this.params.speed;
            this.lines.rotation.y = Math.sin(time * 0.1) * 0.3;
            this.lines.rotation.x = Math.sin(time * 0.15) * 0.2;
            this.lines.rotation.z = Math.cos(time * 0.05) * 0.1;
        }

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}
